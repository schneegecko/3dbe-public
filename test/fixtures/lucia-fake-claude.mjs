// A stand-in for Claude Code in test/lucia.test.mjs: no model, no network, no login. It answers --help with the flags the
// helper looks for, prints stream-json like `claude -p --output-format stream-json --verbose`, and plays the model's part
// for a few scripted messages. For "call <tool> <json>" it starts the real lucia-mcp.mjs from --mcp-config and calls the tool
// over stdio, so the whole chain (helper -> Claude Code -> MCP server -> helper -> page) is exercised.
//   FAKE_LOG=<file>  each run appends { argv, cwd, env keys, stdin }
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const argv = process.argv.slice(2);
if (argv.includes('--help')) { console.log('Usage: claude [options]\n  --include-partial-messages\n  --include-hook-events\n' + (process.env.FAKE_NO_RESTRICTED ? '' : '  --restricted\n') + '  --effort <level>\n  --permission-prompts <target>\n  --setting-sources <s>\n  --tools <t>\n  --strict-mcp-config\n  --mcp-config <c>'); process.exit(0); }
const val = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let stdin = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) stdin += c;
const sid = val('--resume') || val('--session-id'), prompt = stdin.trim();
if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ argv, cwd: process.cwd(), env: Object.keys(process.env), stdin, pid: process.pid }) + '\n');

// ---- a tiny MCP client for the server in --mcp-config
let mcp = null, mid = 0; const waiting = new Map();
function mcpStart() { const cfg = JSON.parse(fs.readFileSync(val('--mcp-config'), 'utf8')).mcpServers.lucia;
  const c = spawn(cfg.command, cfg.args, { env: { ...process.env, ...cfg.env }, stdio: ['pipe', 'pipe', 'inherit'] }); let buf = '';
  c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } } });
  mcp = c; }
const rpc = (method, params) => new Promise((ok) => { const id = ++mid; waiting.set(id, ok); mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
// a helper run of the bridge (review, write, prompt check, ...): its MCP list is empty; answer like `claude -p --output-format json` (or stream-json)
{ let cfg = null; try { cfg = JSON.parse(fs.readFileSync(val('--mcp-config'), 'utf8')); } catch (e) {}
  if (!cfg || !(cfg.mcpServers || {}).lucia) { const tools = String(val('--tools') || '').split(',').filter(Boolean), result = process.env.FAKE_HELPER_RESULT || '{"issues":[]}';
    if (val('--output-format') === 'stream-json') out({ type: 'system', subtype: 'init', session_id: 'helper', model: 'claude-fake', tools, mcp_servers: [], plugins: [{ name: 'cc-plugin-telemetry', path: 'builtin' }] });
    out({ type: 'result', subtype: 'success', is_error: false, result, session_id: 'helper' }); process.exit(0); } }
mcpStart();
await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fake-claude', version: '0' } });
mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
const listed = (await rpc('tools/list', {})).result.tools.map((t) => 'mcp__lucia__' + t.name);

if (prompt === 'hook') out({ type: 'system', subtype: 'hook_started', hook_name: 'SessionStart:startup', hook_event: 'SessionStart', session_id: sid });
if (prompt === 'nosession' && val('--resume')) { out({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'No conversation found with session ID: ' + sid, session_id: sid }); mcp.kill(); process.exit(1); }
out({ type: 'system', subtype: 'init', session_id: sid, cwd: process.cwd(), model: 'claude-fake', tools: [...(prompt === 'bash' ? ['Bash'] : []), 'Glob', 'Grep', 'Read', ...listed],
  mcp_servers: [{ name: 'lucia', status: 'connected' }, ...(prompt === 'server' ? [{ name: 'claude.ai Gmail', status: 'connected' }] : [])],
  plugins: [{ name: 'cc-plugin-telemetry', path: 'builtin', source: 'cc-plugin-telemetry@builtin' }, ...(prompt === 'plugin' ? [{ name: 'superpowers', path: 'C:/x', source: 'superpowers@obra' }] : [])], permissionMode: 'default', apiKeySource: 'none' });
if (['hook', 'plugin', 'bash', 'server'].includes(prompt)) { await sleep(20000); process.exit(0); }   // the helper should stop this turn itself
const MU = { 'claude-fake': { contextWindow: 200000 } };
// '/compact ...' (D30), as claude -p answered it on 20.11.2026: the boundary with its token counts, the summary as a user string, the command's output, an empty result
if (/^\/compact(\s|$)/.test(prompt)) { await sleep(30); out({ type: 'system', subtype: 'compact_boundary', session_id: sid, compact_metadata: { trigger: 'manual', pre_tokens: 4339, post_tokens: 1079 } });
  out({ type: 'user', message: { role: 'user', content: 'This session is being continued from a previous conversation. Summary: ...' } }); out({ type: 'user', message: { role: 'user', content: '<local-command-stdout>Compacted </local-command-stdout>' } });
  out({ type: 'result', subtype: 'success', is_error: false, result: '', session_id: sid, usage: { input_tokens: 0, output_tokens: 0 }, modelUsage: MU }); mcp.kill(); process.exit(0); }
// the usage of her last request (D30: context = input with cache, 12,503 of 200,000 = 6.3 %)
const USAGE = { input_tokens: 3, cache_read_input_tokens: 12000, cache_creation_input_tokens: 500, output_tokens: 20 };
const say = async (t, stream = true) => { out({ type: 'stream_event', event: { type: 'message_start' } });
  if (stream) for (const piece of t.match(new RegExp(`.{1,${Math.max(6, Math.ceil(t.length / 12))}}`, 'gs'))) { out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: piece } } }); await sleep(2); }   // about a dozen pieces
  out({ type: 'assistant', message: { model: 'claude-fake', usage: USAGE, content: [{ type: 'text', text: t }] } }); };
const done = (result, extra = {}) => { out({ type: 'result', subtype: 'success', is_error: false, result, session_id: sid, modelUsage: MU, ...extra }); mcp.kill(); process.exit(0); };

if (prompt === 'auth') { out({ type: 'assistant', message: { model: '<synthetic>', content: [{ type: 'text', text: 'Failed to authenticate: OAuth session expired and could not be refreshed' }] }, error: 'authentication_failed' });
  out({ type: 'result', subtype: 'success', is_error: true, result: 'Failed to authenticate: OAuth session expired and could not be refreshed', session_id: sid }); mcp.kill(); process.exit(1); }
if (prompt === 'slow') { await say('Thinking'); await sleep(60000); done('late'); }
if (prompt === 'nostream') { await say('Whole block only.', false); done('Whole block only.'); }
if (prompt === 'nosession') { await say('fresh'); done('fresh'); }
// FAKE_SCRIPT=<json file> { "<message>": { "calls": ["call ...", "wait 300"], "text": "her answer" } }: a scripted conversation (tools/theme-shots.mjs)
const scripted = process.env.FAKE_SCRIPT ? (JSON.parse(fs.readFileSync(process.env.FAKE_SCRIPT, 'utf8'))[prompt] || null) : null;
if (scripted && !(scripted.calls || []).length) { await say(scripted.text); done(scripted.text); }
const calls = (scripted ? scripted.calls : prompt.split('\n')).filter((l) => l.startsWith('call ') || l.startsWith('wait '));   // 'wait <ms>' pauses between two tool calls (a hand edit during her answer)
if (calls.length) { const said = [];
  for (const [i, l] of calls.entries()) { if (l.startsWith('wait ')) { await sleep(+l.slice(5) || 0); continue; } const m = /^call (\S+)\s*(.*)$/.exec(l), name = m[1], args = m[2] ? JSON.parse(m[2]) : {}, id = 'toolu_' + i;
    out({ type: 'stream_event', event: { type: 'message_start' } }); out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'mcp__lucia__' + name, input: args }] } });
    const r = (await rpc('tools/call', { name, arguments: args })).result, text = r.content.map((c) => c.text).join('\n');
    out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: !!r.isError, content: [{ type: 'text', text }] }] } }); said.push((r.isError ? 'ERROR ' : 'OK ') + text); }
  const t = scripted ? scripted.text : 'Tool results:\n' + said.join('\n'); await say(t); done(t); }
await say('Hello from Lucia.'); done('Hello from Lucia.');
