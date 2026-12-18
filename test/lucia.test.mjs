// Lucia-SI backend (ADR 0013, AK33 to AK35) without Claude: the command line and its isolation flags, the cleaned
// environment, the tool list (nothing paid), the MCP server over stdio, and the helper's routes with a stand-in Claude Code
// (test/fixtures/lucia-fake-claude.mjs): streaming, one turn per project, Stop, New chat, ops and acks with their
// timeout, the isolation tripwire, and the per-turn key that opens nothing but her tool routes.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, ORIGIN, startBridge, standIn } from './helpers.mjs';
import { TOOLS, PAID_WORDS, checkArgs, sayOf, toolByName } from '../lucia/tools.mjs';
import { buildArgs, luciaEnv, addSecretPrefixes, luciaHome, isolationProblems, skillDirs, friendlyError, MCP_TOOLS, DENY_TOOLS, READ_TOOLS, HELPER_RUNS, BUILD_SHELL, helperArgs, helperFiles, helperProblems, helperInitProblems, createLucia, RESTRICT_MSG, EFFORTS, MODEL_EFFORTS, DEFAULT_EFFORT, isCompact, COMPACT_KEEP } from '../lucia/lucia.mjs';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), PID = 'street-pov';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

describe('command line and environment (AK33)', () => {
  const o = { model: 'sonnet', sessionId: '11111111-2222-4333-8444-555555555555', mcpFile: 'C:/x/run/mcp.json', settingsFile: 'C:/x/run/settings.json', systemFile: path.join(ROOT, 'lucia', 'system.md'), addDirs: ['C:/r/docs', 'C:/s/kamera-blockout'] };
  const flag = (a, f) => { const i = a.indexOf(f); return i < 0 ? undefined : a[i + 1]; };
  test('isolation flags, tools, add-dirs, new session', () => { const a = buildArgs(o);
    assert.deepEqual(a.slice(0, 4), ['-p', '--output-format', 'stream-json', '--verbose']);
    assert.equal(flag(a, '--setting-sources'), '', 'no user, project or local settings');
    assert.ok(a.includes('--strict-mcp-config')); assert.equal(flag(a, '--mcp-config'), o.mcpFile); assert.equal(flag(a, '--settings'), o.settingsFile);
    assert.equal(flag(a, '--tools'), 'Read,Glob,Grep'); assert.equal(flag(a, '--allowedTools'), MCP_TOOLS.join(','));
    for (const t of ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch', 'Task', 'Agent']) assert.ok(flag(a, '--disallowedTools').split(',').includes(t), t);
    assert.ok(MCP_TOOLS.every((t) => t.startsWith('mcp__lucia__')));
    assert.equal(flag(a, '--model'), 'sonnet'); assert.equal(flag(a, '--session-id'), o.sessionId); assert.ok(!a.includes('--resume'));
    assert.equal(flag(a, '--append-system-prompt-file'), o.systemFile);
    assert.deepEqual(a.map((x, i) => (x === '--add-dir' ? a[i + 1] : null)).filter(Boolean), o.addDirs);
    for (const f of ['--restricted', '--include-partial-messages', '--include-hook-events']) assert.ok(a.includes(f), f);
    assert.equal(flag(a, '--permission-prompts'), 'none');
    assert.ok(!a.includes('--dangerously-skip-permissions') && !a.includes('--bare'), 'never bypass, never bare (bare drops the login)'); });
  test('resume, opus, and an older Claude Code without the newer flags', () => { const a = buildArgs({ ...o, model: 'opus', resume: true, has: (f) => f === '--include-partial-messages' });
    assert.equal(flag(a, '--resume'), o.sessionId); assert.ok(!a.includes('--session-id')); assert.equal(flag(a, '--model'), 'opus');
    assert.ok(a.includes('--restricted'), '--restricted is part of the core: start() refuses a Claude Code without it'); assert.ok(!a.includes('--permission-prompts') && a.includes('--include-partial-messages'));
    assert.equal(flag(a, '--setting-sources'), '', 'the isolation core stays, so an old CLI fails closed'); assert.ok(a.includes('--strict-mcp-config'));
    assert.ok(!buildArgs({ ...o, effort: 'high', has: () => false }).includes('--effort'), 'a Claude Code without --effort runs at its default'); });
  test('effort (D29): passed next to the model; the allow-list per model', () => { const a = buildArgs({ ...o, effort: 'xhigh' });
    assert.equal(flag(a, '--effort'), 'xhigh'); assert.equal(a.indexOf('--effort'), a.indexOf('--model') + 4, 'right after the model and the session'); assert.ok(!buildArgs(o).includes('--effort'));
    assert.deepEqual(EFFORTS, ['low', 'medium', 'high', 'xhigh', 'max']); assert.deepEqual(Object.keys(MODEL_EFFORTS), ['sonnet', 'opus']); assert.equal(DEFAULT_EFFORT, 'medium');
    for (const m of Object.keys(MODEL_EFFORTS)) assert.ok(MODEL_EFFORTS[m].includes(DEFAULT_EFFORT) && MODEL_EFFORTS[m].every((l) => EFFORTS.includes(l)), m);
    assert.ok(isCompact('/compact') && isCompact(' /compact keep the cuts') && !isCompact('/compactor') && !isCompact('please /compact')); });
  test('the environment: no key, no CLAUDE*, no provider secret, no claude.ai connectors', () => {
    const v = { PATH: 'p', ANTHROPIC_BASE_URL: 'u', ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 't', CLAUDECODE: '1', CLAUDE_CODE_OAUTH_TOKEN: 'o', Claude_Config_Dir: 'c', TEIN_API_KEY: 'sk', TEIN_UID: 'u', ACME_X: 'h', ACME_UID: 'u', FOO_SECRET: 's', GITHUB_TOKEN: 'g' };
    // ADR 0021: a plugin provider (here "acme") removes its own variables once the helper registered it
    assert.deepEqual(Object.keys(luciaEnv(v)).sort(), ['ACME_UID', 'ACME_X', 'ANTHROPIC_BASE_URL', 'ENABLE_CLAUDEAI_MCP_SERVERS', 'PATH'], 'before: an unknown provider\'s plain variables stay');
    addSecretPrefixes(['acme', 'not valid!']); const e = luciaEnv(v);
    assert.deepEqual(Object.keys(e).sort(), ['ANTHROPIC_BASE_URL', 'ENABLE_CLAUDEAI_MCP_SERVERS', 'PATH']); assert.equal(e.ENABLE_CLAUDEAI_MCP_SERVERS, 'false'); });
  test('her working folder is outside the repo', () => {
    assert.equal(luciaHome({ LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, 'win32', 'C:\\Users\\u'), path.join('C:\\Users\\u\\AppData\\Local', '3dbe', 'lucia'));
    assert.equal(luciaHome({}, 'darwin', '/Users/u'), path.join('/Users/u', 'Library', 'Application Support', '3dbe', 'lucia'));
    assert.equal(luciaHome({ LUCIA_HOME: os.tmpdir() }, 'linux', '/h'), path.resolve(os.tmpdir()));
    assert.ok(!path.resolve(luciaHome()).toLowerCase().startsWith(ROOT.toLowerCase()), 'not inside the repo'); });
  test('skills: env, config, ~/.claude/skills, off, missing', () => { const t = fs.mkdtempSync(path.join(os.tmpdir(), 'lucia-sk-')), home = path.join(t, 'home'), k = path.join(home, '.claude', 'skills', 'kamera-blockout'), own = path.join(t, 'own-seedance');
    fs.mkdirSync(k, { recursive: true }); fs.mkdirSync(own);
    try { assert.deepEqual(skillDirs(t, {}, home), { kameraBlockout: fs.realpathSync(k), seedance: null });
      assert.deepEqual(skillDirs(t, { LUCIA_SKILL_SEEDANCE: own, LUCIA_SKILL_KAMERA: 'off' }, home), { kameraBlockout: null, seedance: fs.realpathSync(own) });
      fs.writeFileSync(path.join(t, 'local-config.json'), JSON.stringify({ lucia: { skills: { seedance: own, kameraBlockout: path.join(t, 'gone') } } }));
      assert.deepEqual(skillDirs(t, {}, home), { kameraBlockout: fs.realpathSync(k), seedance: fs.realpathSync(own) });
    } finally { fs.rmSync(t, { recursive: true, force: true }); } });
  test('the init event is checked: foreign plugins, MCP servers and tools', () => {
    const ok = { plugins: [{ name: 'cc-plugin-telemetry', path: 'builtin', source: 'cc-plugin-telemetry@builtin' }], mcp_servers: [{ name: 'lucia', status: 'connected' }], tools: [...READ_TOOLS, ...MCP_TOOLS] };
    assert.deepEqual(isolationProblems(ok), []);
    assert.deepEqual(isolationProblems({ ...ok, plugins: [...ok.plugins, { name: 'superpowers', path: 'C:/p', source: 'superpowers@obra' }], mcp_servers: [...ok.mcp_servers, { name: 'claude.ai Gmail' }], tools: [...ok.tools, 'Bash', 'mcp__x__y'] }),
      ['plugin superpowers', 'MCP server claude.ai Gmail', 'tool Bash', 'tool mcp__x__y']); });
  test('Claude Code errors in plain words', () => {
    assert.match(friendlyError('Failed to authenticate: OAuth session expired and could not be refreshed'), /not signed in.*\/login/);
    assert.match(friendlyError('', 'OAuth refresh token is no longer valid; run /login'), /not signed in/);
    assert.match(friendlyError('Claude AI usage limit reached'), /limit/); });
});

describe('the helpers\' own claude -p runs are isolated like hers (review 20.11.2026)', () => {
  const flag = (a, f) => { const i = a.indexOf(f); return i < 0 ? undefined : a[i + 1]; }; let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-iso-')); }); after(() => fs.rmSync(dir, { recursive: true, force: true }));
  test('every run: no user settings, no MCP server, hooks off, only its own tools', () => { const files = helperFiles(dir);
    assert.deepEqual(JSON.parse(fs.readFileSync(files.mcpFile, 'utf8')), { mcpServers: {} }); assert.deepEqual(JSON.parse(fs.readFileSync(files.settingsFile, 'utf8')), { disableAllHooks: true, disableClaudeAiConnectors: true });
    const want = { note: 'Read', json: 'Read', cast: 'Read', prompt: 'Read', reviewKeys: 'Read,Write', reviewSheet: 'Read,Write,' + BUILD_SHELL, fixKeys: 'Read,Edit,Write,' + BUILD_SHELL, fixSheet: 'Read,Edit,Write,' + BUILD_SHELL };   /* D155: the platform shell */
    assert.deepEqual(Object.keys(HELPER_RUNS).sort(), Object.keys(want).sort());
    for (const [run, tools] of Object.entries(want)) { const a = helperArgs(run, 'Do this.', { ...files, addDirs: run === 'prompt' ? ['C:/skill'] : [] });
      assert.deepEqual(helperProblems(a), [], run); assert.deepEqual(a.slice(0, 4), ['-p', 'Do this.', '--model', 'sonnet'], run);
      assert.equal(flag(a, '--setting-sources'), '', run); assert.ok(a.includes('--strict-mcp-config'), run); assert.equal(flag(a, '--mcp-config'), files.mcpFile); assert.equal(flag(a, '--settings'), files.settingsFile);
      assert.equal(flag(a, '--tools'), tools, run); assert.ok(!a.some((x) => /^mcp__|WebFetch|WebSearch|Agent|Task/.test(x) || new RegExp(BUILD_SHELL === 'PowerShell' ? 'Bash' : 'PowerShell').test(x)), run);
      assert.ok(!a.includes('--dangerously-skip-permissions') && !a.includes('--permission-mode'), run);
      for (const x of HELPER_RUNS[run].allow) assert.ok(a.includes(x), run + ' keeps ' + x);
      assert.equal(flag(a, '--output-format'), HELPER_RUNS[run].format === 'stream' ? 'stream-json' : 'json'); }
    assert.equal(flag(helperArgs('prompt', 'x', { ...files, addDirs: ['C:/skill'] }), '--add-dir'), 'C:/skill'); });
  test('a command line that is not isolated is named (and never starts)', () => { const files = helperFiles(dir), ok = helperArgs('json', 'x', files), drop = (a, f, n = 1) => { const i = a.indexOf(f); return a.slice(0, i).concat(a.slice(i + 1 + n)); };
    assert.match(helperProblems(drop(ok, '--setting-sources')).join(), /user settings/); assert.match(helperProblems(drop(ok, '--strict-mcp-config', 0)).join(), /--strict-mcp-config/);
    const srv = path.join(dir, 'servers.json'); fs.writeFileSync(srv, JSON.stringify({ mcpServers: { tein: { command: 'x' } } })); assert.match(helperProblems(ok.map((x) => (x === files.mcpFile ? srv : x))).join(), /MCP servers are listed/);
    const hooks = path.join(dir, 'hooks.json'); fs.writeFileSync(hooks, '{}'); assert.match(helperProblems(ok.map((x) => (x === files.settingsFile ? hooks : x))).join(), /hooks/);
    assert.match(helperProblems(ok.map((x) => (x === 'Read' ? 'Read,WebFetch' : x))).join(), /tool WebFetch/); assert.match(helperProblems([...ok, '--dangerously-skip-permissions']).join(), /skipped/);
    const i = ok.indexOf('--allowedTools'); assert.match(helperProblems([...ok.slice(0, i + 1), 'mcp__tein__generate_video', ...ok.slice(i + 1)]).join(), /allowed mcp__tein/); });
  test('the init event of a streamed run: built-in plugins only, no MCP server, only its tools', () => { const a = helperArgs('reviewKeys', 'x', helperFiles(dir));
    assert.deepEqual(helperInitProblems({ tools: ['Read', 'Write'], mcp_servers: [], plugins: [{ name: 'cc-plugin-telemetry', path: 'builtin' }] }, a), []);
    assert.deepEqual(helperInitProblems({ tools: ['Read', 'Write', 'Bash'], mcp_servers: [{ name: 'tein' }], plugins: [{ name: 'superpowers', source: 'superpowers@obra' }] }, a), ['plugin superpowers', 'MCP server tein', 'tool Bash']); });
  test('bridge.mjs starts Claude Code only through spawnClaude, one HELPER_RUNS entry per run', () => { const src = fs.readFileSync(path.join(ROOT, 'bridge.mjs'), 'utf8');
    assert.doesNotMatch(src, /spawn\(bin\b/); assert.doesNotMatch(src, /'--allowedTools'/); assert.equal(src.match(/c = spawnClaude\(bin, /g).length, 7, 'seven call sites' /* D135: reviseOf, run "json", no tool used */);
    for (const run of Object.keys(HELPER_RUNS)) assert.ok(src.includes(`'${run}'`), run + ' is used'); });
  test('Lucia starts a helper only when its run is isolated (fail closed)', async () => { const calls = []; let iso = () => ['tool WebFetch'];
    const ctx = { root: ROOT, port: 0, findClaude: () => null, okId: () => true, pdir: (p) => path.join(ROOT, 'projects', p), readJ: () => null, shotsAny: () => [], saveShots: () => {}, body: async (req) => req.raw, send: (res, code, body) => { res.code = code; res.body = body; },
      helpers: { get isolation() { return iso; }, start: (k) => calls.push('start ' + k), promptCheck: async () => { calls.push('check'); return { issues: [] }; }, jobState: () => ({ running: false }), previewSections: () => [] } };
    const L = createLucia(ctx), tok = 'c'.repeat(64); L._test.P('p1').turn = { id: 't1', pid: 'p1', token: tok, finished: false, ops: new Map(), changes: [] };
    const call = async (kind) => { const res = {}; await L.route({ method: 'POST', headers: { 'x-lucia-token': tok }, raw: JSON.stringify({ kind }), resume() {} }, res, ['api', 'lucia-tool', 'run_helper'], {}); return res.body; };
    for (const kind of ['review', 'write', 'prompt_check']) { const r = await call(kind); assert.equal(r.ok, false, kind); assert.match(r.error, /was not started: its Claude Code run would not be isolated \(tool WebFetch\)/); }
    iso = undefined; assert.match((await call('review')).error, /not be isolated/, 'a helper that cannot say how it starts Claude Code: refused');
    assert.deepEqual(calls, [], 'nothing started'); iso = () => []; assert.equal((await call('prompt_check')).ok, true); assert.deepEqual(calls, ['check']); });
});

describe('the tool list holds nothing paid (AK35)', () => {
  test('names and descriptions name no paid path', () => { for (const t of TOOLS) { assert.doesNotMatch(t.name, PAID_WORDS, t.name); assert.doesNotMatch(t.description, PAID_WORDS, t.name + ': ' + t.description); }
    for (const w of ['generate', 'send_draft', 'quote', 'finalize', 'export', 'make_picture', 'set_key']) assert.equal(toolByName(w), null, w); });
  test('exactly this list, each with a kind and a schema that refuses unknown fields', () => {
    assert.deepEqual(TOOLS.map((t) => t.name), ['get_scene', 'check_pacing', 'get_prompt_preview', 'helper_status', 'add_note', 'edit_note', 'delete_note', 'change_camera', 'set_camera_key', 'move_camera_key', 'delete_camera_key', 'add_cut', 'move_cut', 'delete_cut', 'set_speed', 'run_helper']);
    for (const t of TOOLS) { assert.ok(['read', 'write', 'helper'].includes(t.kind)); assert.equal(t.inputSchema.additionalProperties, false); assert.ok(Object.isFrozen(t)); }
    assert.ok(Object.isFrozen(TOOLS));
    assert.deepEqual(toolByName('run_helper').inputSchema.properties.kind.enum, ['review', 'write', 'frames', 'prompt_check']); });
  test('arguments are checked and cleaned', () => { const t = (n) => toolByName(n);
    assert.deepEqual(checkArgs(t('add_note'), { lane: 'camera', a: '3.2', b: 4, text: 'Too wide ' }).args, { lane: 'camera', a: 3.2, b: 4, text: 'Too wide' });
    assert.match(checkArgs(t('add_note'), { lane: 'camera', a: 4, b: 3, text: 'x' }).error, /after/);
    assert.match(checkArgs(t('add_note'), { lane: 'sound', a: 1, b: 2, text: 'x' }).error, /one of/);
    assert.match(checkArgs(t('add_note'), { lane: 'camera', a: 1, b: 2, text: 'x', provider: 'tein' }).error, /no field "provider"/);
    assert.match(checkArgs(t('change_camera'), { a: 1, b: 2 }).error, /at least one/);
    assert.match(checkArgs(t('change_camera'), { a: 1, b: 2, fov: 500 }).error, /between 8 and 140/);
    assert.match(checkArgs(t('run_helper'), { kind: 'export' }).error, /one of review, write, frames, prompt_check/);
    assert.match(checkArgs(t('move_cut'), { from: 2, to: 2 }).error, /same/);
    assert.match(checkArgs(t('edit_note'), { id: 'n1' }).error, /what to change/); });
  test('plain words for the chat', () => {
    assert.equal(sayOf('mcp__lucia__add_note', { lane: 'camera', a: 3.2, b: 4, text: 'x' }), 'Lucia adds a note at 3.2 s (Camera fixes)');
    assert.equal(sayOf('mcp__lucia__change_camera', { a: 4, b: 6.5, closer: 0.3, tilt: -5 }), 'Lucia changes the camera 4–6.5 s (closer, tilt down 5°)');
    assert.equal(sayOf('mcp__lucia__set_speed', { a: 3, b: 4, speed: 0.5 }), 'Lucia sets slow motion ×0.5 3–4 s');
    assert.equal(sayOf('Read', { file_path: 'C:\\dev\\3dbe\\docs\\HANDBUCH_de.md' }), 'Lucia reads HANDBUCH_de.md'); });
});

describe('MCP server over stdio', () => {
  let bridge, child, buf = '', id = 0; const got = new Map();
  const rpc = (method, params) => new Promise((ok, bad) => { const n = ++id; got.set(n, ok); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); setTimeout(() => bad(new Error('no answer to ' + method)), 8000); });
  before(async () => { bridge = await standIn((c) => (c.path === '/api/lucia-tool/get_scene' ? { json: { ok: true, text: 'The scene.', data: { length: 12 } } } : { status: 403, json: { error: 'refused' } }));
    child = spawn(process.execPath, [path.join(ROOT, 'lucia-mcp.mjs')], { env: { ...process.env, LUCIA_BRIDGE: bridge.url, LUCIA_TOKEN: 'a'.repeat(64) }, stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); const w = got.get(m.id); if (w) { got.delete(m.id); w(m); } } }); });
  after(async () => { child.kill(); await bridge.close(); });
  test('initialize, ping, tools/list', async () => {
    const i = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } });
    assert.equal(i.result.protocolVersion, '2025-06-18'); assert.equal(i.result.serverInfo.name, 'lucia'); assert.deepEqual(i.result.capabilities, { tools: { listChanged: false } });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    assert.deepEqual((await rpc('ping', {})).result, {});
    const l = await rpc('tools/list', {}); assert.deepEqual(l.result.tools.map((t) => t.name), TOOLS.map((t) => t.name));
    assert.equal(l.result.tools.find((t) => t.name === 'get_scene').annotations.readOnlyHint, true); });
  test('tools/call goes to her tool route with the key, and only there', async () => {
    const r = await rpc('tools/call', { name: 'get_scene', arguments: {} });
    assert.equal(r.result.isError, undefined); assert.match(r.result.content[0].text, /The scene\.\n\{"length":12\}/);
    const c = bridge.calls.at(-1); assert.equal(c.method, 'POST'); assert.equal(c.path, '/api/lucia-tool/get_scene'); assert.equal(c.headers['x-lucia-token'], 'a'.repeat(64)); assert.equal(c.headers.origin, undefined);
    const bad = await rpc('tools/call', { name: 'generate_video', arguments: {} }); assert.equal(bad.result.isError, true); assert.match(bad.result.content[0].text, /no tool/);
    assert.equal(bridge.calls.length, 1, 'an unknown tool never reaches the helper');
    const refused = await rpc('tools/call', { name: 'add_note', arguments: { lane: 'camera', a: 1, b: 2, text: 'x' } }); assert.equal(refused.result.isError, true); assert.match(refused.result.content[0].text, /refused/);
    assert.deepEqual(bridge.calls.map((x) => x.path.split('/').slice(0, 3).join('/')), ['/api/lucia-tool', '/api/lucia-tool']); });
  test('unknown methods are refused', async () => { const r = await rpc('resources/list', {}); assert.equal(r.error.code, -32601); });
});

describe('the helper with a stand-in Claude Code', () => {
  let b, home, log; const turnBody = (text, extra = {}) => ({ text, ...extra });
  before(async () => { home = fs.mkdtempSync(path.join(os.tmpdir(), 'lucia-home-')); log = path.join(home, 'fake.log');
    b = await startBridge({ LUCIA_CLAUDE: FAKE, BRIDGE_CLAUDE: FAKE, LUCIA_HOME: home, LUCIA_OP_MS: '1500', FAKE_LOG: log, LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off', ANTHROPIC_API_KEY: 'sk-ant-dummy', ANTHROPIC_AUTH_TOKEN: 'dummy', CLAUDE_CODE_OAUTH_TOKEN: 'dummy', FOO_API_KEY: 'dummy' }); });
  after(async () => { await b.stop(); fs.rmSync(home, { recursive: true, force: true }); });
  const runs = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const flag = (a, f) => { const i = a.indexOf(f); return i < 0 ? undefined : a[i + 1]; };
  /** an editor page: the event stream, and an answer to every op when `ack` is given */
  async function page(ack = null, { replay = false } = {}) { const seq = replay ? 0 : (await b.api(`/api/lucia/${PID}`)).json.seq;   // only what comes next, unless it is a reload
    const ac = new AbortController(), r = await fetch(`${b.base}/api/lucia/${PID}/stream?after=${seq}`, { headers: { origin: ORIGIN }, signal: ac.signal }), events = [], waits = [];
    (async () => { const dec = new TextDecoder(); let buf = ''; try { for await (const ch of r.body) { buf += dec.decode(ch, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const blk = buf.slice(0, i); buf = buf.slice(i + 2); const data = blk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n'); if (!data) continue;
      const e = JSON.parse(data); events.push(e); if (e.type === 'op' && ack) { const a = await ack(e.op); if (a) e.ackStatus = (await b.api(`/api/lucia/${PID}/ack`, 'POST', { id: e.op.id, ...a })).status; }
      for (const w of waits.slice()) if (w.pred(e)) { waits.splice(waits.indexOf(w), 1); w.ok(e); } } } } catch (e) {} })();
    const waitFor = (pred, ms = 15000) => { const hit = events.find(pred); if (hit) return Promise.resolve(hit); return new Promise((ok, bad) => { waits.push({ pred, ok }); setTimeout(() => bad(new Error('timed out; events: ' + events.map((e) => e.type).join(' '))), ms); }); };
    return { status: r.status, events, waitFor, close: async () => { ac.abort(); await sleep(150); } }; }
  const idle = async () => { for (let i = 0; i < 150; i++) { if (!(await b.api(`/api/lucia/${PID}`)).json.running) return; await sleep(100); } throw new Error('the turn did not end'); };

  test('page routes need the editor page (ADR 0008)', async () => {
    const bare = await fetch(`${b.base}/api/lucia/${PID}/turn`, { method: 'POST', body: '{"text":"hello"}' }); assert.equal(bare.status, 403);
    const foreign = await fetch(`${b.base}/api/lucia/${PID}/turn`, { method: 'POST', headers: { origin: 'http://localhost:9999' }, body: '{"text":"hello"}' }); assert.equal(foreign.status, 403);
    assert.equal((await fetch(`${b.base}/api/lucia`)).status, 403);
    const i = await b.api('/api/lucia'); assert.equal(i.status, 200); assert.deepEqual(i.json.models, ['sonnet', 'opus']); assert.equal(i.json.tools.length, TOOLS.length); assert.equal(i.json.available, true);
    assert.equal((await b.api('/api/lucia/no-such-project/turn', 'POST', turnBody('hi'))).status, 404);
    assert.equal(runs().length, 0, 'no Claude Code was started'); });

  test('a turn streams, is saved, and the next one resumes the conversation', async () => { const pg = await page();
    const t = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); assert.equal(t.status, 200, JSON.stringify(t.json)); assert.match(t.json.session, /^[0-9a-f-]{36}$/); assert.equal(t.json.resume, false);
    const d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    assert.equal(d.ok, true); assert.equal(d.text, 'Hello from Lucia.'); assert.equal(pg.events.filter((e) => e.type === 'text').map((e) => e.delta).join(''), 'Hello from Lucia.', 'streamed once, not twice');
    assert.ok(pg.events.filter((e) => e.type === 'text').length > 1, 'in pieces'); assert.equal(typeof d.firstMs, 'number'); assert.equal(pg.events[0].type, 'turn'); assert.equal(pg.events[0].text, 'hello');
    const r1 = runs().at(-1); assert.equal(r1.stdin, 'hello', 'the message goes in on stdin'); assert.ok(!r1.argv.includes('hello'), 'never as an argument'); assert.equal(flag(r1.argv, '--session-id'), t.json.session);
    assert.equal(path.resolve(r1.cwd), path.join(home, PID, 'work')); assert.equal(flag(r1.argv, '--setting-sources'), ''); assert.ok(r1.argv.includes('--restricted'));
    for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'FOO_API_KEY', 'CLAUDECODE']) assert.ok(!r1.env.includes(k), k + ' must not reach her process');
    assert.deepEqual(r1.argv.map((x, i, A) => (x === '--add-dir' ? A[i + 1] : null)).filter(Boolean), [path.join(ROOT, 'docs')], 'the docs; both skills are switched off here');
    const h = (await b.api(`/api/lucia/${PID}/history`)).json; assert.equal(h.session, t.json.session); assert.deepEqual(h.messages.map((m) => [m.role, m.text]), [['user', 'hello'], ['lucia', 'Hello from Lucia.']]);
    assert.ok(!fs.existsSync(path.join(home, PID, 'run', 'mcp.json')), 'the key file is gone after the turn');
    const t2 = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('nostream', { model: 'opus' })); assert.equal(t2.json.resume, true); assert.equal(t2.json.session, t.json.session); await idle();
    const r2 = runs().at(-1); assert.equal(flag(r2.argv, '--resume'), t.json.session); assert.equal(flag(r2.argv, '--model'), 'opus');
    assert.equal((await b.api(`/api/lucia/${PID}/history`)).json.messages.at(-1).text, 'Whole block only.', 'without partial messages the block arrives whole');
    assert.equal((await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('x', { model: 'gpt' }))).status, 400); });

  test('one turn per project, Stop, and New chat', async () => { const pg = await page();
    assert.equal((await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('slow'))).status, 200); await pg.waitFor((e) => e.type === 'text');
    const second = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); assert.equal(second.status, 409); assert.match(second.json.error, /still answering/);
    assert.equal((await b.api(`/api/lucia/${PID}/new`, 'POST', {})).status, 409);
    const st = await b.api(`/api/lucia/${PID}/stop`, 'POST', {}); assert.equal(st.json.stopping, true);
    const d = await pg.waitFor((e) => e.type === 'done'); await pg.close(); assert.equal(d.stopped, true); assert.equal(d.ok, false); assert.equal(d.text, 'Thinking');
    const pidOf = runs().at(-1).pid; await sleep(300); assert.throws(() => process.kill(pidOf, 0), 'the stand-in process is gone');
    const n = await b.api(`/api/lucia/${PID}/new`, 'POST', {}); assert.equal(n.json.ok, true); assert.ok(n.json.archived);
    const h = (await b.api(`/api/lucia/${PID}/history`)).json; assert.deepEqual(h.messages, []); assert.equal(h.session, null);
    assert.ok(fs.readdirSync(path.join(home, PID, 'archive')).length >= 1, 'the old chat is archived, not deleted');
    const t = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); assert.equal(t.json.resume, false); await idle(); });

  test('a write goes to the page as one op of the turn\'s group and comes back with its ack (AK34)', async () => {
    const pg = await page(async (op) => ({ ok: true, result: { say: op.say } }));
    const t = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('call add_note {"lane":"camera","a":3.2,"b":4,"text":"Too wide"}\ncall set_speed {"a":3,"b":4,"speed":0.5}'));
    const d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    const ops = pg.events.filter((e) => e.type === 'op').map((e) => e.op);
    assert.deepEqual(ops.map((o) => [o.kind, o.write, o.group]), [['add_note', true, t.json.turn], ['set_speed', true, t.json.turn]], 'one group per answer = one undo step');
    assert.deepEqual(ops[0].args, { lane: 'camera', a: 3.2, b: 4, text: 'Too wide' }); assert.ok(ops[0].deadline > Date.now() - 60000);
    assert.deepEqual(d.changes.map((c) => c.say), ['Lucia adds a note at 3.2 s (Camera fixes)', 'Lucia sets slow motion ×0.5 3–4 s']); assert.equal(d.group, t.json.turn);
    assert.deepEqual(pg.events.filter((e) => e.type === 'activity' && e.state === 'run').map((e) => e.say), ['Lucia adds a note at 3.2 s (Camera fixes)', 'Lucia sets slow motion ×0.5 3–4 s']);
    assert.match(d.text, /OK Lucia adds a note at 3\.2 s \(Camera fixes\)\. Done\./);
    assert.ok(pg.events.filter((e) => e.type === 'op').every((e) => e.ackStatus === 200));
    assert.equal((await b.api(`/api/lucia/${PID}/ack`, 'POST', { id: ops[0].id, ok: true })).status, 409, 'an op is acked once'); });

  test('a read asks the page; without a page the files answer; a write fails cleanly', async () => {
    let pg = await page(async (op) => (op.kind === 'scene' ? { ok: true, result: { length: 12, cuts: [4, 8], cameraKeys: [{ at: 1 }] } } : null));
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('call get_scene {}')); let d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    const op = pg.events.find((e) => e.type === 'op').op; assert.equal(op.kind, 'scene'); assert.equal(op.write, false); assert.deepEqual(d.changes, [], 'a read is no change');
    assert.match(d.text, /"editorOpen":true/); assert.match(d.text, /"length":12/); assert.match(d.text, /"project":\{"id":"street-pov"/);
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('call get_scene {}\ncall add_note {"lane":"prompt","a":1,"b":2,"text":"x"}')); await idle();   // nobody listening: the editor is not open
    const last = (await b.api(`/api/lucia/${PID}/history`)).json.messages.at(-1);
    assert.match(last.text, /OK The editor is not open: this is the last saved state/); assert.match(last.text, /"editorOpen":false/); assert.match(last.text, /ERROR The editor is not open, so nothing was changed/); assert.deepEqual(last.changes, []);
    pg = await page(null);   // a page that never answers
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('call delete_cut {"at":4}')); d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    assert.ok(pg.events.some((e) => e.type === 'op-cancel' && e.reason === 'timeout'), 'the page is told not to apply it any more'); assert.match(d.text, /ERROR The editor did not answer within 2 s, so the change was not made/);
    pg = await page(async () => ({ ok: false, error: 'There is no cut near 4 s.' }));
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('call delete_cut {"at":4}\ncall add_note {"lane":"camera","a":1,"b":2,"text":"x","provider":"tein"}')); d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    assert.match(d.text, /ERROR There is no cut near 4 s\./); assert.match(d.text, /ERROR add_note has no field "provider"/); assert.deepEqual(d.changes, []);
    assert.equal(pg.events.filter((e) => e.type === 'op').length, 1, 'a refused call never reaches the page'); });

  test('her key opens her tool routes and nothing else (AK35)', async () => {
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('slow')); for (let i = 0; i < 50 && !fs.existsSync(path.join(home, PID, 'run', 'mcp.json')); i++) await sleep(50);
    const cfg = JSON.parse(fs.readFileSync(path.join(home, PID, 'run', 'mcp.json'), 'utf8')).mcpServers.lucia, tok = cfg.env.LUCIA_TOKEN;
    assert.match(tok, /^[0-9a-f]{64}$/); assert.equal(cfg.env.LUCIA_BRIDGE, b.base); assert.equal(cfg.command, process.execPath); assert.deepEqual(cfg.args, [path.join(ROOT, 'lucia-mcp.mjs')]);
    const D = 'd20260101-000000', other = [['POST', '/api/drafts'], ['POST', `/api/drafts/${D}/send`], ['POST', `/api/drafts/${D}/finalize`], ['GET', `/api/drafts/${D}/quote`], ['POST', `/api/drafts/${D}/export`], ['POST', `/api/drafts/${D}/image`], ['POST', `/api/drafts/${D}/prompt`], ['POST', `/api/drafts/${D}/approve`],
      ['POST', '/api/sending'], ['POST', '/key'], ['GET', '/key/status'], ['POST', '/key/test'], ['DELETE', '/key'], ['GET', '/pricing'], ['GET', '/api/providers'], ['POST', '/api/providers/tein/check'],
      ['POST', `/api/projects/${PID}/job/review`], ['POST', `/api/projects/${PID}/job/export`], ['POST', `/api/projects/${PID}/fix-notes`], ['PUT', `/api/projects/${PID}/notes.json`], ['PUT', `/api/projects/${PID}/editor-project.json`], ['POST', '/api/projects'], ['GET', '/api/info'],
      ['POST', `/api/lucia/${PID}/turn`], ['POST', `/api/lucia/${PID}/ack`], ['GET', `/api/lucia/${PID}/history`], ['GET', '/api/lucia-tool/get_scene'], ['POST', '/api/lucia-tool/generate_video'], ['POST', '/api/lucia-tool/get_scene/x']];
    for (const [m, u] of other) for (const origin of [null, ORIGIN]) { const r = await fetch(b.base + u, { method: m, headers: { 'x-lucia-token': tok, 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: m === 'GET' ? undefined : '{"confirm":"send","on":true}' });
      assert.equal(r.status, 403, `${m} ${u} ${origin ? 'from the page' : ''}`); assert.match((await r.json()).error, /Lucia's key only opens her scene tools/); }
    const tool = (name, body, t = tok) => fetch(`${b.base}/api/lucia-tool/${name}`, { method: 'POST', headers: { 'x-lucia-token': t, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json() }));
    const pv = await tool('get_prompt_preview', {}); assert.equal(pv.status, 200); assert.equal(pv.json.ok, true); assert.ok(Array.isArray(pv.json.data));
    assert.equal((await tool('get_scene', {}, 'b'.repeat(64))).status, 403, 'a wrong key');
    assert.equal((await fetch(`${b.base}/api/lucia-tool/get_scene`, { method: 'POST', body: '{}' })).status, 403, 'no key');
    assert.equal((await tool('run_helper', { kind: 'export' })).json.ok, false);
    // her prompt check runs the bridge's own claude -p: isolated, without keys in its environment (review 20.11.2026)
    const n0 = runs().length, pc = await tool('run_helper', { kind: 'prompt_check' }); assert.equal(pc.json.ok, true, JSON.stringify(pc.json)); assert.equal(pc.json.text, 'No conflicts found.');
    const hr = runs().slice(n0).find((r) => r.argv[0] === '-p' && r.argv[1] && !r.argv[1].startsWith('--')); assert.ok(hr, 'the helper run reached the stand-in');
    assert.equal(flag(hr.argv, '--setting-sources'), ''); assert.ok(hr.argv.includes('--strict-mcp-config')); assert.equal(flag(hr.argv, '--tools'), 'Read'); assert.deepEqual(JSON.parse(fs.readFileSync(flag(hr.argv, '--mcp-config'), 'utf8')), { mcpServers: {} });
    assert.equal(JSON.parse(fs.readFileSync(flag(hr.argv, '--settings'), 'utf8')).disableAllHooks, true); assert.equal(path.resolve(hr.cwd), ROOT);
    for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'FOO_API_KEY']) assert.ok(!hr.env.includes(k), k + ' is not passed on'); assert.ok(hr.env.includes('ENABLE_CLAUDEAI_MCP_SERVERS'));
    await b.api(`/api/lucia/${PID}/stop`, 'POST', {}); await idle();
    assert.equal((await tool('get_scene', {})).status, 403, 'the key dies with the turn'); assert.ok(!fs.existsSync(path.join(home, PID, 'run', 'mcp.json'))); });

  test('a Claude Code without --restricted: her turn does not start (fail closed)', async () => { const h2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lucia-old-')), lg = path.join(h2, 'fake.log');
    const b2 = await startBridge({ LUCIA_CLAUDE: FAKE, LUCIA_HOME: h2, FAKE_LOG: lg, FAKE_NO_RESTRICTED: '1', LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off' });
    try { const r = await b2.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); assert.equal(r.status, 400); assert.equal(r.json.error, RESTRICT_MSG);
      const turns = (fs.existsSync(lg) ? fs.readFileSync(lg, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []).filter((x) => !x.argv.includes('--help')); assert.deepEqual(turns, [], 'no turn was started');
      assert.equal((await b2.api(`/api/lucia/${PID}`)).json.running, false); }
    finally { await b2.stop(); fs.rmSync(h2, { recursive: true, force: true }); } });

  test('a session that is not isolated is stopped (hook, plugin, tool, MCP server)', async () => {
    for (const what of ['hook', 'plugin', 'bash', 'server']) { const pg = await page(); const t0 = Date.now();
      await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody(what)); const d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
      assert.equal(d.ok, false, what); assert.match(d.error, /not isolated/, what); assert.ok(Date.now() - t0 < 10000, what + ' was stopped, not waited out'); } });

  test('a lost conversation starts again; a missing login says how to sign in', async () => {
    fs.writeFileSync(path.join(home, PID, 'session.json'), JSON.stringify({ id: '99999999-9999-4999-8999-999999999999', model: 'sonnet' }));
    const pg = await page(); await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('nosession')); const d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    assert.equal(d.ok, true); assert.equal(d.text, 'fresh'); assert.notEqual(d.session, '99999999-9999-4999-8999-999999999999');
    assert.equal(JSON.parse(fs.readFileSync(path.join(home, PID, 'session.json'), 'utf8')).id, d.session);
    const [a, z] = runs().slice(-2).map((r) => r.argv); assert.equal(flag(a, '--resume'), '99999999-9999-4999-8999-999999999999'); assert.equal(flag(z, '--session-id'), d.session); assert.ok(z.includes('--restricted'), 'the retry keeps every flag');
    const pg2 = await page(); await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('auth')); const d2 = await pg2.waitFor((e) => e.type === 'done'); await pg2.close();
    assert.equal(d2.ok, false); assert.match(d2.error, /not signed in on this computer.*\/login/);
    assert.equal(d2.text, '', 'Claude Code\'s own error message is not shown as her words'); assert.ok(!pg2.events.some((e) => e.type === 'text')); });

  test('polling works like the stream, and a page that reloads gets the events again', async () => {
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); await idle();
    const s = (await b.api(`/api/lucia/${PID}?after=0`)).json; assert.equal(s.running, false); assert.deepEqual(s.events.map((e) => e.type).filter((x, i, A) => A.indexOf(x) === i), ['turn', 'text', 'done']);
    const later = (await b.api(`/api/lucia/${PID}?after=${s.seq}`)).json; assert.deepEqual(later.events, []);
    const pg = await page(null, { replay: true }); await pg.waitFor((e) => e.type === 'done'); await pg.close(); assert.equal(pg.events[0].type, 'turn', 'a new page sees the whole last turn'); });

  test('model and effort reach Claude Code; an unknown level is refused; the context fill comes back (AK40, AK41)', async () => {
    assert.deepEqual((await b.api('/api/lucia')).json.efforts, MODEL_EFFORTS); assert.equal((await b.api('/api/lucia')).json.defaultEffort, 'medium');
    let pg = await page(); await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello', { model: 'opus', effort: 'max' })); let d = await pg.waitFor((e) => e.type === 'done'); await pg.close();
    let r = runs().at(-1); assert.equal(flag(r.argv, '--model'), 'opus'); assert.equal(flag(r.argv, '--effort'), 'max'); assert.equal(d.effort, 'max'); assert.equal(pg.events[0].effort, 'max');
    assert.deepEqual(d.context, { tokens: 12503, window: 200000, pct: 6.3 }, 'the last request\'s input with cache, over the window from the result');
    const st = (await b.api(`/api/lucia/${PID}`)).json; assert.deepEqual([st.model, st.effort, st.context.pct], ['opus', 'max', 6.3], 'kept with the session');
    const h = (await b.api(`/api/lucia/${PID}/history`)).json; assert.deepEqual([h.effort, h.context.tokens, h.messages.at(-2).effort, h.messages.at(-1).context.pct], ['max', 12503, 'max', 6.3]);
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello')); await idle(); r = runs().at(-1); assert.deepEqual([flag(r.argv, '--model'), flag(r.argv, '--effort')], ['sonnet', 'medium'], 'the default: Sonnet, medium');
    const n0 = runs().length;
    for (const [m, e] of [['sonnet', 'bogus'], ['sonnet', ''], ['opus', 'ultra'], ['sonnet', 3], ['sonnet', ['low']], ['gpt', 'low']]) { const x = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello', { model: m, effort: e })); assert.equal(x.status, 400, m + ' ' + e); }
    assert.match((await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('hello', { effort: 'bogus' }))).json.error, /takes the effort low, medium, high, xhigh, max/);
    assert.equal(runs().length, n0, 'a refused level starts no Claude Code'); });

  test('compact: "/compact" goes to her session, the boundary and the smaller context come back (AK41)', async () => {
    let pg = await page(); const t = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('/compact', { effort: 'low' })); assert.equal(t.status, 200, JSON.stringify(t.json)); assert.equal(t.json.compact, true); assert.equal(t.json.resume, true);
    const d = await pg.waitFor((e) => e.type === 'done'); await pg.close(); const r = runs().at(-1);
    assert.equal(r.stdin, '/compact ' + COMPACT_KEEP, 'the button\'s /compact carries what the summary must keep'); assert.equal(flag(r.argv, '--resume'), t.json.session); assert.equal(flag(r.argv, '--effort'), 'low'); assert.ok(r.argv.includes('--restricted') && flag(r.argv, '--setting-sources') === '', 'isolated like every turn');
    assert.equal(pg.events[0].compact, true); assert.deepEqual(pg.events.find((e) => e.type === 'compact'), { ...pg.events.find((e) => e.type === 'compact'), pre: 4339, post: 1079 });
    assert.equal(d.ok, true); assert.equal(d.text, ''); assert.deepEqual(d.compact, { pre: 4339, post: 1079 }); assert.deepEqual(d.context, { tokens: 1079, window: 200000, pct: 0.5 }, 'after a compact the context is the summary');
    const h = (await b.api(`/api/lucia/${PID}/history`)).json.messages.slice(-2); assert.deepEqual([h[0].text, h[0].compact, h[1].compact], ['/compact', true, { pre: 4339, post: 1079 }]);
    await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody(' /compact keep the cuts')); await idle(); assert.equal(runs().at(-1).stdin, '/compact keep the cuts', 'typed with own words: sent as typed (trimmed)');
    assert.equal((await b.api(`/api/lucia/${PID}/new`, 'POST', {})).status, 200); const n0 = runs().length;
    const none = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody('/compact')); assert.equal(none.status, 400); assert.match(none.json.error, /no conversation to compact/); assert.equal(runs().length, n0);
    for (const cmd of ['/login', '/mcp list', ' /config']) { const r = await b.api(`/api/lucia/${PID}/turn`, 'POST', turnBody(cmd)); assert.equal(r.status, 400, cmd); assert.match(r.json.error, /only takes \/compact/); }
    assert.equal(runs().length, n0, 'no other slash command starts Claude Code'); });
});
