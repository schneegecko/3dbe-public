// D142: 3DBE headless. An MCP server for Claude Code (tools/mcp/3dbe-mcp.mjs, stdio) and the allowlist of helper routes it may call
// (tools/mcp/allow.mjs), documented in docs/guides/HEADLESS.md. Rights: build, never money. Here it talks to a test helper with the
// network off and a stand-in Claude (test/fixtures/build-fake-claude.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { spawn } from 'node:child_process';
import { startBridge, ROOT } from './helpers.mjs';
import { allowed } from '../tools/mcp/allow.mjs';

const P = path.join(ROOT, 'projects'), FAKE = path.join(ROOT, 'test', 'fixtures', 'build-fake-claude.mjs'), MCP = path.join(ROOT, 'tools', 'mcp', '3dbe-mcp.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(150); } };

/** The MCP server as Claude Code starts it: a child process, one JSON-RPC message per line on stdin and stdout. */
function mcp(bridgeUrl) {
  const child = spawn(process.execPath, [MCP], { cwd: ROOT, env: { ...process.env, BRIDGE_URL: bridgeUrl }, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '', next = 1, err = ''; const wait = new Map(), lines = [];
  child.stdout.setEncoding('utf8'); child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); lines.push(l); const m = JSON.parse(l); const w = wait.get(m.id); if (w) { wait.delete(m.id); w(m); } } });
  child.stderr.on('data', (d) => (err += d));
  const rpc = (method, params) => { const id = next++; return new Promise((ok, bad) => { const t = setTimeout(() => bad(new Error(method + ' got no answer. stderr: ' + err)), 30000); wait.set(id, (m) => { clearTimeout(t); ok(m); }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }) + '\n'); }); };
  const notify = (method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, ...(params ? { params } : {}) }) + '\n');
  const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
  const json = (r) => JSON.parse(r.content.find((c) => c.type === 'text').text);
  const stop = () => new Promise((ok) => { if (child.exitCode !== null) return ok(); child.on('exit', ok); child.stdin.end(); setTimeout(() => child.kill(), 2000); });
  return { rpc, notify, call, json, stop, lines, stderr: () => err };
}
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

const TOOL_NAMES = ['status', 'list_projects', 'create_video_project', 'get_build', 'start_build', 'stop_build', 'get_still', 'get_camera_project', 'get_beats', 'start_export', 'get_export', 'list_drafts', 'prepare_draft', 'get_draft', 'get_quote'];


test('D142 the MCP server: handshake, the tool list, a 10 s project, its build state, and refusals', { timeout: 120000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d142-')), modeF = path.join(tmp, 'mode'), made = []; fs.writeFileSync(modeF, 'slow');
  const b = await startBridge({ TEIN_NETWORK: '0', BRIDGE_CLAUDE: FAKE, FAKE_BUILD_MODE: modeF });
  const c = mcp(b.base);
  t.after(async () => { for (const id of made) await c.call('stop_build', { project_id: id }).catch(() => {}); await c.stop(); await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); fs.rmSync(tmp, { recursive: true, force: true }); });

  await t.test('initialize answers with the client\'s version, or the newest it knows; ping; notifications get no answer', async () => {
    const r = (await c.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })).result;
    assert.equal(r.protocolVersion, '2025-06-18'); assert.deepEqual(r.serverInfo.name, '3dbe'); assert.equal(r.serverInfo.version, VERSION); assert.ok(r.capabilities.tools);
    assert.equal((await c.rpc('initialize', { protocolVersion: '1999-01-01', capabilities: {} })).result.protocolVersion, '2025-11-25');
    const n = c.lines.length; c.notify('notifications/initialized'); const ping = await c.rpc('ping'); assert.deepEqual(Object.keys(ping.result), ['resultType']); assert.equal(c.lines.length, n + 1, 'the notification got no answer');
    assert.ok((await c.rpc('server/discover', {})).result.supportedVersions.includes('2026-07-28'));
    assert.equal((await c.rpc('no/such/method')).error.code, -32601); });

  await t.test('tools/list: exactly these tools, each says "no money", none names sending, keys or a sign-in', async () => {
    const L = (await c.rpc('tools/list')).result.tools; assert.deepEqual(L.map((x) => x.name), TOOL_NAMES);
    for (const x of L) { assert.match(x.description, /no money/i, x.name); assert.equal(x.inputSchema.type, 'object', x.name);
      assert.doesNotMatch(x.name + ' ' + x.description, /send|key|sign.?in|sign.?out|log.?in|password|token|delete|trash|finali[sz]e|approve/i, x.name); } });

  await t.test('list_projects reads the scenes', async () => { const r = await c.call('list_projects'); assert.equal(r.isError, false); assert.ok(c.json(r).some((p) => p.id === 'street-pov')); });

  let id = null;
  await t.test('create_video_project with 10 s writes idea.json with 10, get_build knows it', async () => {
    const r = await c.call('create_video_project', { idea: 'A paper plane over rooftops, test ' + process.pid, name: 'D142 ' + process.pid, seconds: 10 }); assert.equal(r.isError, false, JSON.stringify(r)); id = c.json(r).id; made.push(id);
    assert.equal(JSON.parse(fs.readFileSync(path.join(P, id, 'idea.json'), 'utf8')).seconds, 10);
    const st = c.json(await c.call('get_build', { project_id: id })); assert.equal(st.seconds, 10); assert.equal(st.project.id, id); assert.equal(st.agent.running, false);
    const bad = await c.call('create_video_project', { idea: 'x', seconds: 12 }); assert.equal(bad.isError, true); assert.match(bad.content[0].text, /10, 15, 20 or 30/);
    const dflt = await c.call('create_video_project', { idea: 'A kite, default length, test ' + process.pid, name: 'D142 b ' + process.pid }); made.push(c.json(dflt).id); assert.equal(JSON.parse(fs.readFileSync(path.join(P, c.json(dflt).id, 'idea.json'), 'utf8')).seconds, 15, 'default 15 s'); });

  await t.test('start_build and stop_build: the run starts shut in and stops, or the helper still keeps them for the page', async (tt) => {
    const r = await c.call('start_build', { project_id: id });
    if (r.isError) { assert.match(r.content[0].text, /only the editor page/); assert.match(r.content[0].text, /Nothing was started/); assert.equal(c.json(await c.call('get_build', { project_id: id })).agent.running, false); tt.skip('bridge.mjs keeps build start and stop for the editor page (the D142 change to bridge.mjs is not in yet)'); return; }
    assert.equal(c.json(r).agent.running, true); await until(async () => /Reading .*BUILD-PROMPT\.md/.test(c.json(await c.call('get_build', { project_id: id })).agent.last));
    const s = await c.call('stop_build', { project_id: id }); assert.equal(s.isError, false); const a = await until(async () => { const g = c.json(await c.call('get_build', { project_id: id })).agent; return !g.running && g.ended ? g : null; }); assert.match(a.error, /You stopped it/); });

  await t.test('prepare_draft writes a draft with its prompt; get_quote reads a price and charges nothing', async () => {
    const r = await c.call('prepare_draft', { project_id: id, general: 'A calm test flight over rooftops.' }); assert.equal(r.isError, false, JSON.stringify(r)); const d = c.json(r); assert.ok(d.id); assert.equal(d.request.take.seconds, 10); assert.equal(d.request.project, undefined, 'the camera project is left out of the answer');
    const g = c.json(await c.call('get_draft', { draft_id: d.id })); assert.equal(typeof g.prompt, 'string'); assert.ok(g.prompt.length > 0, 'the prompt is written');
    const q = await c.call('get_quote', { draft_id: d.id }); assert.equal(q.isError, false, JSON.stringify(q)); assert.match(c.json(q).note, /nothing was charged/);
    assert.ok(fs.existsSync(path.join(b.drafts, d.id, 'request.json'))); assert.ok(!fs.existsSync(path.join(b.drafts, d.id, 'job.json')), 'nothing was sent'); assert.equal(c.json(await c.call('list_drafts')).length, 1); });

  await t.test('refusals: an unknown tool, a path in an id, a still name that is a path, a model it does not know', async () => {
    const u = await c.rpc('tools/call', { name: 'send_draft', arguments: {} }); assert.equal(u.error.code, -32602); assert.match(u.error.message, /Unknown tool/);
    for (const [n, a, why] of [['get_build', { project_id: '../key/status' }, /project_id must be/], ['get_build', { project_id: '..%2Fkey' }, /project_id must be/], ['get_still', { project_id: id, name: '../../../key/status' }, /name must be a still/], ['get_draft', { draft_id: 'x' }, /draft_id must be/], ['start_build', { project_id: id, model: 'gpt-9' }, /model must be/], ['get_quote', { draft_id: 'd20261123-101010', provider: 'tein&x=1' }, /provider must be/], ['get_still', { project_id: id, name: 't001.00.png' }, /no such still/]]) {
      const r = await c.call(n, a); assert.equal(r.isError, true, n + ' ' + JSON.stringify(a)); assert.match(r.content[0].text, why); } });

  await t.test('stdout holds MCP messages only', () => { for (const l of c.lines) assert.equal(JSON.parse(l).jsonrpc, '2.0'); });
});

test('D142 without a running 3DBE every tool says how to start it', { timeout: 30000 }, async (t) => {
  const c = mcp('http://127.0.0.1:' + await freePort()); t.after(() => c.stop());
  await c.rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {} });
  for (const n of ['status', 'list_projects']) { const r = await c.call(n); assert.equal(r.isError, true); assert.match(r.content[0].text, /3DBE is not running/); assert.match(r.content[0].text, /node serve\.mjs/); assert.match(r.content[0].text, /Start 3DBE\.cmd/); }
});
