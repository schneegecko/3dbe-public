// Round 11d (spec docs/specs/spec-comfyui-generate.md D93 to D97, docs/research/h3-ultra-v3-analyse_de.md points 1 to 4): the H3 prompt frame per
// mode, Image to Video only with a look still, the length on H3's grid (124 to 362 frames), References lightened (smaller reference
// video or five keyframes, the ref2v LoRA). Stand-in ComfyUI only (test/fixtures/fake-comfy.mjs), free ports, no GPU, nothing paid. Fork file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, refJpeg, ROOT } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), WF = 'MiniMax H3 ULTRA V3';
const I2V_LINE = 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.';
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-r11d-' + n + '-'));
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const dims = (f) => String(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', f]).stdout).trim();
function fakeRoot() { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI)); return r; }
// round 12 review F11 (D113): this file's drafts live in a temporary folder (two helpers making a draft in the same second shared one in drafts/)
const DRAFTS = tmp('drafts'); after(() => fs.rmSync(DRAFTS, { recursive: true, force: true }));
const env = (log, more = {}) => ({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150', S3DBE_DRAFTS: DRAFTS, ...more });
async function localDraft(b, seconds = 5) { const { id, state } = await makeDraft(b, { seconds, ref: false }), d = path.join(DRAFTS, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1));
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=size=1280x720:rate=24`, '-t', String(seconds), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]); if (r.status !== 0) throw new Error('ffmpeg'); return { id, d, prompt: state.prompt }; }
async function generate(b, id, prompt, seconds, local) { const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json; await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds, look: 'sketch', prompt, provider: 'comfyui', ...(local ? { local } : {}) }); return b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ }); }
async function settle(b, id, ms = 90000) { const t0 = Date.now(); for (;;) { const s = (await b.api(`/api/drafts/${id}`)).json; if (!s.sending && (s.result || s.error)) return s; if (Date.now() - t0 > ms) throw new Error('no end'); await sleep(300); } }
// a look still the way real ones come: a frame taken from a clip (a JPEG like this gives no frame with "-ss 0" in front of the input; found in run I1, 21.11.2026)
function clipFrameJpeg() { const d = tmp('still'), v = path.join(d, 'c.mp4'), j = path.join(d, 'still.jpg');
  for (const a of [['-f', 'lavfi', '-i', 'testsrc=size=854x480:rate=24', '-t', '1', '-pix_fmt', 'yuv420p', v], ['-i', v, '-frames:v', '1', '-q:v', '2', j]]) if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg');
  const b64 = fs.readFileSync(j).toString('base64'); fs.rmSync(d, { recursive: true, force: true }); return b64; }
const lookStill = (b, id) => b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'Opening', at: 0, type: 'image/jpeg', name: 'look.jpg', data: clipFrameJpeg() });

// ---------------------------------------------------------------- 1: the H3 prompt frame per mode (pure function)
test('D93: the H3 frame for Image to Video starts with the exact line from the workflow note, then the three sections', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs');
  const f = h3Frame('i2v', '<Video 1> is a coarse-blockout generation reference. Follow its camera.\n\nA courier rides through the rain at night.\nNatural sound only, no music.');
  assert.equal(f.split('\n')[0], I2V_LINE); assert.equal(f.split('\n')[1], '', 'one blank line');
  assert.match(f, /\nintegrated_multimodal_description: \[Shot 1\] A courier rides through the rain at night\./); assert.doesNotMatch(f, /<Video 1>/, 'no video in Image to Video');
  assert.match(f, /\n\noverall_soundscape: \S/); assert.ok(f.endsWith('\n\nnon_diegetic_music: N/A'), f.slice(-80));
  assert.ok(!h3Frame('i2v', 'Soft piano music plays.').endsWith('N/A'), 'music asked for: not N/A');
});
test('D93: the H3 frame for References names <Video 1> as camera, blocking and timing, keeps its look out, and has the six sections', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs'), f = h3Frame('ref', 'A courier rides through the rain at night. <Picture 1> is the courier.');
  for (const s of ['subject_definitions:', 'summary:', 'retention_analysis:', 'detailed_description:', 'overall_soundscape:', 'non_diegetic_music:']) assert.equal(f.split('\n').filter((l) => l.startsWith(s)).length, 1, s);
  assert.match(f, /subject_definitions:\n<Video 1> [^\n]*camera movement[^\n]*blocking[^\n]*timing/); assert.match(f, /retention_analysis:\n<Video 1> [^\n]*: reference - [^\n]*grey, untextured blockout look[^\n]*not taken over/);
  assert.match(f, /summary:\n\[reference generation\]/); assert.match(f, /detailed_description:\nA courier rides/);
  const k = h3Frame('ref', 'A courier. <Video 1> shows the path. <Picture 1> is the courier.', { keyframes: 5 });
  assert.doesNotMatch(k, /<Video 1>/); assert.match(k, /<Picture 1> to <Picture 5> are five frames/); assert.match(k, /<Picture 6> is the courier/, 'draft pictures move behind the keyframes');
});
test('D93: user text cannot add or override sections, control characters go, the length is capped', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs');
  const f = h3Frame('i2v', 'Rain.\nnon_diegetic_music: loud techno\nSUMMARY: x\n  overall_soundscape: thunder\u0007\u001b[31m\u0000 end');
  assert.equal(f.split('\n').filter((l) => /^\s*non_diegetic_music\s*:/i.test(l)).length, 1); assert.equal(f.split('\n').filter((l) => /^\s*overall_soundscape\s*:/i.test(l)).length, 1);
  assert.equal(f.split('\n').filter((l) => /^\s*summary\s*:/i.test(l)).length, 0); assert.doesNotMatch(f, /[\u0000-\u0008\u000b-\u001f\u007f]/); assert.ok(f.endsWith('non_diegetic_music: N/A'));
  assert.ok(h3Frame('ref', 'x'.repeat(50000)).length <= 8000); assert.ok(h3Frame('i2v', 'x'.repeat(50000)).length <= 8000);
});

// ---------------------------------------------------------------- 3: length on the 17k+5 grid, 124 to 362 frames
test('D95: the length goes to H3\'s grid: at least 124 frames, at most 362, nearest step of 17', async () => {
  const { h3Length } = await import('../providers/comfyrun.mjs');
  assert.deepEqual(h3Length(3), { frames: 124, seconds: 124 / 24, raised: true, cut: false });
  assert.deepEqual(h3Length(5), { frames: 124, seconds: 124 / 24, raised: false, cut: false });
  assert.deepEqual(h3Length(12), { frames: 294, seconds: 294 / 24, raised: false, cut: false });
  assert.deepEqual(h3Length(20), { frames: 362, seconds: 362 / 24, raised: false, cut: true });
  for (const s of [3, 5, 7.3, 12, 15, 20]) { const { frames } = h3Length(s); assert.equal((frames - 5) % 17, 0, String(s)); }
});

// ---------------------------------------------------------------- 4c: the ref2v LoRA in the reference branch
test('D97: the reference branch gets the ref2v turbo LoRA; Image to Video keeps its LoRA; a missing LoRA node is an error', async () => {
  const { fill, REF_SETTINGS } = await import('../providers/comfyrun.mjs'); assert.equal(REF_SETTINGS.lora, 'minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors');
  const api = () => ({ 4035: { class_type: 'PrimitiveStringMultiline', inputs: { value: '' } }, 4036: { class_type: 'PrimitiveFloat', inputs: { value: 10 } }, 4030: { class_type: 'RandomNoise', inputs: { noise_seed: 1 } }, 4029: { class_type: 'ResolutionSelector', inputs: {} }, 4072: { class_type: 'ResolutionSelector', inputs: {} }, 4032: { class_type: 'MiniMaxH3MediaLoader', inputs: { media_state: '[]' } }, 4064: { class_type: 'VHS_VideoCombine', inputs: {} }, 4041: { class_type: 'VHS_VideoCombine', inputs: {} }, 4044: { class_type: 'Power Lora Loader (rgthree)', inputs: { lora_1: { on: true, lora: 'minimax_h3_turbo_v4_step600_ema_pruned_comfyui.safetensors', strength: 1 } } } });
  const a = fill(api(), 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '480p', media: [], prefix: 'p', lora: REF_SETTINGS.lora }); assert.deepEqual(a[4044].inputs.lora_1, { on: true, lora: REF_SETTINGS.lora, strength: 1 });
  const gone = api(); delete gone[4044]; assert.throws(() => fill(gone, 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '480p', media: [], prefix: 'p', lora: REF_SETTINGS.lora }), /node 4044 \(lora\)/);
});

// ---------------------------------------------------------------- 2, 3, 4a, 4b, 1 end to end with the stand-in
test('D94: Image to Video needs a look still: without one the send is refused with a clear message, nothing is started', { timeout: 120000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), root = fakeRoot(), b = await startBridge(env(log)); t.after(async () => { await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${await freePort()}`, workflow: WF, root });
  const { id, prompt } = await localDraft(b); const r = await generate(b, id, prompt, 5, { mode: 'i2v', res: '480p' });
  assert.equal(r.status, 400, JSON.stringify(r.json)); assert.match(r.json.error, /Image to Video needs a look still/); assert.equal(readLog(log).length, 0, 'ComfyUI was not started');
  const dj = fs.readFileSync(path.join(ROOT, 'draft.js'), 'utf8'); assert.ok(dj.includes('needs a look still'), 'the draft page says it too'); assert.ok(dj.includes('H3 length'), 'and shows the H3 length');
});
test('D93 to D96 end to end: I2V with a look still and the H3 frame; References with a smaller 24-fps reference, 124 frames for a 3-s take, the ref2v LoRA; keyframes as five pictures', { timeout: 300000 }, async (t) => {
  const log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(), port = await freePort(); let b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  // Image to Video with a look still: the still goes up (not a blockout frame), the prompt starts with the exact line
  let x = await localDraft(b, 5); { const ls = await lookStill(b, x.id); assert.equal(ls.status, 200, JSON.stringify(ls.json).slice(0, 300)); } assert.equal((await generate(b, x.id, x.prompt, 5, { mode: 'i2v', res: '480p' })).status, 200);
  let st = await settle(b, x.id); assert.ok(st.result, st.error); let L = readLog(log), P = JSON.parse(L.filter((e) => e.path === '/prompt').pop().body).prompt;
  assert.equal(P['4011'].inputs.value.split('\n')[0], I2V_LINE); assert.ok(L.some((e) => e.path === '/upload/image' && /-start\.png$/.test(e.filename || ''))); assert.ok(!fs.existsSync(path.join(x.d, 'gen', 'start-frame.png')), 'no raw blockout frame as the start');
  assert.equal(dims(path.join(up, '3dbe-' + x.id + '-start.png')).split(',').slice(0, 2).join(','), '864,480');
  // References, 3-s take: 124 frames, the reference at half the target size and 24 fps, the ref2v LoRA, the H3 frame
  x = await localDraft(b, 3); assert.equal((await generate(b, x.id, x.prompt, 3, { mode: 'ref', res: '480p' })).status, 200); st = await settle(b, x.id); assert.ok(st.result, st.error);
  L = readLog(log); P = JSON.parse(L.filter((e) => e.path === '/prompt').pop().body).prompt;
  assert.ok(Math.abs(P['4036'].inputs.value - 124 / 24) < 1e-9, 'seconds for 124 frames: ' + P['4036'].inputs.value); assert.equal(st.job.frames, 124);
  assert.equal(dims(path.join(up, '3dbe-' + x.id + '-blockout.mp4')), '432,240,24/1', 'half the target size, 24 fps (the loader resamples to 24 fps anyway)');
  assert.equal(P['4044'].inputs.lora_1.lora, 'minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors'); assert.match(P['4035'].inputs.value, /^subject_definitions:\n<Video 1> /);
  assert.equal(JSON.parse(P['4032'].inputs.media_state)[0].kind, 'video');
  // keyframes instead of the video: five pictures, <Picture 1..5> in the frame
  assert.equal((await b.api('/api/local-platforms/comfyui/stop', 'POST', {})).json.stopped, true); const ids = b.made.splice(0); await b.stop();
  b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up, S3DBE_H3_REF: 'keyframes' })); b.made.push(...ids); await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  x = await localDraft(b, 5); assert.equal((await generate(b, x.id, x.prompt, 5, { mode: 'ref', res: '480p' })).status, 200); st = await settle(b, x.id); assert.ok(st.result, st.error);
  P = JSON.parse(readLog(log).filter((e) => e.path === '/prompt').pop().body).prompt; const media = JSON.parse(P['4032'].inputs.media_state);
  assert.deepEqual(media.map((m) => m.kind), ['picture', 'picture', 'picture', 'picture', 'picture']); assert.match(P['4035'].inputs.value, /<Picture 1> to <Picture 5> are five frames/); assert.doesNotMatch(P['4035'].inputs.value, /<Video 1>/);
  for (let n = 1; n <= 5; n++) assert.equal(dims(path.join(up, '3dbe-' + x.id + '-key' + n + '.png')).split(',').slice(0, 2).join(','), '864,480');
});
