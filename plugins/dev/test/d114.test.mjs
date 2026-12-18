// D114: the length of one ComfyUI run (Christian, 21.11.2026: "Länge je Lauf bauen", first a 5-s run). Since D116 (22.11.2026) the
// take window is that length for every provider: an approval with D114's local.sec (a page or an approved.json from before) is a
// window from 0 s (A11), and the run takes the window on H3's grid. A10: a 10-s window from 7 s of a 30-s take.
// Stand-in ComfyUI only (test/fixtures/fake-comfy.mjs), free ports, no GPU, nothing paid. Fork file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, ROOT } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), WF = 'MiniMax H3 ULTRA V3';
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d114-' + n + '-'));
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const dur = (f) => +String(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout).trim();
const frames = (f) => parseInt(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f]).stdout), 10);   // csv can end in a comma
/** SSIM of frame `at` of a against frame `bt` of b (both scaled to 432 x 240, grey) */
function ssim(a, at, b, bt) { const r = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(at), '-i', a, '-ss', String(bt), '-i', b, '-frames:v', '1', '-lavfi', '[0:v]scale=432:240,format=gray[x];[1:v]scale=432:240,format=gray[y];[x][y]ssim', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /All:([\d.]+)/.exec(r.stderr || ''); if (!m) throw new Error('no SSIM: ' + String(r.stderr).slice(-300)); return +m[1]; }
function fakeRoot() { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI)); return r; }
const DRAFTS = tmp('drafts'); after(() => fs.rmSync(DRAFTS, { recursive: true, force: true }));
const env = (log, more = {}) => ({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150', S3DBE_DRAFTS: DRAFTS, ...more });
async function localDraft(b, seconds, prompt) { const { id, state } = await makeDraft(b, { seconds, ref: false }), d = path.join(DRAFTS, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); if (prompt != null) await b.api(`/api/drafts/${id}/prompt`, 'PUT', prompt);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', String(seconds), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]); if (r.status !== 0) throw new Error('ffmpeg'); return { id, d, prompt: prompt != null ? prompt : state.prompt }; }
// approve, then the price: a Length (local.sec, before D116) only becomes the window with the approval, and a price for the whole take would not match it
async function generate(b, id, prompt, seconds, local) { const ap = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds, look: 'sketch', prompt, provider: 'comfyui', local }); assert.equal(ap.status, 200, JSON.stringify(ap.json)); const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json; return b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: q.quoteId }); }
async function settle(b, id, ms = 90000) { const t0 = Date.now(); for (;;) { const s = (await b.api(`/api/drafts/${id}`)).json; if (!s.sending && (s.result || s.error)) return s; if (Date.now() - t0 > ms) throw new Error('no end'); await sleep(300); } }
const P12 = '@Video1 is a coarse-blockout generation reference.\n0 to 6 s: a start.\n6 to 12 s: an end.';   // fits a 12-s take (round 2 B3: the 30-s example prompt on a 12-s take is refused)
const lastPrompt = (log) => JSON.parse(readLog(log).filter((e) => e.path === '/prompt').pop().body).prompt;

test('D114 → D116 end to end: a Length of 5 s (a page from before D116) is a window from 0 s: 124 frames and a 5.17-s reference; without one the whole take', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(), port = await freePort(), b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  let x = await localDraft(b, 12, P12); assert.equal((await generate(b, x.id, x.prompt, 12, { mode: 'ref', res: '480p', sec: 5 })).status, 200);
  let st = await settle(b, x.id); assert.ok(st.result, st.error); let P = lastPrompt(log);
  assert.ok(Math.abs(P['4036'].inputs.value - 124 / 24) < 1e-9, 'seconds for 124 frames: ' + P['4036'].inputs.value); assert.equal(st.job.frames, 124); assert.equal(st.job.runSeconds, 5); assert.equal(st.job.take, 12); assert.deepEqual(st.job.window, { start: 0, len: 5 });
  assert.deepEqual([st.approved.window, st.approved.seconds, st.approved.local.sec], [{ start: 0, len: 5 }, 5, undefined], 'the Length became the window');
  { const ref = path.join(x.d, 'gen', 'comfy-ref-480p.mp4'); assert.ok(Math.abs(dur(ref) - 124 / 24) < 0.1, 'the reference is cut to 5.17 s: ' + dur(ref)); }
  x = await localDraft(b, 12, P12); assert.equal((await generate(b, x.id, x.prompt, 12, { mode: 'ref', res: '480p' })).status, 200);
  st = await settle(b, x.id); assert.ok(st.result, st.error);
  assert.equal(st.job.frames, 294, 'whole 12-s take on the 17k+5 grid (17 x 17 + 5)'); assert.equal(st.job.runSeconds, null); assert.equal(st.job.window, null);
  // A11: an approved.json written before D116 (local.sec, no window field) still runs, as a window from 0 s
  x = await localDraft(b, 12, P12); const q = (await b.api(`/api/drafts/${x.id}/quote?provider=comfyui`)).json;
  fs.writeFileSync(path.join(x.d, 'approved.json'), JSON.stringify({ v: 1, seconds: 12, look: 'sketch', prompt: x.prompt, provider: 'comfyui', local: { mode: 'ref', res: '480p', sec: 8 } }, null, 1));
  { const f = path.join(x.d, 'request.json'), rq = JSON.parse(fs.readFileSync(f, 'utf8')); delete rq.rev; fs.writeFileSync(f, JSON.stringify(rq, null, 1)); }   // a draft from before D116 has no revision (round 2 A4)
  assert.equal(q.seconds, 12, 'the quote before: the whole take');
  { const r = await b.api(`/api/drafts/${x.id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: q.quoteId }); assert.equal(r.status, 409 /* D120: a receipt that does not fit is 409, with the fields that differ */); assert.match(r.json.error, /The price was for the draft as it was then\. It differs now in: .*(the window|the length)/, 'a price for another length is refused'); }
  const q2 = (await b.api(`/api/drafts/${x.id}/quote?provider=comfyui`)).json; assert.equal(q2.seconds, 8, 'read as a window of 8 s');
  assert.equal((await b.api(`/api/drafts/${x.id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: q2.quoteId })).status, 200);
  st = await settle(b, x.id); assert.ok(st.result, st.error); assert.equal(st.job.frames, 192, '8 s: 17 x 11 + 5'); assert.equal(st.job.runSeconds, 8); assert.deepEqual(st.job.window, { start: 0, len: 8 });
});

test('D116 A10: a 10-s window from 7 s of a 30-s take: H3\'s grid for 10 s and a reference that starts at 7 s; another window is another run', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(), port = await freePort(), b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  const PROMPT = '@Video1 is a coarse-blockout generation reference. A courier rides through a wet street at night.';   // no times: the window alone must make the run another one
  const x = await localDraft(b, 30, PROMPT); let r = await b.api(`/api/drafts/${x.id}/window`, 'PUT', { start: 7, len: 10 }); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.deepEqual(r.json.window, { start: 7, len: 10 });
  assert.equal((await generate(b, x.id, PROMPT, 30, { mode: 'ref', res: '480p' })).status, 200);
  const st = await settle(b, x.id); assert.ok(st.result, st.error); const P = lastPrompt(log);
  assert.equal(st.job.frames, 243, '10 s on the 17k+5 grid: 17 x 14 + 5'); assert.ok(Math.abs(P['4036'].inputs.value - 243 / 24) < 1e-9); assert.deepEqual([st.job.take, st.job.runSeconds, st.job.window], [30, 10, { start: 7, len: 10 }]);
  const ref = path.join(x.d, 'gen', 'comfy-ref-480p.mp4'), src = path.join(x.d, 'blockout-fixed.mp4'); assert.equal(frames(ref), 243, 'the reference has H3\'s 243 frames (the window plus 3 frames of the take after it)');
  const at7 = ssim(ref, 0, src, 7), at0 = ssim(ref, 0, src, 0), at6 = ssim(ref, 0, src, 6.958), ins = ssim(ref, 5, src, 12);
  console.log(`# A10 SSIM of the reference's first frame: against the take at 7.000 s ${at7}, at 6.958 s ${at6}, at 0 s ${at0}; reference at 5 s against the take at 12 s ${ins}`);
  assert.ok(at7 > 0.97 && at7 > at0 + 0.05 && at7 > at6, 'the reference starts at 7 s'); assert.ok(ins > 0.97, 'and runs on with the take');
  assert.ok(Math.abs(dur(path.join(x.d, 'blockout-window.mp4')) - 10) < 1 / 24 + 1e-3, 'the window itself is 10.0 s');
  // the same draft content with another window: a run of its own (the fingerprint has the window), not a follow of the first
  const y = await localDraft(b, 30, PROMPT); await b.api(`/api/drafts/${y.id}/window`, 'PUT', { start: 0, len: 10 }); assert.equal((await generate(b, y.id, PROMPT, 30, { mode: 'ref', res: '480p' })).status, 200);
  const sy = await settle(b, y.id); assert.ok(sy.result, sy.error); assert.notEqual(sy.job.fp, st.job.fp); assert.equal(sy.job.fp.replace(/-w\d+|-m[0-9a-f]{12}/g, ''), st.job.fp.replace(/-w\d+|-m[0-9a-f]{12}/g, ''), 'only the window differs (the same 30-s stand-in blockout); D120: the manifest hash in the fingerprint covers the window and the draft id too'); assert.ok(!sy.job.followed);
  // a draft with its video keeps its window
  r = await b.api(`/api/drafts/${x.id}/window`, 'PUT', { start: 0, len: 12 }); assert.equal(r.status, 409); assert.match(r.json.error, /already has its video/);
});

test('D116 (coordinator, 22.11.): a changed blockout with the same prompt is a new ComfyUI run; sending again without a change follows the run', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(), port = await freePort(), b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  const PROMPT = '@Video1 is a coarse-blockout generation reference. A courier rides through a wet street at night.', posts = () => readLog(log).filter((e) => e.path === '/prompt').length;
  const x = await localDraft(b, 6, PROMPT); assert.equal((await generate(b, x.id, PROMPT, 6, { mode: 'ref', res: '480p' })).status, 200); let st = await settle(b, x.id); assert.ok(st.result, st.error); const n1 = posts(), fp1 = st.job.fp;
  assert.equal((await generate(b, x.id, PROMPT, 6, { mode: 'ref', res: '480p' })).status, 200); st = await settle(b, x.id); assert.ok(st.result, st.error);
  assert.equal(posts(), n1, 'nothing changed: the run is followed, no second /prompt (F11)'); assert.equal(st.job.followed, true); assert.equal(st.job.fp, fp1);
  // the blockout changes (like a project page edited between two sends), the prompt does not
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24', '-t', '6', '-pix_fmt', 'yuv420p', path.join(x.d, 'blockout-fixed.mp4')]).status, 0);
  assert.equal((await generate(b, x.id, PROMPT, 6, { mode: 'ref', res: '480p' })).status, 200); st = await settle(b, x.id); assert.ok(st.result, st.error);
  assert.equal(posts(), n1 + 1, 'a changed blockout is a new run'); assert.notEqual(st.job.fp, fp1); assert.ok(!st.job.followed);
});

test('D116: the draft page has the window (Start, Length 5/8/10/12/15 s, whole take) instead of the ComfyUI Length, and sends no local.sec', () => {
  const dj = fs.readFileSync(path.join(ROOT, 'draft.js'), 'utf8');
  assert.ok(!dj.includes('id="dLocLen"'), 'the Length of D114 is gone'); assert.match(dj, /local: \{ mode: LO\.mode, res: LO\.res \}/, 'sent with local, without sec');
  assert.ok(dj.includes('id="dWinStart"') && dj.includes('id="dWinLen"') && dj.includes('id="dWinWhole"'), 'the window fields'); assert.match(dj, /\[5, 8, 10, 12, 15\]/, 'the presets');
  assert.match(dj, /\/window`, 'PUT'/, 'a change goes to the helper');
});
