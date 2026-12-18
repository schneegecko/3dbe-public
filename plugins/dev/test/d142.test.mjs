// D142: 3DBE headless. An MCP server for Claude Code (tools/mcp/3dbe-mcp.mjs, stdio) and the allowlist of helper routes it may call
// (tools/mcp/allow.mjs), documented in docs/guides/HEADLESS.md. Rights: build, never money. Here it talks to a test helper with the
// network off and a stand-in Claude (test/fixtures/build-fake-claude.mjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { spawn } from 'node:child_process';
import { startBridge, ROOT } from '../../../test/helpers.mjs';
import { allowed } from '../../../tools/mcp/allow.mjs';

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

test('D142 the allowlist: the build and read routes pass, every paid, key, sign-in, switch and delete route is refused', () => {
  for (const [m, p, q] of [['GET', '/api/info'], ['GET', '/api/projects'], ['POST', '/api/projects'], ['GET', '/api/projects/my-scene/build'], ['POST', '/api/projects/my-scene/build/start'], ['POST', '/api/projects/my-scene/build/stop'],
    ['GET', '/api/projects/my-scene/stills/t003.20.png'], ['GET', '/api/projects/my-scene/editor-project.json'], ['GET', '/api/projects/my-scene/beats'], ['GET', '/api/projects/my-scene/job/export'], ['POST', '/api/projects/my-scene/job/export'],
    ['GET', '/api/drafts'], ['POST', '/api/drafts'], ['GET', '/api/drafts/d20261123-101010'], ['POST', '/api/drafts/d20261123-101010/prompt'], ['GET', '/api/drafts/d20261123-101010/quote', { provider: 'tein' }]])
    assert.equal(allowed(m, p, q), true, m + ' ' + p);
  for (const [m, p, q] of [['POST', '/key'], ['DELETE', '/key'], ['GET', '/key/status'], ['POST', '/key/test'], ['POST', '/api/sending'], ['GET', '/api/sending'], ['POST', '/api/providers/higgsfield/connect'], ['DELETE', '/api/providers/higgsfield/connect'], ['POST', '/api/providers/topview/key'],
    ['POST', '/api/drafts/d20261123-101010/send'], ['POST', '/api/drafts/d20261123-101010/finalize'], ['POST', '/api/drafts/d20261123-101010/approve'], ['POST', '/api/drafts/d20261123-101010/image'], ['POST', '/api/drafts/d20261123-101010/image/resume'], ['POST', '/api/drafts/d20261123-101010/refs'],
    ['POST', '/api/projects/my-scene/trash'], ['POST', '/api/projects/restore'], ['PUT', '/api/projects/my-scene/editor-project.json'], ['GET', '/api/projects/my-scene/stills/../../key'], ['GET', '/api/projects/..%2Fkey/build'], ['GET', '/api/projects/my-scene/build/../../../key/status'],
    ['POST', '/api/lucia/chat'], ['GET', '/api/drafts/d20261123-101010/quote', { provider: 'tein', plan: 'x' }], ['GET', '/api/drafts/d20261123-101010', { a: 'b' }], ['GET', '/oauth/higgsfield/callback'], ['PUT', '/api/drafts/d20261123-101010/prompt']])
    assert.equal(allowed(m, p, q), false, m + ' ' + p + ' is refused');
});


