// D116, second-model review (Codex, 22.11.2026): findings 1 to 10 on the take window and the send path (docs/reviews/v0.3.0-codex.md).
// One test per finding, written red first. Stand-ins only (Topview API, ComfyUI), drafts in temporary folders, free ports, nothing paid,
// no GPU, no Claude Code run. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn, ROOT, ORIGIN } from '../../../test/helpers.mjs';
import { rebasePrompt, checkWindowText } from '../../../takewin.mjs';
import { renderInputs } from '../../../renderdeps.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d116r-' + n + '-'));
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
const frames = (f) => parseInt(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f]).stdout), 10);
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night.';

/** a Topview stand-in: S.hold holds the first upload until S.release(); S.status is what the query says */
async function topview(t) { const S = { submits: [], status: 'success', hold: false, waiting: null };
  S.release = () => { const w = S.waiting; S.waiting = null; S.hold = false; if (w) w(); };
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn(async (c) => {
    if (c.method === 'PUT') { if (S.hold) await new Promise((ok) => (S.waiting = ok)); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') return { json: { code: '200', result: { fileId: 'f-' + crypto.randomBytes(3).toString('hex'), uploadUrl: tv.url + '/put/x' } } };
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submits.push(c.json); return { json: { code: '200', result: { taskId: 'task-' + S.submits.length } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: S.status === 'success' ? { status: 'success', costCredit: 6.8, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } : { status: 'processing' } } };
  });
  t.after(() => { S.release(); return tv.close(); }); S.env = { TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }
/** a 30-s draft with a fixed stand-in blockout and a short prompt */
async function draft30(b, { seconds = 30, src = 'testsrc', fixedSecs = seconds } = {}) { const { id } = await makeDraft(b, { seconds, ref: false }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  ff('-f', 'lavfi', '-i', src + '=size=1280x720:rate=24', '-t', String(fixedSecs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
const quote = async (b, id, prov = 'topview', plan) => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${plan ? '&plan=' + plan : ''}`)).json;
const approve = (b, id, more = {}) => b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: P, provider: 'topview', ...more });
const sendIt = async (b, id, q, more = {}) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q.quoteId, approval: (await b.api(`/api/drafts/${id}`)).json.approvalHash /* round 2 A1 */, ...more });
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(150); } }

// ---------------------------------------------------------------- F1 (high): one snapshot per send, the draft reserved while it is sent
test('R116-F1: while a send runs, approval, window and prompt cannot change; the job goes out with the length that was confirmed; a slow window PUT that started before is refused too', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await startBridge(S.env); t.after(() => b.stop());
  const { id } = await draft30(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); await b.api('/api/sending', 'POST', { on: true });
  const q = await quote(b, id); assert.equal(q.seconds, 10); assert.equal((await approve(b, id)).status, 200);
  // a window PUT whose body is still on its way when the send starts
  const slow = new Promise((ok) => { const u = new URL(b.base + `/api/drafts/${id}/window`), r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json', 'content-length': 25 } }, (res) => { let s = ''; res.on('data', (c) => (s += c)); res.on('end', () => ok({ status: res.statusCode, body: s })); });
    r.write('{"start":7,'); S.finishSlow = () => r.end('"len":12.0000}'); });
  await sleep(300); S.hold = true; assert.equal((await sendIt(b, id, q)).status, 200); await until(async () => { if (S.waiting) return true; const e = (await b.api(`/api/drafts/${id}`)).json.error; if (e) throw new Error('send failed: ' + e); return false; });
  S.finishSlow(); const sl = await slow; assert.equal(sl.status, 409, 'the window PUT that began before the send is refused after its body: ' + sl.body);
  assert.equal((await approve(b, id, { prompt: P + ' Changed.' })).status, 409, 'no new approval while it is sent');
  assert.equal((await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 })).status, 409); assert.equal((await b.api(`/api/drafts/${id}/prompt`, 'PUT', 'other')).status, 409);
  S.release(); const st = await until(async () => { const s = (await b.api(`/api/drafts/${id}`)).json; return s.result || s.error ? s : null; });
  assert.equal(st.error, null); assert.equal(S.submits.length, 1); assert.equal(S.submits[0].duration, 10, 'the confirmed 10 s went out'); assert.deepEqual(st.request.window, { start: 7, len: 10 });
});

// ---------------------------------------------------------------- F2 (high): a draft with its video is not sent again
test('R116-F2: a second valid quote does not send a finished paid draft again; the quote says why', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await startBridge(S.env); t.after(() => b.stop());
  const { id } = await draft30(b, { seconds: 8 }); await b.api('/api/sending', 'POST', { on: true }); await approve(b, id, { seconds: 8 });
  const qa = await quote(b, id), qb = await quote(b, id); assert.equal((await sendIt(b, id, qa)).status, 200);
  await until(async () => (await b.api(`/api/drafts/${id}`)).json.result); assert.equal(S.submits.length, 1);
  const r = await sendIt(b, id, qb); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /already has its video/); await sleep(500); assert.equal(S.submits.length, 1, 'no second paid job');
  const q3 = await quote(b, id); assert.equal(q3.canSend, false); assert.match(q3.problems.join(' '), /already has its video/);
});

// ---------------------------------------------------------------- F3 (medium): the length is the server's, every price input is bound

// ---------------------------------------------------------------- F4 (medium): a window change ends the approval
test('R116-F4: changing the window after the approval removes the approval; an old quote and the old approval cannot be sent', { timeout: 60000 }, async (t) => {
  const S = await topview(t), b = await startBridge(S.env); t.after(() => b.stop());
  const { id } = await draft30(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); await b.api('/api/sending', 'POST', { on: true });
  const q = await quote(b, id); assert.equal((await approve(b, id)).status, 200);
  const st = (await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 })).json; assert.equal(st.approved, null, 'the approval was for 10 s');
  const r = await sendIt(b, id, q); assert.equal(r.status, 400); assert.equal(S.submits.length, 0);
  assert.equal((await quote(b, id)).seconds, 12, 'the price follows the page');
});

// ---------------------------------------------------------------- F5 (medium): what the blockout and the uploads are made of
function t5files(r) { const put = (rel, s) => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), s); };
  put('projects/demo/index.html', '<script type="importmap">{"imports":{"three":"../../deps/three.module.js"}}</script><script type="module">import * as THREE from \'three\'; import { installDOF } from \'../../dof.js\'; import { scene } from \'./scene.js\'; if (location.search) import(\'../../editor.js?v=\' + Date.now());</script>');
  put('projects/demo/scene.js', 'export const scene = 1;'); put('projects/demo/unused.js', 'export const x = 1;');
  put('deps/three.module.js', "import './three.util.js'; export const T = 1;"); put('deps/three.util.js', 'export {}'); put('dof.js', "import * as THREE from 'three'; export const installDOF = 1;"); put('render.mjs', '//'); put('editor.js', '//'); }

test('R116-F5: a paid draft whose reference picture was replaced (same name) is a new job after a restart, not a follow of the old one', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await startBridge(env); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id } = await makeDraft(b, { seconds: 8 }), d = path.join(drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')); fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '8', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4'));
  const go = async () => { await b.api('/api/sending', 'POST', { on: true }); await approve(b, id, { seconds: 8 }); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); };
  await go(); await until(() => S.submits.length === 1); b.keepDrafts = true; await b.stop(); b = await startBridge(env);
  const ref = JSON.parse(fs.readFileSync(path.join(d, 'refs.json'), 'utf8'))[0]; ff('-f', 'lavfi', '-i', 'color=c=red:s=640x360', '-frames:v', '1', path.join(d, ref.file));
  await go(); await until(() => S.submits.length === 2, 30000); assert.equal(S.submits.length, 2, 'the new picture is another request');
});

// ---------------------------------------------------------------- F6 (medium): an old job without a blockout key is not followed silently
test('R116-F6: an unfinished job from before the blockout key is followed only on request; else the send stops and says so', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; const b = await startBridge(S.env); t.after(() => b.stop());
  const { id, d } = await draft30(b, { seconds: 8 }); await b.api('/api/sending', 'POST', { on: true }); await approve(b, id, { seconds: 8 });
  const A = JSON.parse(fs.readFileSync(path.join(d, 'approved.json'), 'utf8')), fp = crypto.createHash('sha1').update(JSON.stringify([A.prompt, A.seconds, 'sketch', null, [], 'topview'])).digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'task-old', via: 'rest', created_at: 1, fp, provider: 'topview' }));
  let q = await quote(b, id), r = await sendIt(b, id, q); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.legacy, 'task-old'); assert.match(r.json.error, /before 3DBE kept a journal/);   // D120: a job without a journal, whatever its fingerprint
  r = await sendIt(b, id, q, { legacy: 'follow', job: 'task-old' }); assert.equal(r.status, 200, 'the same quote, now with the choice and the job it names (round 2 A2)'); await sleep(1500); assert.equal(S.submits.length, 0, 'followed, nothing new paid');
  assert.match(fs.readFileSync(path.join(d, 'send-log.txt'), 'utf8'), /Following it/);
});

// ---------------------------------------------------------------- F7 (medium): one time parser for the cut and the final check

// ---------------------------------------------------------------- F8 (medium): an old ComfyUI Length approval is cut and checked like a new one
test('R116-F8: an approval with D114\'s Length and a time outside it is refused before anything starts; a fitting one runs on the cut prompt', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '1' }); t.after(() => b.stop());
  const { id, d } = await draft30(b, { seconds: 12 }); { const f = path.join(d, 'request.json'), rq = JSON.parse(fs.readFileSync(f, 'utf8')); delete rq.rev; fs.writeFileSync(f, JSON.stringify(rq, null, 1)); }   // a draft from before D116 has no revision (round 2 A4)
  fs.writeFileSync(path.join(d, 'approved.json'), JSON.stringify({ v: 1, seconds: 12, look: 'sketch', prompt: P + '\nThe eagle lands by 10 s.', provider: 'comfyui', local: { mode: 'ref', res: '480p', sec: 8 } }));
  const q = await quote(b, id, 'comfyui'); assert.equal(q.seconds, 8); assert.match(q.problems.join(' '), /10 s/);
  const r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: q.quoteId }); assert.equal(r.status, 400); assert.match(r.json.error, /approve it again|cannot place/i);
  fs.writeFileSync(path.join(d, 'approved.json'), JSON.stringify({ v: 1, seconds: 12, look: 'sketch', prompt: P + '\n0 to 6 s: a.\n6 to 12 s: b.', provider: 'comfyui', local: { mode: 'ref', res: '480p', sec: 8 } }));
  const dry = (await b.api(`/api/drafts/${id}/dry-run?provider=comfyui`)).json; assert.match(JSON.stringify(dry), /0 to 6 s: a\.\\n6 to 8 s: b\./, 'the job carries the cut prompt');
});

// ---------------------------------------------------------------- F9 (medium): the cut is measured, H3's tail is filled
test('R116-F9: a fixed blockout shorter than the window is refused before anything goes out (measured, not assumed)', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(() => b.stop());
  const { id } = await draft30(b, { seconds: 30, fixedSecs: 15 }); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 });
  const r = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); assert.equal(r.status, 400); assert.match(r.json.error, /has 192 frames .*the window needs 288/);
});

test('R116-F9: ComfyUI, the last 5 s of a 30-s take: the reference has H3\'s 124 frames (the last frame held), measured', { timeout: 120000 }, async (t) => {
  const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), log = path.join(tmp('log'), 'f.jsonl'), root = tmp('root'), port = await freePort();
  const put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), body); }; put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI));
  const b = await startBridge({ TEIN_NETWORK: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150' }); t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: 'MiniMax H3 ULTRA V3', root });
  const { id, d } = await draft30(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 25, len: 5 });
  await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: P, provider: 'comfyui', local: { mode: 'ref', res: '480p' } });
  const q = await quote(b, id, 'comfyui'); assert.equal((await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: q.quoteId })).status, 200);
  const st = await until(async () => { const s = (await b.api(`/api/drafts/${id}`)).json; return !s.sending && (s.result || s.error) ? s : null; }, 90000); assert.ok(st.result, st.error);
  assert.equal(frames(path.join(d, 'gen', 'comfy-ref-480p.mp4')), 124); assert.equal(st.job.frames, 124);
});

// ---------------------------------------------------------------- F10 (low): the window route checks what it gets and where it writes
