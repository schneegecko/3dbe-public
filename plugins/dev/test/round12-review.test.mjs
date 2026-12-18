// Round 12, second-model review (Codex, 21.11.2026): findings 1 to 7, 9, 10 and 11 (spec docs/specs/spec-comfyui-generate.md D106 to D113).
// One test per finding, written red first. Stand-in ComfyUI only (test/fixtures/fake-comfy.mjs), free ports, drafts in a temporary
// folder (S3DBE_DRAFTS, finding 11), no GPU, nothing paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, ROOT } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), REAL = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-v52-ref-api.json'), WF = 'MiniMax H3 ULTRA V3';
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-r12r-' + n + '-'));
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
function fakeRoot(wf) { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', wf ? JSON.stringify(wf) : fs.readFileSync(MINI)); return r; }
/** a helper with its drafts in a temporary folder, a stand-in ComfyUI address and a fake start folder */
async function setup(t, { wf, env = {} } = {}) { const drafts = tmp('drafts'), log = path.join(tmp('log'), 'f.jsonl'), up = path.join(path.dirname(log), 'up'), root = fakeRoot(wf), port = await freePort();
  const b = await startBridge({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, FAKE_UPLOAD_DIR: up, COMFY_POLL_MS: '150', S3DBE_DRAFTS: drafts, ...env });
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); for (const d of [drafts, root, path.dirname(log)]) fs.rmSync(d, { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root }); return { b, drafts, log, up }; }
async function draft(S) { const { id } = await makeDraft(S.b, { seconds: 5, ref: false }), d = path.join(S.drafts, id); assert.ok(fs.existsSync(d), 'the draft is in the temporary drafts folder');
  const rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')); fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1));
  ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '5', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
function still(kind = 'jpg', size = '854x480', src = 'testsrc2') { const d = tmp('still'), f = path.join(d, 's.' + kind); ff('-f', 'lavfi', '-i', `${src}${src.includes('=') ? ':' : '='}size=${size}:rate=1`, '-frames:v', '1', ...(kind === 'jpg' ? ['-q:v', '2'] : []), f); const b = fs.readFileSync(f); fs.rmSync(d, { recursive: true, force: true }); return b; }
const lookStill = (S, id, buf = still(), type = 'image/jpeg', name = 'look.jpg') => S.b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'Opening', at: 0, type, name, data: buf.toString('base64') });
async function generate(S, id, prompt = 'A silver jet flies low over red rocks at dusk.', local = { mode: 'ref', res: '480p' }) { const q = (await S.b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json;
  await S.b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui', local }); return S.b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await S.b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ }); }
async function settle(S, id, ms = 90000) { const t0 = Date.now(); for (;;) { const s = (await S.b.api(`/api/drafts/${id}`)).json; if (!s.sending && (s.result || s.error)) return s; if (Date.now() - t0 > ms) throw new Error('no end'); await sleep(250); } }
const uploads = (S) => readLog(S.log).filter((e) => e.path === '/upload/image'), prompts = (S) => readLog(S.log).filter((e) => e.path === '/prompt');
const realApi = () => JSON.parse(fs.readFileSync(REAL, 'utf8')).output;
const FILL = { prompt: 'x', seconds: 5, seed: 1, res: '480p', media: [{ kind: 'video', file: 'v' }, { kind: 'picture', file: 'p' }], prefix: 'p', look: true };

// ---------------------------------------------------------------- F1 (high): a reference behind a link or junction never goes up
test('R12-F1: a reference whose refs folder is a junction, or which is a file link, is refused before anything starts; nothing from outside goes up', { timeout: 180000 }, async (t) => {
  const S = await setup(t), outside = tmp('outside'); t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  let x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200);
  for (const f of fs.readdirSync(path.join(x.d, 'refs'))) fs.copyFileSync(path.join(x.d, 'refs', f), path.join(outside, f));
  fs.rmSync(path.join(x.d, 'refs'), { recursive: true, force: true }); fs.symlinkSync(outside, path.join(x.d, 'refs'), 'junction');
  await generate(S, x.id); let s = await settle(S, x.id); assert.match(String(s.error), /link|junction|outside/i, String(s.error)); assert.equal(uploads(S).length, 0, 'nothing went up'); fs.unlinkSync(path.join(x.d, 'refs'));
  x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200); const f = path.join(x.d, 'refs', fs.readdirSync(path.join(x.d, 'refs'))[0]), secret = path.join(outside, 'secret.jpg'); fs.copyFileSync(f, secret); fs.unlinkSync(f);
  try { fs.symlinkSync(secret, f, 'file'); } catch (e) { t.diagnostic('file links need rights on this computer (' + e.code + '); only the junction case ran'); return; }
  await generate(S, x.id); s = await settle(S, x.id); assert.match(String(s.error), /link|junction|outside/i); assert.equal(uploads(S).length, 0);
});

// ---------------------------------------------------------------- F2 (high): no picture is prepared through a gen junction
test('R12-F2: a PNG look still is not shrunk through a gen junction: the send stops with a link error and the file outside stays as it was', { timeout: 180000 }, async (t) => {
  const S = await setup(t), outside = tmp('outside'); t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const x = await draft(S); assert.equal((await lookStill(S, x.id, still('png'), 'image/png', 'look.png')).status, 200);
  fs.writeFileSync(path.join(outside, 'up-scene-opening.jpg'), 'SENTINEL'); fs.symlinkSync(outside, path.join(x.d, 'gen'), 'junction');
  await generate(S, x.id); const s = await settle(S, x.id); fs.unlinkSync(path.join(x.d, 'gen'));
  assert.match(String(s.error), /link|junction/i); assert.equal(fs.readFileSync(path.join(outside, 'up-scene-opening.jpg'), 'utf8'), 'SENTINEL'); assert.deepEqual(fs.readdirSync(outside), ['up-scene-opening.jpg']);
});

// ---------------------------------------------------------------- F3 (medium): uploads of a run go to a folder of their own and never overwrite
test('R12-F3: every run uploads into its own subfolder 3dbe/<random> without overwriting; the media list points there', { timeout: 180000 }, async (t) => {
  const S = await setup(t), subs = [];
  for (let i = 0; i < 2; i++) { const x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200); await generate(S, x.id); const s = await settle(S, x.id); assert.ok(s.result, s.error);
    const U = uploads(S).slice(i * 2); assert.equal(U.length, 2); const sub = U[0].subfolder; assert.match(sub, /^3dbe\/[0-9a-f]{12}$/); assert.ok(U.every((u) => u.subfolder === sub && u.overwrite === 'false'), JSON.stringify(U.map((u) => [u.subfolder, u.overwrite])));
    const media = JSON.parse(JSON.parse(prompts(S).pop().body).prompt['4032'].inputs.media_state); assert.ok(media.every((m) => m.file.startsWith(sub + '/')), JSON.stringify(media)); subs.push(sub); }
  assert.notEqual(subs[0], subs[1], 'two runs, two folders');
});

// ---------------------------------------------------------------- F4 (medium): a changed look still is a new request
test('R12-F4: a second Generate with the same pictures follows the run; with a changed look still it queues a new one', { timeout: 180000 }, async (t) => {
  const S = await setup(t), x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200);
  await generate(S, x.id); assert.ok((await settle(S, x.id)).result); assert.equal(prompts(S).length, 1);
  await generate(S, x.id); assert.ok((await settle(S, x.id)).result); assert.equal(prompts(S).length, 1, 'same request: followed, not queued again');
  const f = path.join(x.d, 'refs', fs.readdirSync(path.join(x.d, 'refs'))[0]); fs.writeFileSync(f, still('jpg', '854x480', 'mandelbrot'));
  await generate(S, x.id); assert.ok((await settle(S, x.id)).result); assert.equal(prompts(S).length, 2, 'another look still: a new run');
});

// ---------------------------------------------------------------- F5 (medium): the whole path is checked, before anything goes up
test('R12-F5: the check also needs the prompt edge 4035 → 4082:4075 and the saved clip depending on 4082:4075 (real V52 conversion)', async () => {
  const { fill } = await import('../providers/comfyrun.mjs'); assert.ok(fill(realApi(), 'ref', FILL));
  for (const bend of [(a) => { a['4082:4075'].inputs.prompt = ['4011', 0]; }, (a) => { a['4064'].inputs.images = ['4029', 0]; a['4064'].inputs.audio = ['4029', 1]; }]) { const a = realApi(); bend(a); assert.throws(() => fill(a, 'ref', FILL), /The workflow has changed/); }
});
test('R12-F5: a broken path stops the run before any upload; duplicate node ids in the workflow are refused before the conversion', { timeout: 180000 }, async (t) => {
  const wf = JSON.parse(fs.readFileSync(MINI, 'utf8')); wf.definitions.subgraphs.find((s) => s.id === 'sub-ref').nodes.find((n) => n.id === 4075).api['ref_images.ref_image_0'] = ['4082:4076', 1];
  const S = await setup(t, { wf }), x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200); await generate(S, x.id); const s = await settle(S, x.id);
  assert.match(String(s.error), /look still would not reach ref_image_0/); assert.equal(uploads(S).length, 0, 'checked before the uploads');
  const { apiPrompt } = await import('../providers/comfyrun.mjs'), d = tmp('wf'); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const dupTop = JSON.parse(fs.readFileSync(MINI, 'utf8')); dupTop.nodes.push({ ...dupTop.nodes.find((n) => n.id === 4035), pos: [60, 410] });
  const dupSub = JSON.parse(fs.readFileSync(MINI, 'utf8')); dupSub.definitions.subgraphs[0].nodes.push({ id: 4075, type: 'MiniMaxH3ReferenceToVideo', mode: 4, api: {} });
  for (const [n, w] of [['top', dupTop], ['sub', dupSub]]) { const f = path.join(d, n + '.json'); fs.writeFileSync(f, JSON.stringify(w)); await assert.rejects(apiPrompt({}, 'ref', f), /twice|duplicate/i, n); }
});

// ---------------------------------------------------------------- F6 (medium): only resolvable tags, structure lines only from the frame
test('R12-F6: References refuses <Video 2>, <Audio N> and a <Picture N> that does not go up; a first-frame line in the draft text does not reach variant appearance', async () => {
  const { h3Frame } = await import('../providers/comfyrun.mjs'), o = { look: 'appearance', pictures: { 1: 1, 2: 2 }, count: 2 };
  assert.ok(h3Frame('ref', 'A jet. <Picture 2> is the pilot. <Video 1> is the path.', o));
  for (const bad of ['A jet as in <Video 2>.', 'A jet. <Picture 3> is the pilot.', 'Her voice is <Audio 1>.']) assert.throws(() => h3Frame('ref', bad, o), /does not go to ComfyUI|not uploaded|cannot/, bad);
  assert.throws(() => h3Frame('ref', 'A jet. <Picture 2> is the pilot.', { pictures: { 1: 1 }, count: 1 }), /Picture 2/, 'also without a look still');
  const f = h3Frame('ref', 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.\nA jet.\nHow the reference pictures align with the target video - Picture 1 aligns with 0.00.', o);
  assert.equal(f.split('\n').filter((l) => /For the target video, at|How the reference pictures align/.test(l)).length, 0, f);
  assert.equal(h3Frame('ref', 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.\nA jet.', { ...o, look: 'first-frame' }).split('\n').filter((l) => /^For the target video/.test(l)).length, 1, 'variant first-frame: exactly the frame\'s own line');
});
test('R12-F6: a References send whose prompt names <Video 2> stops before anything goes up', { timeout: 180000 }, async (t) => {
  const S = await setup(t), x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200);
  await generate(S, x.id, 'A jet. <Video 2> shows the end.'); const s = await settle(S, x.id); assert.match(String(s.error), /Video 2/); assert.equal(uploads(S).length, 0);
});

// ---------------------------------------------------------------- F7 (medium): size, real type and size in pixels again at send time
test('R12-F7: at send time a reference that grew, is no picture, is another format or is larger than 8192 px is refused before ComfyUI starts', { timeout: 240000 }, async (t) => {
  const S = await setup(t), started = () => readLog(S.log).some((e) => e.start);
  const cases = [['too large', Buffer.concat([still(), Buffer.alloc(11e6)]), /10 MB/], ['no picture', Buffer.from('not a picture at all, just text'), /could not be read|not a picture/i], ['other format', still('png'), /format|type/i], ['too wide', still('png', '8400x400', 'color=c=gray'), /8192/]];
  for (const [what, buf, re] of cases) { const x = await draft(S); assert.equal((await lookStill(S, x.id)).status, 200, what); fs.writeFileSync(path.join(x.d, 'refs', fs.readdirSync(path.join(x.d, 'refs'))[0]), buf);
    await generate(S, x.id); const s = await settle(S, x.id); assert.match(String(s.error), re, what + ': ' + s.error); }
  assert.equal(started(), false, 'ComfyUI was never started');
  const x = await draft(S), r = await lookStill(S, x.id, still('png', '8400x400', 'color=c=gray'), 'image/png', 'wide.png'); assert.equal(r.status, 400); assert.match(r.json.error, /8192/, 'and at upload');
});

// ---------------------------------------------------------------- F9 (low): Lucia's portrait plays again after a stop
test('R12-F9: a portrait stopped and started again sets its clip again, also when the group has only one clip', async () => {
  globalThis.document = globalThis.document || { visibilityState: 'visible' }; const card = await import('../../../lucia-card.js?r12f9');
  card.IDLE['test-one'] = { mix: { a: 1 }, clips: [{ name: 'only', group: 'a' }] };
  const attrs = {}, v = { dataset: { who: 'test-one' }, error: null, currentTime: 5, play: () => Promise.resolve(), pause() {}, load() {}, getAttribute: (k) => attrs[k] ?? null, removeAttribute: (k) => { delete attrs[k]; }, set src(x) { attrs.src = x; }, get src() { return attrs.src || ''; } };
  const p = card.portrait(v, false); p.set(true); assert.match(v.getAttribute('src') || '', /only\.webm$/); p.set(false); assert.equal(v.getAttribute('src'), null); p.set(true); assert.match(v.getAttribute('src') || '', /only\.webm$/, 'the clip is set again');
});

// ---------------------------------------------------------------- F10 (low): the label is rendered, the routing is checked against the real conversion
test('R12-F10: the draft page\'s References label comes from the look still: with one "with the look still", without one, or one later than 0.5 s, "experimental"', async () => {
  globalThis.window = globalThis.window || {}; const { refModeLabel } = await import('../../../draft.js?r12f10'), sc = (at) => ({ kind: 'image', role: 'scene', at });
  assert.equal(refModeLabel([sc(0)]), 'References to Video (with the look still)'); assert.equal(refModeLabel([]), 'References to Video (experimental)');
  assert.equal(refModeLabel([sc(1.2)]), 'References to Video (experimental)'); assert.equal(refModeLabel([{ kind: 'image', role: 'character', at: 0 }]), 'References to Video (experimental)');
});
test('R12-F10: on the real V52 conversion the look still reaches ref_image_0 and the blockout ref_video_0; every twisted link is refused', async () => {
  const { fill } = await import('../providers/comfyrun.mjs'), a = fill(realApi(), 'ref', FILL), n = a['4082:4075'].inputs, sp = a[n['ref_images.ref_image_0'][0]];
  assert.equal(sp.class_type, 'MiniMaxH3ReferenceSplitter'); assert.deepEqual(sp.inputs.references, ['4032', 0]); assert.equal(n['ref_images.ref_image_0'][1], 0); assert.equal(n['ref_videos.ref_video_0'][1], 9);
  const twists = [(x) => { [x['4082:4075'].inputs['ref_images.ref_image_0'], x['4082:4075'].inputs['ref_videos.ref_video_0']] = [x['4082:4075'].inputs['ref_videos.ref_video_0'], x['4082:4075'].inputs['ref_images.ref_image_0']]; },
    (x) => { x['4082:4075'].inputs['ref_images.ref_image_0'] = ['4082:4076', 1]; }, (x) => { x['4082:4075'].inputs['ref_videos.ref_video_0'] = ['4082:4076', 10]; }, (x) => { x['4082:4076'].inputs.references = ['3993', 0]; }];
  for (const tw of twists) { const x = realApi(); tw(x); assert.throws(() => fill(x, 'ref', FILL), /look still would not reach/); }
});

// ---------------------------------------------------------------- F11 (low): test drafts stay out of the repository
test('R12-F11: with S3DBE_DRAFTS (tests only) the helper keeps its drafts in that folder, not in the repository\'s drafts/', { timeout: 60000 }, async (t) => {
  const S = await setup(t), { id } = await makeDraft(S.b, { seconds: 5, ref: false });
  assert.ok(fs.existsSync(path.join(S.drafts, id, 'request.json'))); assert.ok(!fs.existsSync(path.join(ROOT, 'drafts', id)));
});
