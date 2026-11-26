// D130 (ADR 0019): "Build with Claude". The helper starts the scene build itself, as one shut-in run: read, edits only inside
// projects/<id>/, one command (tools/build-run.mjs for this id). One build at a time, a Stop, a time limit.
// The rules themselves were proven with a real Claude Code run (docs/adr/0019, "Proof"); here a stand-in plays Claude.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startBridge, ROOT } from './helpers.mjs';
import { sceneBuildArgs, sceneBuildProblems, sceneBuildAllow, helperFiles, BUILD_SHELL, luciaEnv } from '../lucia/lucia.mjs';
import { plan } from '../tools/build-run.mjs';
import { mayAsk } from '../tools/page-guard.mjs';

const P = path.join(ROOT, 'projects'), FAKE = path.join(ROOT, 'test', 'fixtures', 'build-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(120); } };

test('D130 the command line: exactly three rights, refusal of everything else, and no way to widen it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d130-')), o = helperFiles(tmp), a = sceneBuildArgs('my-scene', 'hello', { ...o, model: '' }), at = (f) => a[a.indexOf(f) + 1];
  assert.deepEqual(sceneBuildProblems(a, 'my-scene'), [], 'the run the helper builds is shut in');
  assert.deepEqual(sceneBuildAllow('my-scene', 'PowerShell'), ['Read', 'Edit(projects/my-scene/**)', 'PowerShell(node tools/build-run.mjs my-scene *)']);
  assert.equal(at('--permission-mode'), 'dontAsk'); assert.equal(at('--setting-sources'), ''); assert.ok(a.includes('--strict-mcp-config')); assert.equal(a.includes('--model'), false, 'no model named: the account default');
  assert.equal(at('--tools'), 'Read,Edit,Write,' + BUILD_SHELL); assert.ok(!a.includes('Edit') && !a.includes('Write'), 'no bare Edit or Write among the rights: they would allow every path');
  assert.deepEqual(sceneBuildArgs('my-scene', 'x', { ...o, model: 'opus' }).slice(2, 4), ['--model', 'opus']);
  const swap = (from, to) => a.map((x) => (x === from ? to : x)), bad = (args, why) => assert.notDeepEqual(sceneBuildProblems(args, 'my-scene'), [], why);
  bad(swap('Edit(projects/my-scene/**)', 'Edit'), 'a bare Edit'); bad(swap('Edit(projects/my-scene/**)', 'Edit(projects/**)'), 'all projects');
  bad(swap(`${BUILD_SHELL}(node tools/build-run.mjs my-scene *)`, BUILD_SHELL), 'a bare shell'); bad(swap(`${BUILD_SHELL}(node tools/build-run.mjs my-scene *)`, `${BUILD_SHELL}(node *)`), 'any node command');
  bad(swap('dontAsk', 'bypassPermissions'), 'permissions skipped'); bad(swap('dontAsk', 'acceptEdits'), 'edits accepted everywhere'); bad([...a, '--add-dir', os.homedir()], 'another folder'); bad([...a, '--dangerously-skip-permissions'], 'skip');
  bad(a.map((x) => (x === at('--tools') ? x + ',WebFetch' : x)), 'a network tool'); bad([...a, '--allowedTools', 'Write'], 'a second list'); bad(sceneBuildArgs('my-scene', 'x', { ...o, model: 'gpt' }), 'an unknown model');
  assert.notDeepEqual(sceneBuildProblems(a, 'other-scene'), [], 'the rights of one project do not pass for another'); assert.notDeepEqual(sceneBuildProblems(sceneBuildArgs('../x', 'x', o), '../x'), [], 'an id that is a path');
  // review 22.11.2026: no rights through the settings file, no resumed session, a start that can be checked
  const more = path.join(tmp, 'more.json'); fs.writeFileSync(more, JSON.stringify({ disableAllHooks: true, disableClaudeAiConnectors: true, permissions: { allow: ['Edit', 'Bash'] } })); bad(swap(o.settingsFile, more), 'rights in the settings file');
  bad([...a, '--resume', 'abc'], 'a resumed session'); bad([...a, '--continue'], 'a continued session'); bad(swap('stream-json', 'json'), 'no stream to check the start');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('D130 review: the environment of a run holds no secret, and a page a build wrote reaches its preview server only', () => {
  const e = luciaEnv({ PATH: 'x', SystemRoot: 'C:\\Windows', HOME: 'h', META_PAGE_TOKEN_VIO: 't', TEIN_API_KEY: 'k', MY_SECRET_THING: 's', DB_PASSWORD: 'p', GOOGLE_APPLICATION_CREDENTIALS: 'c', DATABASE_URL: 'postgres://user:pw@host/db', HTTPS_PROXY: 'http://me:pw@proxy:8080', HTTP_PROXY: 'http://proxy:8080', NODE_OPTIONS: '--use-system-ca', CLAUDE_CODE_GIT_BASH_PATH: 'b', AWS_ACCESS_KEY_ID: 'a', SSH_PRIVATE_KEY: 'k' });
  assert.deepEqual(Object.keys(e).sort(), ['ENABLE_CLAUDEAI_MCP_SERVERS', 'HOME', 'HTTP_PROXY', 'NODE_OPTIONS', 'PATH', 'SystemRoot'], 'names with a secret word anywhere and addresses with a password are gone; what a process needs stays');
  assert.equal(mayAsk('http://127.0.0.1:4711/projects/x/index.html', 4711), true); assert.equal(mayAsk('data:image/png;base64,AA', 4711), true);
  for (const u of ['http://127.0.0.1:5812/api/sending', 'http://127.0.0.1:47110/x', 'http://localhost:4711/x', 'https://example.com/collect?d=1', 'https://fonts.googleapis.com/css', 'file:///C:/Users/x/secret.txt', 'ws://127.0.0.1:4711/'])
    assert.equal(mayAsk(u, 4711), false, u + ' is refused');
  for (const f of ['render.mjs', 'check.mjs']) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), /page-guard\.mjs'\)\)\.shutIn\(page, server\.address\(\)\.port\)/, f + ' shuts the page in before it loads');
  assert.match(fs.readFileSync(path.join(ROOT, 'tools', 'build-run.mjs'), 'utf8'), /BUILD_RUN: '1'/);
});

test('D130 tools/build-run.mjs: check and stills for one project, never a video, never another folder', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d130r-')); fs.mkdirSync(path.join(root, 'projects', 'my-scene'), { recursive: true }); fs.writeFileSync(path.join(root, 'projects', 'my-scene', 'index.html'), '');
  assert.deepEqual(plan(['my-scene', 'check'], root), { args: ['check.mjs', 'projects/my-scene/index.html'], env: {} });
  assert.deepEqual(plan(['my-scene', 'stills', '0', '3.2', '7.5'], root), { args: ['render.mjs', 'stills', 'projects/my-scene/stills', '0', '3.2', '7.5'], env: { PAGE: 'projects/my-scene/index.html' } });
  assert.deepEqual(plan(['my-scene', 'stills-neutral', '15'], root).env, { PAGE: 'projects/my-scene/index.html', NEUTRAL: '1' }); assert.equal(plan(['my-scene', 'stills-neutral', '15'], root).args[2], 'projects/my-scene/stills-neutral');
  assert.deepEqual(plan(['my-scene', 'stills-sketch', '1'], root).env.STYLE, 'sketch'); assert.deepEqual(plan(['my-scene', 'stills-depth', '1'], root).env.SKETCH, '1');
  for (const bad of [['my-scene', 'video', 'out.mp4'], ['my-scene', 'stills'], ['my-scene', 'stills', '../../x'], ['my-scene', 'stills', '1', '--out', 'x'], ['my-scene', 'stills', '1;calc'], ['my-scene', 'check', 'extra'], ['../my-scene', 'check'], ['other-scene', 'check'], ['my-scene', 'constructor', '1'], ['my-scene', 'stills', ...Array(17).fill('1')], []])
    assert.ok(plan(bad, root).error, JSON.stringify(bad) + ' is refused');
  for (const bad of [['my-scene', 'stills', '61'], ['my-scene', 'stills', '1.234'], ['my-scene', 'stills', '100']]) assert.ok(plan(bad, root).error, JSON.stringify(bad) + ' is refused (review: inside the scene, two decimals)');
  // review: a stills folder or a project folder that is a link to another place is refused
  const away = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d130away-')); let linked = true; try { fs.symlinkSync(away, path.join(root, 'projects', 'my-scene', 'stills-neutral'), 'junction'); fs.mkdirSync(path.join(root, 'projects', 'real-one')); fs.writeFileSync(path.join(root, 'projects', 'real-one', 'index.html'), ''); fs.symlinkSync(path.join(root, 'projects', 'real-one'), path.join(root, 'projects', 'link-one'), 'junction'); } catch (e) { linked = false; }
  if (linked) { assert.match(plan(['my-scene', 'stills-neutral', '1'], root).error, /is a link to another place/); assert.match(plan(['link-one', 'check'], root).error, /is a link to another place/); assert.ok(plan(['my-scene', 'stills', '1'], root).args, 'the real folder still works'); assert.ok(plan(['real-one', 'check'], root).args); }
  fs.rmSync(away, { recursive: true, force: true });
  fs.rmSync(root, { recursive: true, force: true });
});

test('D130 the helper: start, progress, stop, one at a time, a foreign server, a plan limit, the time limit, and a finished build', { timeout: 120000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d130h-')), modeF = path.join(tmp, 'mode'), log = path.join(tmp, 'log'), made = [], mode = (m) => fs.writeFileSync(modeF, m);
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_BUILD_MODE: modeF, FAKE_LOG: log, TEIN_NETWORK: '0', TEIN_API_KEY: 'sk_test_never_reaches_the_build', BUILD_MAX_MS: '7000' });
  t.after(async () => { await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); fs.rmSync(tmp, { recursive: true, force: true }); });
  const mk = async (n) => { const r = await b.api('/api/projects', 'POST', { idea: 'A red kite over a harbour, test ' + process.pid, name: 'D130 ' + n + ' ' + process.pid }); assert.equal(r.status, 200); made.push(r.json.id); return r.json.id; };
  const st = async (id) => (await b.api(`/api/projects/${id}/build`)).json.agent, go = (id, body = {}) => b.api(`/api/projects/${id}/build/start`, 'POST', body), ended = (id) => until(async () => { const a = await st(id); return !a.running && a.ended ? a : null; });
  const A = await mk('a'), B = await mk('b');

  await t.test('before a start: Claude Code is found, nothing runs', async () => { const a = await st(A); assert.deepEqual([a.can, a.running, a.busy, a.ended, a.maxMinutes > 0 || a.maxMinutes === 0], [true, false, null, 0, true]); });

  await t.test('a project without an idea of its own, an unknown model and an unknown project are refused', async () => {
    assert.equal((await go('street-pov')).status, 400); assert.match((await go('street-pov')).json.error, /nothing to build/);
    assert.equal((await go(A, { model: 'gpt-9' })).status, 400); assert.equal((await go('no-such-scene-here')).status, 400); assert.equal((await st(A)).running, false); });

  await t.test('a run that is going: it shows what it does, blocks a second start, and stops on Stop', async () => { mode('slow');
    const r = await go(A); assert.equal(r.status, 200); assert.equal(r.json.agent.running, true);
    await until(async () => /Reading .*BUILD-PROMPT\.md/.test((await st(A)).last)); assert.equal((await st(B)).busy, A, 'the other scene sees that a build runs');
    const again = await go(A), other = await go(B); assert.equal(again.status, 400); assert.match(again.json.error, /building this scene already/); assert.equal(other.status, 400); assert.match(other.json.error, /One build runs at a time/);
    assert.equal((await b.api(`/api/projects/${B}/build/stop`, 'POST', {})).status, 400, 'Stop for a scene that is not building');
    for (const act of ['trash', 'duplicate']) { const x = await b.api(`/api/projects/${A}/${act}`, 'POST', {}); assert.equal(x.status, 400, act + ' during its build'); assert.match(x.json.error, /Claude is building this scene/); } assert.ok(fs.existsSync(path.join(P, A, 'project.json')), 'the folder stays under the build');
    assert.equal((await b.api(`/api/projects/${A}/build/stop`, 'POST', {})).status, 200); const a = await ended(A); assert.equal(a.ok, false); assert.match(a.error, /You stopped it/);
    const lines = fs.readFileSync(path.join(P, A, 'build-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); assert.deepEqual(lines.map((l) => l.kind).slice(0, 3), ['start', 'init', 'tool']); assert.equal(lines.at(-1).kind, 'ended'); });

  await t.test('what the run was given: the three rights for this scene, refusal of the rest, no key in its environment', () => {
    const run = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).at(-1), a = run.argv, i = a.indexOf('--allowedTools');
    assert.deepEqual(a.slice(i + 1, i + 4), sceneBuildAllow(A)); assert.equal(a[a.indexOf('--permission-mode') + 1], 'dontAsk'); assert.deepEqual(sceneBuildProblems(a, A), []);
    assert.match(a[1], new RegExp(`node tools/build-run\\.mjs ${A} check`)); assert.match(a[1], /change files only inside projects\//); assert.match(a[1], /^Build my 15-second blockout: read BUILD-PROMPT\.md and follow it/, 'the message names the file that exists (a live run on 22.11.2026 caught a wrong name)');
    assert.deepEqual(run.env.filter((k) => /TEIN|API_KEY|TOKEN|^CLAUDE/i.test(k)), [], 'no key and no CLAUDE variable reaches it'); assert.equal(path.resolve(run.cwd), path.resolve(ROOT)); });

  await t.test('a run whose start shows a foreign MCP server is stopped', async () => { mode('foreign'); assert.equal((await go(A)).status, 200); const a = await ended(A); assert.equal(a.ok, false); assert.match(a.error, /not shut in: MCP server someones-paid-tools/); });

  await t.test('a plan limit is said in plain words', async () => { mode('limit'); assert.equal((await go(A)).status, 200); const a = await ended(A); assert.equal(a.ok, false); assert.match(a.error, /Claude plan has reached its limit/); });

  await t.test('a run past the time limit is ended, and the next start is free again', async () => { mode('slow'); assert.equal((await go(A)).status, 200); const a = await ended(A); assert.match(a.error, /stopped after \d+ minutes/); assert.equal((await st(B)).busy, null); });

  await t.test('a run that ends without "built" says so', async () => { mode('unbuilt'); assert.equal((await go(B)).status, 200); const a = await ended(B); assert.equal(a.ok, false); assert.match(a.error, /without marking the scene as built/); assert.ok(fs.existsSync(path.join(P, B, 'PLAN.md')), 'what it made is kept'); });

  await t.test('a finished build: the scene is built, the state says so, and a second build is refused', async () => { mode('ok'); assert.equal((await go(A)).status, 200); const a = await ended(A); assert.deepEqual([a.ok, a.error], [true, '']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(P, A, 'project.json'), 'utf8')).built, true); assert.match(a.last, /Running node tools\/build-run\.mjs/);
    const r = await go(A); assert.equal(r.status, 400); assert.match(r.json.error, /built already/); });
});

test('D130 the page: "Build with Claude" above the hand-over steps, a model choice, Stop, and the words of ADR 0019', () => {
  const s = fs.readFileSync(path.join(ROOT, 'start.js'), 'utf8');
  assert.ok(s.indexOf('id="stAgent"') < s.indexOf('id="stHand"'), 'the block stands above the steps'); for (const id of ['stAgentGo', 'stAgentModel', 'stAgentStop', 'stAgentText']) assert.match(s, new RegExp('id="' + id + '"'));
  assert.match(s, /It runs shut in: it can change only this project's folder and reaches no paid service\. It uses your Claude plan/);
  assert.match(s, /if \(!pend \|\| !a \|\| !a\.can \|\| built\) \{ box\.style\.display = 'none'/, 'without Claude Code the block is hidden and the copy flow stays');
  assert.match(fs.readFileSync(path.join(ROOT, 'bridge.mjs'), 'utf8'), /p\[4\] === 'start' \|\| p\[4\] === 'stop'\)\) \{ if \(!\(!origin && req\.headers\['x-3dbe-agent'\] === '1'\) && needPage\(\)\) return;/, 'start and stop are for the page, or a local agent without an Origin (D142)');
});

// fork (D133, Christian's test of 23.11.2026): one answer of the model took nine minutes, the page showed the last finished step and
// looked hung. The helper now says what is being written meanwhile, and when the last sign of life came.
test('D133 a long answer shows signs of life: thinking, then the file being written with a growing count', { timeout: 60000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d133-')), modeF = path.join(tmp, 'mode'); fs.writeFileSync(modeF, 'writing'); let id = null;
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_BUILD_MODE: modeF, TEIN_NETWORK: '0' });
  t.after(async () => { await b.api(`/api/projects/${id}/build/stop`, 'POST', {}).catch(() => {}); await b.stop(); if (id) fs.rmSync(path.join(P, id), { recursive: true, force: true }); fs.rmSync(tmp, { recursive: true, force: true }); });
  const mk = await b.api('/api/projects', 'POST', { idea: 'A paper boat in a gutter, test ' + process.pid, name: 'D133 ' + process.pid }); assert.equal(mk.status, 200); id = mk.json.id;
  const st = async () => (await b.api(`/api/projects/${id}/build`)).json.agent;
  assert.equal((await st()).doing, '', 'nothing before a start'); assert.equal((await b.api(`/api/projects/${id}/build/start`, 'POST', {})).status, 200);
  const think = await until(async () => { const a = await st(); return /^Thinking/.test(a.doing) ? a : null; }); assert.match(think.doing, /^Thinking · about 1,250 tokens$/);
  const w1 = await until(async () => { const a = await st(); return /^Writing /.test(a.doing) ? a : null; }); assert.match(w1.doing, new RegExp('^Writing ' + id + '/index[.]html · [0-9,]+ characters so far$'));
  const n = (a) => +a.doing.replace(/^.*· ([\d,]+) characters.*$/, '$1').replace(/,/g, ''), w2 = await until(async () => { const a = await st(); return /^Writing /.test(a.doing) && n(a) > n(w1) ? a : null; });
  assert.ok(w2.beat > w1.beat, 'the sign of life moves on'); assert.equal(w2.lastAt, w1.lastAt, 'no finished step in between'); assert.equal(w2.last, w1.last);
  const log = fs.readFileSync(path.join(P, id, 'build-log.jsonl'), 'utf8'); assert.ok(!/xxxxx|characters so far/.test(log), 'the pieces are not logged');
  const a = fs.readFileSync(path.join(ROOT, 'start.js'), 'utf8'); assert.match(a, /a\.doing \|\| a\.last/); assert.match(a, /no sign for /);
  assert.ok(sceneBuildArgs(id, 'm', { settingsFile: 's', mcpFile: 'm' }).includes('--include-partial-messages'));
});
