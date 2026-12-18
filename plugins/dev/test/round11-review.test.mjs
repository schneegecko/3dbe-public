// Round 11, second-model review (Codex, 21.11.2026, 14 findings; fund book docs/reviews/v0.1.5-fork.9-codex.md). One test per
// finding, written red first. Runs the ComfyUI modules in this process with S3DBE_TEST=1 (the stand-in fake-comfy.mjs is
// started as if it were python.exe), a temporary config folder per test, stand-in servers on free loopback ports.
// Never 5811/5812/8190, never a real ComfyUI, never a paid provider. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { startBridge, makeDraft, refJpeg, ROOT } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), WF = 'MiniMax H3 ULTRA V3';
Object.assign(process.env, { S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, COMFY_START_MS: '4000', COMFY_POLL_MS: '150' });
const comfy = await import('../providers/comfyui.mjs'), run = await import('../providers/comfyrun.mjs');
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-r11r-' + n + '-'));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
const portFree = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); ok(false); }); s.on('error', () => ok(true)); });
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
function fakeRoot() { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI)); return r; }
/** a config folder with a saved setting (written directly: the address is checked by the code under test, not by saveConfig) */
function cfgWith(address, root) { const d = tmp('cfg'); process.env.STREET_POV_CONFIG_DIR = d; fs.writeFileSync(path.join(d, 'local-platforms.json'), JSON.stringify({ comfyui: { address, workflow: WF, roots: { [os.hostname().toLowerCase()]: root } } })); return d; }
function counter() { const calls = []; const s = http.createServer((q, r) => { calls.push(q.method + ' ' + q.url); r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"system":{}}'); }); s.on('upgrade', (q, sock) => { calls.push('UPGRADE ' + q.url); sock.destroy(); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port, port: s.address().port, calls, close: () => new Promise((d) => { s.closeAllConnections(); s.close(d); }) }))); }
const fakeProc = (port, env = {}) => spawn(process.execPath, [FAKE, '--port', String(port)], { env: { ...process.env, ...env }, stdio: 'ignore', shell: false });
async function listening(port) { for (let i = 0; i < 60 && (await portFree(port)); i++) await sleep(100); }

// ---------------------------------------------------------------- F1 (high) and F12 (low): only a loopback literal; every resolved address loopback; autostart only at http://127.0.0.1:<port>
test('F1: a name that merely starts with "127." or resolves to anything but loopback is refused before any request', async (t) => {
  const root = fakeRoot(), c = await counter(); t.after(async () => { await c.close(); fs.rmSync(root, { recursive: true, force: true }); });
  const name = `http://127.evil.example:${c.port}`;
  cfgWith(name, root); await assert.rejects(comfy.ensureRunning([], {}, async () => [{ address: '127.0.0.1', family: 4 }]), /on this computer/);
  cfgWith(name, root); await assert.rejects(comfy.ensureRunning([], {}, async () => [{ address: '192.0.2.7', family: 4 }]), /on this computer/);
  cfgWith(`http://localhost:${c.port}`, root); await assert.rejects(comfy.ensureRunning([], {}, async () => [{ address: '127.0.0.1', family: 4 }, { address: '10.0.0.5', family: 4 }]), /not on this computer|on this computer/);
  assert.equal(c.calls.length, 0, 'the stand-in saw no request');
  cfgWith(`http://localhost:${c.port}`, root); const r = await comfy.localTarget([], async () => [{ address: '127.0.0.1', family: 4 }]); assert.equal(r.port, c.port); assert.equal(r.autostart, false);
});
test('F12: autostart only at http://127.0.0.1:<port>; :80 keeps its port; localhost, [::1] or https are not started', async (t) => {
  const root = fakeRoot(), log = path.join(tmp('log'), 'f.jsonl'), port = await freePort(); process.env.FAKE_COMFY_LOG = log; t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  cfgWith('http://127.0.0.1:80', root); const r80 = await comfy.localTarget([], async () => [{ address: '127.0.0.1', family: 4 }]); assert.deepEqual([r80.port, r80.autostart], [80, true]);
  for (const a of [`http://localhost:${port}`, `http://[::1]:${port}`, `https://127.0.0.1:${port}`]) { const d = cfgWith(a, root);
    await assert.rejects(comfy.ensureRunning([], {}, async (h) => [h.includes(':') || h === '::1' ? { address: '::1', family: 6 } : { address: '127.0.0.1', family: 4 }]), /starts ComfyUI only at http:\/\/127\.0\.0\.1/, a);
    assert.ok(!fs.existsSync(path.join(d, 'comfyui-process.json')), 'nothing spawned for ' + a); }
  assert.equal(readLog(log).filter((x) => x.start).length, 0);
});

// ---------------------------------------------------------------- F2: absolute script, no links in the start folder, checked right before the start
test('F2: the script goes by its absolute path; a junction as start folder or as its ComfyUI folder is refused', async (t) => {
  const args = comfy.startArgs(8190, 'H:\\sd\\Comfy_UI_V52\\ComfyUI\\main.py'); assert.equal(args[1], 'H:\\sd\\Comfy_UI_V52\\ComfyUI\\main.py'); assert.ok(!args.includes('main.py'));
  const real = fakeRoot(), outer = tmp('j'), link = path.join(outer, 'linked'); t.after(() => { fs.rmSync(outer, { recursive: true, force: true }); fs.rmSync(real, { recursive: true, force: true }); });
  fs.symlinkSync(real, link, 'junction'); assert.match(comfy.normRoot(link).error || '', /link|junction/i, 'a junction as the start folder');
  const host = path.join(outer, 'host'); fs.mkdirSync(host); fs.symlinkSync(path.join(real, 'ComfyUI'), path.join(host, 'ComfyUI'), 'junction'); assert.match(comfy.normRoot(host).error || '', /link|junction/i, 'a junction as the ComfyUI folder');
  assert.ok(!comfy.normRoot(real).error, 'the real folder still passes');
});

// ---------------------------------------------------------------- F3, F4, F5: ownership of the process
test('F3: Stop refuses a record for another host or port, or a process that does not listen on the port', async (t) => {
  const root = fakeRoot(), pa = await freePort(), pb = await freePort(), p = fakeProc(pa), idle = spawn(process.execPath, ['-e', 'setInterval(()=>{},1e6)'], { stdio: 'ignore', shell: false });
  t.after(() => { try { p.kill(); } catch (e) {} try { idle.kill(); } catch (e) {} fs.rmSync(root, { recursive: true, force: true }); }); await listening(pa);
  const recOf = async (pid, port, host = os.hostname().toLowerCase()) => { const i = await comfy.procInfo(pid); return { pid, started: i.started, exe: i.exe, port, root, host }; };
  let d = cfgWith(`http://127.0.0.1:${pb}`, root); fs.writeFileSync(path.join(d, 'comfyui-process.json'), JSON.stringify(await recOf(p.pid, pa)));
  let r = await comfy.stopOwn([]); assert.ok(r.error && r.status === 409, JSON.stringify(r)); assert.ok(alive(p.pid), 'another port: untouched');
  d = cfgWith(`http://127.0.0.1:${pa}`, root); fs.writeFileSync(path.join(d, 'comfyui-process.json'), JSON.stringify(await recOf(p.pid, pa, 'other-host')));
  r = await comfy.stopOwn([]); assert.ok(r.error, JSON.stringify(r)); assert.ok(alive(p.pid), 'another host: untouched');
  d = cfgWith(`http://127.0.0.1:${pa}`, root); fs.writeFileSync(path.join(d, 'comfyui-process.json'), JSON.stringify(await recOf(idle.pid, pa)));
  r = await comfy.stopOwn([]); assert.ok(r.error, JSON.stringify(r)); assert.match(r.error, /not listen|not started by 3DBE/); assert.ok(alive(idle.pid), 'not the listener: untouched');
});
test('F4: a start that cannot write its record or never answers leaves no orphan; the record goes only once the process is gone', async (t) => {
  const root = fakeRoot(), log = path.join(tmp('log'), 'f.jsonl'); process.env.FAKE_COMFY_LOG = log; t.after(() => { delete process.env.FAKE_COMFY_MODE; fs.rmSync(root, { recursive: true, force: true }); });
  let port = await freePort(), d = cfgWith(`http://127.0.0.1:${port}`, root); fs.mkdirSync(path.join(d, 'comfyui-process.json'));   // the record cannot be written
  await assert.rejects(comfy.ensureRunning([]), /record|could not/i); await sleep(300);
  let pids = readLog(log).filter((x) => x.start).map((x) => x.pid); assert.equal(pids.length, 1); assert.ok(!alive(pids[0]), 'no orphan after a failed record');
  process.env.FAKE_COMFY_MODE = 'mute'; port = await freePort(); d = cfgWith(`http://127.0.0.1:${port}`, root);
  await assert.rejects(comfy.ensureRunning([]), /did not start within/); pids = readLog(log).filter((x) => x.start).map((x) => x.pid);
  assert.equal(pids.length, 2); assert.ok(!alive(pids[1]), 'stopped after the timeout'); assert.ok(!fs.existsSync(path.join(d, 'comfyui-process.json')));
});
test('F5: while a ComfyUI 3DBE started runs on one port, a start on another port is refused ("Stop ComfyUI first")', async (t) => {
  const root = fakeRoot(), pa = await freePort(), pb = await freePort(), p = fakeProc(pa); t.after(() => { try { p.kill(); } catch (e) {} fs.rmSync(root, { recursive: true, force: true }); }); await listening(pa);
  const i = await comfy.procInfo(p.pid), d = cfgWith(`http://127.0.0.1:${pb}`, root);
  fs.writeFileSync(path.join(d, 'comfyui-process.json'), JSON.stringify({ pid: p.pid, started: i.started, exe: i.exe, port: pa, root, host: os.hostname().toLowerCase() }));
  await assert.rejects(comfy.ensureRunning([]), /Stop ComfyUI first/); assert.ok(await portFree(pb), 'nothing started on the second port');
});

// ---------------------------------------------------------------- F7, F8: the workflow file and the scope of the prompt
test('F7: the workflow file must be a plain file in the workflow folder (no junction around it) and at most 8 MB', async (t) => {
  const root = fakeRoot(), cfg = { workflow: WF, root }; t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.ok(comfy.workflowFile(cfg)); const wfd = path.join(root, 'ComfyUI', 'user', 'default', 'workflows'), f = path.join(wfd, 'MINIMAX_H3_ULTRA_WORKFLOW-V3.json');
  fs.writeFileSync(f, Buffer.alloc(9 * 1024 * 1024, 32)); assert.throws(() => comfy.workflowFile(cfg), /larger than 8 MB/);
  const elsewhere = tmp('wf'); fs.copyFileSync(MINI, path.join(elsewhere, 'MINIMAX_H3_ULTRA_WORKFLOW-V3.json')); fs.rmSync(wfd, { recursive: true, force: true }); fs.symlinkSync(elsewhere, wfd, 'junction');
  assert.throws(() => comfy.workflowFile(cfg), /link|junction|outside/i); fs.rmSync(elsewhere, { recursive: true, force: true });
});
test('F8: a node outside the chosen groups in the API prompt is refused, also from the cache', async (t) => {
  const wf = JSON.parse(fs.readFileSync(MINI, 'utf8')), ok = { 10: { class_type: 'UNETLoader', inputs: {} }, 4064: { class_type: 'VHS_VideoCombine', inputs: {} }, '4082:4075': { class_type: 'MiniMaxH3ReferenceToVideo', inputs: {} } };
  assert.doesNotThrow(() => run.checkScope(ok, wf, 'ref'));
  assert.throws(() => run.checkScope({ ...ok, 1983: { class_type: 'MiniMaxH3ImageToVideo', inputs: {} } }, wf, 'ref'), /outside the chosen branch.*1983/);
  assert.throws(() => run.checkScope({ ...ok, 3967: { class_type: 'VHS_VideoCombine', inputs: {} } }, wf, 'ref'), /3967/);
  assert.throws(() => run.checkScope({ ...ok, 4045: { class_type: 'PathchSageAttentionKJ', inputs: {} } }, wf, 'ref'), /4045/, 'a bypassed group is not on');
  const root = fakeRoot(), d = cfgWith('http://127.0.0.1:1', root); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const f = comfy.workflowFile({ workflow: WF, root }), cf = run.cacheFileOf(fs.readFileSync(f), wf, 'ref'); fs.mkdirSync(path.dirname(cf), { recursive: true });
  fs.writeFileSync(cf, JSON.stringify({ output: { ...ok, 5000: { class_type: 'SaveImage', inputs: {} } } })); assert.ok(cf.startsWith(d));
  await assert.rejects(run.apiPrompt({ cfg: { address: 'http://127.0.0.1:1' } }, 'ref', f), /outside the chosen branch/);
});

// ---------------------------------------------------------------- F9: the download
test('F9: the clip is fetched into an exclusive temp file with a byte limit; a broken stream leaves nothing behind', async (t) => {
  const mode = { v: 'ok' }, s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'video/mp4' }); if (mode.v === 'ok') return r.end(Buffer.alloc(5000, 1)); r.write(Buffer.alloc(3000, 1)); setTimeout(() => r.socket.destroy(), 50); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); const base = 'http://127.0.0.1:' + s.address().port, pin = { address: '127.0.0.1', family: 4 }, dir = tmp('dl');
  t.after(() => { s.closeAllConnections(); s.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const out = path.join(dir, 'result.mp4'); let r = await comfy.download(base, pin, '/view', out); assert.equal(r.bytes, 5000); assert.equal(fs.statSync(out).size, 5000);
  assert.deepEqual(fs.readdirSync(dir), ['result.mp4'], 'no temp file left');
  await assert.rejects(comfy.download(base, pin, '/view', out, { max: 1000 }), /larger than/); assert.deepEqual(fs.readdirSync(dir), ['result.mp4']); assert.equal(fs.statSync(out).size, 5000, 'the old clip stays on a failed fetch');
  mode.v = 'broken'; await assert.rejects(comfy.download(base, pin, '/view', out)); assert.deepEqual(fs.readdirSync(dir), ['result.mp4']);
  fs.writeFileSync(path.join(dir, 'result.mp4.part'), 'someone else'); mode.v = 'ok'; r = await comfy.download(base, pin, '/view', out); assert.equal(fs.readFileSync(path.join(dir, 'result.mp4.part'), 'utf8'), 'someone else', 'a predictable .part is never truncated');
});

// ---------------------------------------------------------------- F13: no user profile path in an error
test('F13: errors leave the helper without the user profile path', () => {
  const e = comfy.scrubPaths('Google Chrome was not found: CHROME_PATH is set to "' + path.join(os.homedir(), 'AppData', 'x', 'chrome.exe') + '" and C:\\Users\\someone\\y');
  assert.doesNotMatch(e, new RegExp(os.userInfo().username, 'i')); assert.doesNotMatch(e, /someone/); assert.match(e, /~/);
  assert.match(fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'local.mjs'), 'utf8'), /comfy\.scrubPaths\(/, 'the local run passes its errors through the formatter (ADR 0021: plugins/dev/local.mjs)');
});

// ---------------------------------------------------------------- F6, F14, F10, F11 with the helper and a stand-in ComfyUI
const benv = (log, more = {}) => ({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150', ...more });
function blockout(d) { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '1', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]); if (r.status !== 0) throw new Error('ffmpeg'); }
async function draftFor(b) { const { id, state } = await makeDraft(b, { seconds: 5, ref: false }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); blockout(d); return { id, d, prompt: state.prompt }; }
async function gen(b, id, prompt) { const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json; await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui', local: { mode: 'ref', res: '480p' } }); return b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ }); }
async function jobId(b, id) { for (let i = 0; i < 300; i++) { const j = (await b.api(`/api/drafts/${id}`)).json.job; if (j && j.id) return j; await sleep(200); } throw new Error('no job'); }

test('F6, F14: the conversion browser reaches only the checked address: no fetch, POST, image or WebSocket to another loopback port (positive control: that port answers)', { timeout: 180000 }, async (t) => {
  const obs = await counter(), log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), port = await freePort(), b = await startBridge(benv(log, { FAKE_OBSERVER: obs.url }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); await obs.close(); fs.rmSync(root, { recursive: true, force: true }); });
  assert.equal((await fetch(obs.url + '/control')).status, 200); assert.deepEqual(obs.calls, ['GET /control'], 'positive control: the observer is reachable');
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root }); const { id, prompt } = await draftFor(b);
  assert.equal((await gen(b, id, prompt)).status, 200); for (let i = 0; i < 300 && !(await b.api(`/api/drafts/${id}`)).json.result; i++) await sleep(200);
  assert.ok(readLog(log).some((x) => x.path === '/' && x.method === 'GET'), 'the page itself was loaded (same origin allowed)');
  assert.deepEqual(obs.calls, ['GET /control'], 'nothing from the conversion browser: ' + JSON.stringify(obs.calls));
});

test('F10, F11: Cancel acts only on a confirmed run (pending: removed from the queue; unknown: refused); after a helper restart Cancel and a second Generate find the run, no second /prompt', { timeout: 240000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), cfg = tmp('cfgb'), pp = await freePort(), ph = await freePort(), pg = await freePort();
  const pend = fakeProc(pp, { FAKE_COMFY_LOG: log, FAKE_COMFY_MODE: 'pending' }), hang = fakeProc(ph, { FAKE_COMFY_LOG: log, FAKE_COMFY_MODE: 'hang' }), ghost = fakeProc(pg, { FAKE_COMFY_LOG: log, FAKE_COMFY_MODE: 'ghost' });
  const drafts = tmp('drafts');   // D116: one drafts folder for both helpers of this test (the restart below)
  let b = await startBridge(benv(log, { STREET_POV_CONFIG_DIR: cfg, S3DBE_DRAFTS: drafts }));
  t.after(async () => { for (const p of [pend, hang, ghost]) try { p.kill(); } catch (e) {} await b.stop().catch(() => {}); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(cfg, { recursive: true, force: true }); fs.rmSync(drafts, { recursive: true, force: true }); });
  for (const p of [pp, ph, pg]) await listening(p);
  // waiting in the queue: removed with /queue delete, never /interrupt
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${pp}`, workflow: WF, root }); const a = await draftFor(b); await gen(b, a.id, a.prompt); const ja = await jobId(b, a.id);
  let r = await b.api(`/api/drafts/${a.id}/cancel`, 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.json));
  let L = readLog(log); assert.ok(L.some((x) => x.path === '/queue' && x.method === 'POST' && JSON.parse(x.body).delete[0] === ja.id)); assert.ok(!L.some((x) => x.path === '/interrupt'), 'no /interrupt for a waiting run');
  // neither running nor waiting: refused, nothing posted
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${pg}`, workflow: WF, root }); const g = await draftFor(b); await gen(b, g.id, g.prompt); await jobId(b, g.id);
  const n0 = readLog(log).filter((x) => x.method === 'POST' && ['/interrupt', '/queue'].includes(x.path)).length;
  r = await b.api(`/api/drafts/${g.id}/cancel`, 'POST', {}); assert.equal(r.status, 409); assert.match(r.json.error, /not confirmed/); assert.equal(readLog(log).filter((x) => x.method === 'POST' && ['/interrupt', '/queue'].includes(x.path)).length, n0);
  // running, then the helper restarts: Cancel still works from job.json; a second Generate follows the run instead of posting again
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${ph}`, workflow: WF, root }); const h = await draftFor(b); await gen(b, h.id, h.prompt); const jh = await jobId(b, h.id);
  const before = readLog(log).filter((x) => x.path === '/prompt').length, ids = b.made.splice(0); await b.stop(); b = await startBridge(benv(log, { STREET_POV_CONFIG_DIR: cfg, S3DBE_DRAFTS: drafts })); b.made.push(...ids);
  assert.equal((await gen(b, h.id, h.prompt)).status, 200); await sleep(1500); assert.equal(readLog(log).filter((x) => x.path === '/prompt').length, before, 'no second /prompt for the same run');
  r = await b.api(`/api/drafts/${h.id}/cancel`, 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.json)); const ints = readLog(log).filter((x) => x.path === '/interrupt'); assert.equal(JSON.parse(ints[ints.length - 1].body).prompt_id, jh.id);
});

// ---------------------------------------------------------------- round 11b: Stop reports success only once the port is free
test('R11b: Stop ends the starter and the ComfyUI child that holds the port, and answers only when the port is free', { timeout: 120000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), port = await freePort();
  const b = await startBridge(benv(log, { FAKE_COMFY_MODE: 'launcher', COMFY_KILL_LAUNCHER_ONLY: '1' }));   // test hook: the kill reaches only the starter, as if its child lingered
  t.after(async () => { for (const x of readLog(log)) if (x.start) try { process.kill(x.pid); } catch (e) {} await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  await b.api('/api/local-platforms/comfyui/start', 'POST', {}); let st; for (let i = 0; i < 60; i++) { st = (await b.api('/api/local-platforms')).json.comfyui.process.state; if (st === 'ours') break; await sleep(250); }
  assert.equal(st, 'ours'); const starts = readLog(log).filter((x) => x.start); assert.equal(starts.length, 2, 'starter and child');
  for (const x of starts) assert.equal(os.getPriority(x.pid), os.constants.priority.PRIORITY_NORMAL, 'normal: pid ' + x.pid + ' (D105)');
  const r = await b.api('/api/local-platforms/comfyui/stop', 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.stopped, true);
  assert.ok(await portFree(port), 'the port is free when Stop answers'); for (const x of starts) assert.ok(!alive(x.pid), 'pid ' + x.pid + ' ended');
});

// ---------------------------------------------------------------- round 11c: the VRAM reserve is a checked number from Settings
test('R11c: reserve VRAM 0 to 16 GB, 6 by default, refused when it is not a plain number; it reaches the start as one argument', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop); const root = fakeRoot(); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.equal((await b.api('/api/local-platforms')).json.comfyui.reserveVram, 6);
  for (const v of ['6; calc', '6 --x', -1, 17, 'x', '1e1', 6.25, true]) assert.equal((await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:8190', workflow: WF, root, reserveVram: v })).status, 400, String(v));
  assert.ok(!fs.existsSync(path.join(b.cfg, 'local-platforms.json')), 'nothing saved for a bad value');
  const g = (await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:8190', workflow: WF, root, reserveVram: '8' })).json.comfyui; assert.equal(g.reserveVram, 8);
  assert.equal((await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:8190', workflow: WF, root, reserveVram: 0 })).json.comfyui.reserveVram, 0);
  assert.equal(comfy.normReserve(16).value, 16); assert.ok(comfy.normReserve(16.5).error);
});

// ---------------------------------------------------------------- round 11b result: References to Video is experimental, Image to Video is the default
test('R11d: References to Video is marked experimental and is no longer the default; without a choice a local run is Image to Video', () => {
  const dj = fs.readFileSync(path.join(ROOT, 'draft.js'), 'utf8'), br = fs.readFileSync(path.join(ROOT, 'bridge.mjs'), 'utf8'), cr = fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'providers', 'comfyrun.mjs'), 'utf8');
  assert.ok(dj.includes('References to Video (experimental)'), 'the switch says experimental'); assert.doesNotMatch(dj, /D\.loc = \{ mode: 'ref'/, 'the draft page starts with Image to Video');
  assert.match(br, /mode: ap\.local && ap\.local\.mode === 'ref' \? 'ref' : 'i2v'/, 'the helper takes ref only when asked'); assert.match(cr, /o\.local\.mode === 'ref' \? 'ref' : 'i2v'/);
  assert.match(fs.readFileSync(path.join(ROOT, 'docs', 'specs', 'spec-comfyui-generate.md'), 'utf8'), /experimental/);
});

// ================================================================ Nachreview 11b/c (Codex, 21.11.2026 evening): N1 to N7
const sleepUntil = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; };
test('N1: /free goes only to the very ComfyUI 3DBE started: after a swap to a ComfyUI started by the user, no /free', { timeout: 180000 }, async (t) => {
  const root = fakeRoot(), port = await freePort(), log = path.join(tmp('log'), 'f.jsonl'), dir = tmp('n1'); process.env.FAKE_COMFY_LOG = log; process.env.FAKE_COMFY_MODE = 'hang'; cfgWith(`http://127.0.0.1:${port}`, root);
  let user = null; t.after(() => { delete process.env.FAKE_COMFY_MODE; for (const x of readLog(log)) if (x.start) try { process.kill(x.pid); } catch (e) {} try { if (user) user.kill(); } catch (e) {} fs.rmSync(root, { recursive: true, force: true }); });
  blockout(dir); const job = { seconds: 5, prompt: 'x <Video 1>', video: { file: path.join(dir, 'blockout-fixed.mp4') }, images: [] };
  const p = run.generate({ draftId: 'n1-draft', job, local: { mode: 'ref', res: '480p' }, self: [], on: {}, out: path.join(dir, 'result.mp4') }).then(() => 'done', (e) => e.message);
  assert.ok(await sleepUntil(() => readLog(log).some((x) => x.path === '/prompt'), 120000), 'queued'); const ours = readLog(log).find((x) => x.start).pid; delete process.env.FAKE_COMFY_MODE;
  process.kill(ours); assert.ok(await sleepUntil(() => portFree(port)), 'port free after our ComfyUI ended');
  user = fakeProc(port, { FAKE_COMFY_LOG: log }); await listening(port);
  const end = await p; assert.match(end, /no longer knows|cancel|error/i, end);
  assert.equal(readLog(log).filter((x) => x.path === '/free' && x.pid === user.pid).length, 0, 'the ComfyUI you started never gets /free'); assert.ok(alive(user.pid));
});
test('N2: Stop never ends a process that took the PID of our ComfyUI child (identity: PID, start time, program, endpoint)', async (t) => {
  const root = fakeRoot(), pa = await freePort(), P = fakeProc(pa), L = spawn(process.execPath, ['-e', 'setInterval(()=>{},1e6)'], { stdio: 'ignore', shell: false }), orig = comfy.seam.listenerOf;
  t.after(() => { comfy.seam.listenerOf = orig; for (const x of [P, L]) try { x.kill(); } catch (e) {} fs.rmSync(root, { recursive: true, force: true }); }); await listening(pa);
  const d = cfgWith(`http://127.0.0.1:${pa}`, root), iL = await comfy.procInfo(L.pid), iP = await comfy.procInfo(P.pid);
  fs.writeFileSync(path.join(d, 'comfyui-process.json'), JSON.stringify({ pid: L.pid, started: iL.started, exe: iL.exe, port: pa, root, host: os.hostname().toLowerCase(), listener: { pid: P.pid, started: '2001-01-01T00:00:00.0000000Z', exe: iP.exe, endpoint: '127.0.0.1:' + pa } }));
  comfy.seam.listenerOf = async () => ({ pid: P.pid, ppid: L.pid, address: '127.0.0.1' });   // as if P were still our child: the PID matches, the start time does not
  const r = await comfy.stopOwn([]); assert.ok(alive(P.pid), 'the replacement process survives: ' + JSON.stringify(r)); assert.ok(!r.stopped, JSON.stringify(r));
});
test('N3 (D105): 3DBE changes no priority: the listener behind the endpoint keeps its own, also when its PID changes between two looks', { timeout: 60000 }, async (t) => {
  const root = fakeRoot(), port = await freePort(), X = spawn(process.execPath, ['-e', 'setInterval(()=>{},1e6)'], { stdio: 'ignore', shell: false }), oL = comfy.seam.listenerOf, oP = comfy.seam.procInfo, d = cfgWith(`http://127.0.0.1:${port}`, root);
  t.after(async () => { comfy.seam.listenerOf = oL; comfy.seam.procInfo = oP; try { X.kill(); } catch (e) {} let r = null; try { r = JSON.parse(fs.readFileSync(path.join(d, 'comfyui-process.json'), 'utf8')); } catch (e) {} if (r) { try { process.kill(r.pid); } catch (e) {} await sleepUntil(() => !alive(r.pid), 5000); } try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch (e) {} });   // best effort: Windows may hold the ended stand-in's working folder (in root) a moment longer; the temp folder is left to the system then
  let n = 0; comfy.seam.listenerOf = async () => { const r = JSON.parse(fs.readFileSync(path.join(d, 'comfyui-process.json'), 'utf8')); return { pid: X.pid, ppid: r.pid, address: '127.0.0.1' }; };
  comfy.seam.procInfo = async (pid) => { const i = await oP(pid); if (pid === X.pid && ++n > 1) return { ...i, started: '2099-01-01T00:00:00.0000000Z' }; return i; };   // another process behind the same PID on the second look
  const before = os.getPriority(X.pid); await comfy.ensureRunning([]); assert.equal(os.getPriority(X.pid), before, 'its priority is untouched');
});
test('N5: waiting for the port ends within its budget; only "connection refused" counts as free, a hanging or failing probe never does', async () => {
  let t0 = Date.now(); assert.equal(await comfy.waitPortFree(1, 1500, () => new Promise(() => {})), false); assert.ok(Date.now() - t0 < 3000, 'hanging probes stay within the budget: ' + (Date.now() - t0));
  t0 = Date.now(); assert.equal(await comfy.waitPortFree(1, 1000, async () => 'unknown'), false); assert.ok(Date.now() - t0 < 2500);
  assert.equal(await comfy.waitPortFree(1, 1000, async () => 'free'), true);
  const port = await freePort(); assert.equal(await comfy.portState(port, 500), 'free');
  const s = net.createServer((c) => c.destroy()); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); assert.equal(await comfy.portState(s.address().port, 500), 'busy'); s.close();
});
test('N4: the ComfyUI copies of blockout and start image are never written through a gen junction out of the draft', { timeout: 120000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '1', S3DBE_TEST: '1' }), root = fakeRoot(), outside = tmp('outside'); t.after(async () => { await b.stop(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${await freePort()}`, workflow: WF, root }); const { id, d, prompt } = await draftFor(b);
  fs.writeFileSync(path.join(outside, 'comfy-ref-480p.mp4'), 'SENTINEL'); fs.symlinkSync(outside, path.join(d, 'gen'), 'junction');
  await gen(b, id, prompt); let s; for (let i = 0; i < 100; i++) { s = (await b.api(`/api/drafts/${id}`)).json; if (!s.sending && s.error) break; await sleep(200); }
  assert.match(String(s.error), /link|junction/i); assert.equal(fs.readFileSync(path.join(outside, 'comfy-ref-480p.mp4'), 'utf8'), 'SENTINEL', 'nothing outside the draft was written'); assert.deepEqual(fs.readdirSync(outside), ['comfy-ref-480p.mp4']);
  fs.unlinkSync(path.join(d, 'gen'));
});
test('N6: the reserve saved in Settings ("2.5") reaches the start as the last two arguments', { timeout: 120000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), port = await freePort(), b = await startBridge(benv(log));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  assert.equal((await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root, reserveVram: '2.5' })).status, 200);
  await b.api('/api/local-platforms/comfyui/start', 'POST', {}); assert.ok(await sleepUntil(() => readLog(log).some((x) => x.start), 20000));
  assert.deepEqual(readLog(log).find((x) => x.start).argv.slice(-2), ['--reserve-vram', '2.5']);
});
test('N7: an approval without a mode runs Image to Video locally (paid sending off); a paid approval asking for i2v stays at 403 and calls nothing', { timeout: 180000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), port = await freePort(), b = await startBridge(benv(log));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root }); assert.equal((await b.api('/api/sending')).json.on, false);
  const { id, prompt } = await draftFor(b);
  await b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'Opening', at: 0, type: 'image/jpeg', name: 'look.jpg', data: refJpeg() });   // round 11d: I2V needs a look still
  const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json;   // D116 round 2 (A1): the receipt is for the references as they are, so the price is asked after the still is in
  await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui' });
  assert.equal((await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ })).status, 200);
  assert.ok(await sleepUntil(async () => (await b.api(`/api/drafts/${id}`)).json.result, 90000), 'the local run finished');
  const L = readLog(log), P = JSON.parse(L.find((x) => x.path === '/prompt').body).prompt; assert.ok(P['4011'] && !P['4035'], 'the Image to Video branch'); assert.ok(L.some((x) => x.path === '/upload/image' && /-start\.png$/.test(x.filename || '')));
  const n0 = readLog(log).length, d2 = await draftFor(b), q2 = (await b.api(`/api/drafts/${d2.id}/quote?provider=higgsfield`)).json;
  await b.api(`/api/drafts/${d2.id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt: d2.prompt, provider: 'higgsfield', local: { mode: 'i2v', res: '480p' } });
  const r = await b.api(`/api/drafts/${d2.id}/send`, 'POST', { confirm: 'send', provider: 'higgsfield', quote: q2.quoteId }); assert.equal(r.status, 403, JSON.stringify(r.json));
  await sleep(500); assert.equal(readLog(log).length, n0, 'nothing reached ComfyUI'); assert.ok(!(await b.api(`/api/drafts/${d2.id}`)).json.job, 'no job, no paid call');
});
