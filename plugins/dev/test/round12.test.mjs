// Round 12 (spec docs/specs/spec-comfyui-generate.md D100 to D104): References to Video takes the draft's look still as <Picture 1>
// (ref_image_0) next to the blockout as <Video 1> (ref_video_0), so the clip looks like the still and follows the blockout's camera.
// Two variants: "appearance" (the still only as the look) and "first-frame" (also H3's first-frame line). Stand-in ComfyUI only
// (test/fixtures/fake-comfy.mjs), free ports, no GPU, nothing paid. Fork file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, ROOT } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), WF = 'MiniMax H3 ULTRA V3';
const I2V_LINE = 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.';
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-r12-' + n + '-'));
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const dims = (f) => String(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).stdout).trim();
function fakeRoot() { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI)); return r; }
// round 12 review F11 (D113): this file's drafts live in a temporary folder, not in the repository's drafts/
const DRAFTS = tmp('drafts'); after(() => fs.rmSync(DRAFTS, { recursive: true, force: true }));
const env = (log, more = {}) => ({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150', S3DBE_DRAFTS: DRAFTS, ...more });
/** a 5-s draft with a fixed blockout; `rider` puts a character picture in first (it is @image1, the look still then @image2) */
async function localDraft(b, { rider = false } = {}) { const { id } = await makeDraft(b, { seconds: 5, ref: rider }), d = path.join(DRAFTS, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1));
  if (spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '5', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status !== 0) throw new Error('ffmpeg'); return { id, d }; }
function clipFrameJpeg() { const d = tmp('still'), v = path.join(d, 'c.mp4'), j = path.join(d, 'still.jpg');
  for (const a of [['-f', 'lavfi', '-i', 'testsrc2=size=854x480:rate=24', '-t', '1', '-pix_fmt', 'yuv420p', v], ['-i', v, '-frames:v', '1', '-q:v', '2', j]]) if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg');
  const b64 = fs.readFileSync(j).toString('base64'); fs.rmSync(d, { recursive: true, force: true }); return b64; }
const lookStill = (b, id) => b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'Opening', at: 0, type: 'image/jpeg', name: 'look.jpg', data: clipFrameJpeg() });
async function generate(b, id, prompt, local) { const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json; await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui', local });
  return b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ }); }
async function settle(b, id, ms = 90000) { const t0 = Date.now(); for (;;) { const s = (await b.api(`/api/drafts/${id}`)).json; if (!s.sending && (s.result || s.error)) return s; if (Date.now() - t0 > ms) throw new Error('no end'); await sleep(300); } }
/** which uploaded file reaches an input of the reference node, followed through the API prompt by node ids: ref node → splitter → media loader */
function routed(P, input) { const refId = Object.keys(P).find((k) => P[k].class_type === 'MiniMaxH3ReferenceToVideo'), link = P[refId].inputs[input]; assert.ok(Array.isArray(link), input + ' is wired');
  const sp = P[link[0]]; assert.equal(sp.class_type, 'MiniMaxH3ReferenceSplitter'); const ml = P[sp.inputs.references[0]]; assert.equal(ml.class_type, 'MiniMaxH3MediaLoader');
  const items = JSON.parse(ml.inputs.media_state).filter((m) => m.enabled !== false), pics = items.filter((m) => m.kind === 'picture'), vids = items.filter((m) => m.kind === 'video');
  return link[1] < 9 ? (pics[link[1]] || {}).file : (vids[link[1] - 9] || {}).file; }

const PROMPT = '<Video 1> is a coarse-blockout generation reference. Follow its camera path.\n\nA silver jet flies low over red rocks at dusk. <Picture 1> is the pilot.\nNo music.';
const BODY = '<Video 1> is a coarse-blockout generation reference. Follow its camera path.\n\nA silver jet flies low over red rocks at dusk. <Picture 2> is the pilot.\nNo music.';
const TAIL = ['', 'detailed_description:', BODY, '', 'overall_soundscape:', 'Natural ambience and physical sounds that match the place and every movement on screen, as described above.', '', 'non_diegetic_music:', 'N/A'];
const VIDEO_DEF = '<Video 1> is the coarse 3D blockout of this shot. It provides the camera movement, the blocking (where each subject is and moves) and the timing.';
const VIDEO_RET = '<Video 1> (camera, movement, composition): reference - Only its camera path, subject movement, composition and timing guide the target video. Its grey, untextured blockout geometry and its placeholder shapes are never taken over.';

// ---------------------------------------------------------------- AK111, AK112, AK113: the frame per variant (snapshots)
test('D100/D101: variant "appearance" names <Picture 1> as the look and <Video 1> as camera, blocking and timing (snapshot)', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs');
  assert.equal(h3Frame('ref', PROMPT, { look: 'appearance', pictures: { 1: 2 } }), ['subject_definitions:',
    '<Picture 1> is the look still of this shot. It defines the subjects (figures, vehicles, objects), the place, the light and the style of the target video.', VIDEO_DEF, '',
    'summary:', '[reference generation] The target video is a realistic, finished shot with the subjects, place, light and style of <Picture 1>, following the camera movement, blocking and timing of <Video 1>.', '',
    'retention_analysis:', '<Picture 1> (subjects, place, light, style): fully_preserved - The look of its subjects, place, light and style is taken over completely.', VIDEO_RET, ...TAIL].join('\n'));
});
test('D100/D102: variant "first-frame" adds H3\'s first-frame line and makes <Picture 1> the first frame (snapshot)', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs');
  assert.equal(h3Frame('ref', PROMPT, { look: 'first-frame', pictures: { 1: 2 } }), [I2V_LINE, '', 'subject_definitions:',
    '<Picture 1> is the look still of this shot and its first frame. It defines the subjects (figures, vehicles, objects), the place, the light and the style of the target video.', VIDEO_DEF, '',
    'summary:', '[reference generation + keyframe completion] The target video starts at 0.00 seconds on <Picture 1> and is a realistic, finished shot with the subjects, place, light and style of <Picture 1>, following the camera movement, blocking and timing of <Video 1>.', '',
    'retention_analysis:', '<Picture 1> (first frame; subjects, place, light, style): fully_preserved - The target video begins on <Picture 1>, and the look of its subjects, place, light and style is taken over completely.', VIDEO_RET, ...TAIL].join('\n'));
});
test('D100: without a look still the References frame is exactly the one of round 11d (snapshot)', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs');
  assert.equal(h3Frame('ref', PROMPT.replace('<Picture 1>', '<Picture 2>')), 'subject_definitions:\n<Video 1> is the coarse 3D blockout of this shot. It provides the camera movement, the blocking (where each subject is and moves) and the timing.\n\nsummary:\n[reference generation] The target video is a realistic, finished shot that follows the camera movement, blocking and timing of <Video 1>, with the subjects, place and look described below.\n\nretention_analysis:\n<Video 1> (camera, movement, composition): reference - Its camera path, subject movement, composition and timing guide the target video. Its grey, untextured blockout look and its placeholder shapes are not taken over.\n\ndetailed_description:\n<Video 1> is a coarse-blockout generation reference. Follow its camera path.\n\nA silver jet flies low over red rocks at dusk. <Picture 2> is the pilot.\nNo music.\n\noverall_soundscape:\nNatural ambience and physical sounds that match the place and every movement on screen, as described above.\n\nnon_diegetic_music:\nN/A');
  assert.equal(h3Frame('ref', 'x', { look: null }), h3Frame('ref', 'x'));
});
test('D101: the draft\'s picture tags follow the new order in one pass (a swap stays a swap); an unknown variant is an error', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs'), f = h3Frame('ref', 'A. <Picture 1> is the rider. <Picture 2> is the opening.', { look: 'appearance', pictures: { 1: 2, 2: 1 } });
  assert.match(f, /<Picture 2> is the rider\. <Picture 1> is the opening\./); assert.throws(() => h3Frame('ref', 'x', { look: 'both' }), /look/i);
});
test('D103: the variant is set in the code; S3DBE_H3_LOOK switches it for a measurement, anything else keeps the default', async () => {
  const { REF_SETTINGS, LOOK_VARIANTS } = await import('../providers/comfyrun.mjs'); assert.deepEqual(LOOK_VARIANTS, ['appearance', 'first-frame']); assert.ok(LOOK_VARIANTS.includes(REF_SETTINGS.look), String(REF_SETTINGS.look));
  const keep = process.env.S3DBE_H3_LOOK; try { for (const v of LOOK_VARIANTS) { process.env.S3DBE_H3_LOOK = v; assert.equal((await import('../providers/comfyrun.mjs?look=' + v)).REF_SETTINGS.look, v); }
    process.env.S3DBE_H3_LOOK = 'nonsense'; assert.equal((await import('../providers/comfyrun.mjs?look=x')).REF_SETTINGS.look, REF_SETTINGS.look); } finally { if (keep == null) delete process.env.S3DBE_H3_LOOK; else process.env.S3DBE_H3_LOOK = keep; }
});

test('D104: after the runs L1/L2 (21.11.2026) the default is "appearance"; the draft page drops "experimental" for References only when a look still is there', async () => {
  const keep = process.env.S3DBE_H3_LOOK; delete process.env.S3DBE_H3_LOOK; try { assert.equal((await import('../providers/comfyrun.mjs?look=default')).REF_SETTINGS.look, 'appearance'); } finally { if (keep != null) process.env.S3DBE_H3_LOOK = keep; }
  globalThis.window = globalThis.window || {}; const { refModeLabel } = await import('../../../draft.js?r12'); assert.equal(refModeLabel([{ kind: 'image', role: 'scene', at: 0 }]), 'References to Video (with the look still)', 'with a look still: not experimental'); assert.equal(refModeLabel([]), 'References to Video (experimental)', 'without one: still experimental');   // review F10: the rendered label, not the source text
  assert.match(fs.readFileSync(path.join(ROOT, 'docs', 'specs', 'spec-comfyui-generate.md'), 'utf8'), /\| D104 \|/);
});

// ---------------------------------------------------------------- AK113: the look still reaches ref_image_0, the blockout ref_video_0 (by node ids)
test('D101: fill() with a look still checks by node ids that picture 1 reaches ref_image_0 and video 1 ref_video_0; a rewired workflow is an error', async () => {
  const { fill } = await import('../providers/comfyrun.mjs');
  const api = () => ({ 4035: { class_type: 'PrimitiveStringMultiline', inputs: { value: '' } }, 4036: { class_type: 'PrimitiveFloat', inputs: { value: 10 } }, 4030: { class_type: 'RandomNoise', inputs: { noise_seed: 1 } }, 4029: { class_type: 'ResolutionSelector', inputs: {} }, 4072: { class_type: 'ResolutionSelector', inputs: {} }, 4032: { class_type: 'MiniMaxH3MediaLoader', inputs: { media_state: '[]' } }, 4064: { class_type: 'VHS_VideoCombine', inputs: { images: ['4082:4075', 0] } }, 4041: { class_type: 'VHS_VideoCombine', inputs: {} },
    '4082:4076': { class_type: 'MiniMaxH3ReferenceSplitter', inputs: { references: ['4032', 0] } }, '4082:4075': { class_type: 'MiniMaxH3ReferenceToVideo', inputs: { prompt: ['4035', 0], 'ref_images.ref_image_0': ['4082:4076', 0], 'ref_videos.ref_video_0': ['4082:4076', 9] } } });
  const o = { prompt: 'x', seconds: 5, seed: 1, res: '480p', media: [{ kind: 'video', file: 'v' }, { kind: 'picture', file: 'p' }], prefix: 'p', look: true };
  assert.ok(fill(api(), 'ref', o)); assert.ok(fill(api(), 'ref', { ...o, look: false }), 'without a look still nothing more is checked');
  for (const bend of [(a) => { a['4082:4075'].inputs['ref_images.ref_image_0'] = ['4082:4076', 1]; }, (a) => { a['4082:4075'].inputs['ref_videos.ref_video_0'] = ['4082:4076', 10]; }, (a) => { a['4082:4076'].inputs.references = ['4999', 0]; }, (a) => { delete a['4082:4076']; }, (a) => { a['4082:4075'].class_type = 'Other'; }]) {
    const a = api(); bend(a); assert.throws(() => fill(a, 'ref', o), /The workflow has changed: the look still would not reach ref_image_0|ref_video_0/); }
  assert.ok(fill((() => { const a = api(); delete a['4082:4076']; return a; })(), 'ref', { ...o, look: false }), 'the old path does not need the splitter');
});

// ---------------------------------------------------------------- AK113 end to end with the stand-in
test('D100/D101 end to end: References with a look still uploads the blockout and the still (864 x 480, in the draft folder), still → ref_image_0, blockout → ref_video_0, the draft\'s pictures follow as <Picture 2>', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(), port = await freePort(), b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up, S3DBE_H3_LOOK: 'appearance' }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  const x = await localDraft(b, { rider: true }); assert.equal((await lookStill(b, x.id)).status, 200);
  const prompt = 'A silver jet flies low over red rocks at dusk. @image1 is the rider. @image2 is the opening.';
  assert.equal((await generate(b, x.id, prompt, { mode: 'ref', res: '480p' })).status, 200); const st = await settle(b, x.id); assert.ok(st.result, st.error);
  const L = readLog(log), ups = L.filter((e) => e.path === '/upload/image').map((e) => e.filename), P = JSON.parse(L.filter((e) => e.path === '/prompt').pop().body).prompt;
  assert.deepEqual(ups, ['3dbe-' + x.id + '-blockout.mp4', '3dbe-' + x.id + '-look.png', '3dbe-' + x.id + '-pic1.jpg'], 'blockout, the look still, then the other picture (the still not twice)');
  assert.match(routed(P, 'ref_images.ref_image_0'), new RegExp('3dbe-' + x.id + '-look\\.png')); assert.match(routed(P, 'ref_videos.ref_video_0'), new RegExp('3dbe-' + x.id + '-blockout\\.mp4')); assert.match(routed(P, 'ref_images.ref_image_1'), /-pic1\.jpg/);
  const f = P['4035'].inputs.value; assert.match(f, /^subject_definitions:\n<Picture 1> is the look still of this shot\./); assert.match(f, /retention_analysis:\n<Picture 1> [^\n]*: fully_preserved/);
  assert.match(f, /<Picture 2> is the rider\. <Picture 1> is the opening\./, 'the tags follow the new order'); assert.equal(st.job.look, 'appearance');
  assert.equal(dims(path.join(up, '3dbe-' + x.id + '-look.png')), '864,480', 'the still at the target size'); assert.ok(fs.existsSync(path.join(x.d, 'gen', 'comfy-look-480p.png')), 'its copy lies in the draft folder');
});
test('D100 end to end: without a look still References is as before (only the blockout and the draft\'s pictures, the round-11d frame, job without look)', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), port = await freePort(), b = await startBridge(env(log));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  const x = await localDraft(b, { rider: true }), prompt = 'A silver jet flies low over red rocks at dusk. @image1 is the rider.';
  assert.equal((await generate(b, x.id, prompt, { mode: 'ref', res: '480p' })).status, 200); const st = await settle(b, x.id); assert.ok(st.result, st.error);
  const L = readLog(log), P = JSON.parse(L.filter((e) => e.path === '/prompt').pop().body).prompt, { h3Frame } = await import('../providers/comfyrun.mjs');
  assert.deepEqual(L.filter((e) => e.path === '/upload/image').map((e) => e.filename), ['3dbe-' + x.id + '-blockout.mp4', '3dbe-' + x.id + '-pic1.jpg']);
  assert.equal(P['4035'].inputs.value, h3Frame('ref', 'A silver jet flies low over red rocks at dusk. <Picture 1> is the rider.')); assert.equal(st.job.look, null); assert.ok(!fs.existsSync(path.join(x.d, 'gen', 'comfy-look-480p.png')));
});
test('D101: the look still copy follows the link rules of round 11: a gen junction out of the draft is refused and nothing is written outside', { timeout: 120000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_DRAFTS: DRAFTS }), root = fakeRoot(), outside = tmp('outside'); t.after(async () => { await b.stop(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${await freePort()}`, workflow: WF, root }); const x = await localDraft(b); assert.equal((await lookStill(b, x.id)).status, 200);
  fs.writeFileSync(path.join(outside, 'comfy-look-480p.png'), 'SENTINEL'); fs.symlinkSync(outside, path.join(x.d, 'gen'), 'junction');
  await generate(b, x.id, 'A jet.', { mode: 'ref', res: '480p' }); let s; for (let i = 0; i < 100; i++) { s = (await b.api(`/api/drafts/${x.id}`)).json; if (!s.sending && s.error) break; await sleep(200); }
  assert.match(String(s.error), /link|junction/i); assert.equal(fs.readFileSync(path.join(outside, 'comfy-look-480p.png'), 'utf8'), 'SENTINEL'); assert.deepEqual(fs.readdirSync(outside), ['comfy-look-480p.png']); fs.unlinkSync(path.join(x.d, 'gen'));
});
