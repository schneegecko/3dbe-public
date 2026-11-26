// A stand-in for Claude Code in test/d130.test.mjs ("Build with Claude", ADR 0019): no model, no network, no login.
// It prints stream-json like `claude -p --output-format stream-json --verbose` and plays one of a few parts. The part is the
// text of the file FAKE_BUILD_MODE points at, so one helper can be asked for several in a row:
//   ok       writes PLAN.md into the project folder, marks it built, ends well
//   slow     starts and then waits (to be stopped, to run into the time limit, to block a second start)
//   foreign  its init event lists an MCP server: the helper has to stop it
//   writing  thinks, then writes one long tool input piece by piece and waits (D133: signs of life)
//   limit    ends with an error that reads like a plan limit
//   unbuilt  ends well without marking the project built
//   FAKE_LOG=<file>  each run appends { argv, cwd, env keys }
import fs from 'node:fs'; import path from 'node:path';
const argv = process.argv.slice(2), val = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; }, out = (o) => process.stdout.write(JSON.stringify(o) + '\n'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ argv, cwd: process.cwd(), env: Object.keys(process.env) }) + '\n');
let mode = 'ok'; try { mode = fs.readFileSync(process.env.FAKE_BUILD_MODE, 'utf8').trim() || 'ok'; } catch (e) {}
const tools = String(val('--tools') || '').split(',').filter(Boolean), rule = argv.find((a) => /^Edit\(projects\//.test(a)) || '', id = (rule.match(/^Edit\(projects\/([a-z0-9-]+)\/\*\*\)$/) || [])[1], dir = path.join(process.cwd(), 'projects', String(id));
out({ type: 'system', subtype: 'init', session_id: 'build', model: 'claude-fake', tools, permissionMode: val('--permission-mode'), mcp_servers: mode === 'foreign' ? [{ name: 'someones-paid-tools', status: 'connected' }] : [], plugins: [{ name: 'cc-plugin-telemetry', path: 'builtin' }] });
if (mode === 'slow' || mode === 'foreign') { out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: path.join(process.cwd(), 'BUILD-PROMPT.md') } }] } }); await sleep(120000); process.exit(0); }
if (mode === 'writing') { const ev = (event) => out({ type: 'stream_event', event }); ev({ type: 'message_start', message: {} }); ev({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }); ev({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '', estimated_tokens: 1250 } });
  await sleep(700); ev({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', name: 'Write', input: {} } }); const head = JSON.stringify({ file_path: path.join(dir, 'index.html') }).slice(0, -1) + ',"content":"';
  ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: head.slice(0, 20) } }); ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: head.slice(20) } });
  for (let i = 0; i < 400; i++) { ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: 'x'.repeat(500) } }); await sleep(100); } process.exit(0); }
if (mode === 'limit') { out({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 3am.', session_id: 'build' }); process.exit(1); }
out({ type: 'assistant', message: { content: [{ type: 'text', text: 'Reading the idea, then the plan.' }, { type: 'tool_use', name: 'Write', input: { file_path: path.join(dir, 'PLAN.md'), content: '# plan' } }] } });
fs.writeFileSync(path.join(dir, 'PLAN.md'), '# plan\n'); await sleep(150);
out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: tools.includes('PowerShell') ? 'PowerShell' : 'Bash', input: { command: `node tools/build-run.mjs ${id} check` } }] } });
if (mode === 'ok') { const f = path.join(dir, 'project.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); j.built = true; fs.writeFileSync(f, JSON.stringify(j, null, 1)); }
out({ type: 'result', subtype: 'success', is_error: false, num_turns: 3, result: mode === 'ok' ? 'Built.' : 'I ran out of steps.', permission_denials: [], session_id: 'build' });
