// Round 11 (spec docs/specs/spec-comfyui-generate.md, D82 to D91, AK100 to AK110, ADR 0015): ComfyUI generates locally through
// MiniMax H3. 3DBE starts ComfyUI from a saved start folder when nothing answers, turns the ULTRA V3 workflow into an API
// prompt with ComfyUI's own frontend, fills in the draft, runs it and stores the clip; "Stop ComfyUI" ends only its own process.
// No real ComfyUI here: test/fixtures/fake-comfy.mjs stands in (started by the helper as if it were python.exe, or by the test
// as Christian's own ComfyUI), on free ports. Never 5811/5812/8190, never a paid provider. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn, refJpeg, ROOT, ORIGIN } from '../../../test/helpers.mjs';

const FAKE = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'fake-comfy.mjs'), MINI = path.join(ROOT, 'plugins', 'dev', 'test', 'fixtures', 'comfy-mini-workflow.json'), WF = 'MiniMax H3 ULTRA V3';
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-r11-' + n + '-'));
/** a start folder in the V52 layout, with empty python.exe and main.py and the mini workflow where ULTRA V3 lives */
function fakeRoot(layout = 'v52') { const r = tmp('root'), put = (rel, body = '') => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), body); };
  if (layout === 'v52') { put('ComfyUI/venv/Scripts/python.exe'); put('ComfyUI/main.py'); put('ComfyUI/user/default/workflows/MINIMAX_H3_ULTRA_WORKFLOW-V3.json', fs.readFileSync(MINI)); }
  if (layout === 'venv') { put('venv/Scripts/python.exe'); put('main.py'); }
  if (layout === 'portable') { put('python_embeded/python.exe'); put('ComfyUI/main.py'); }
  return r; }
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const portFree = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); ok(false); }); s.on('error', () => ok(true)); });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
function blockoutFile(dir) { const f = path.join(dir, 'blockout-fixed.mp4'), r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '1', '-pix_fmt', 'yuv420p', f]); if (r.status !== 0) throw new Error('ffmpeg is needed'); }
/** a 5 s draft with a fixed blockout (no render) */
async function localDraft(b) { const { id, state } = await makeDraft(b, { seconds: 5, ref: false }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); blockoutFile(d); return { id, d, prompt: state.prompt }; }
async function generate(b, id, prompt, local) {
  const q = (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json; assert.equal(q.amount, 0, JSON.stringify(q)); assert.deepEqual(q.problems, []);
  await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui', local });
  return b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: (await b.api(`/api/drafts/${id}/quote?provider=comfyui`)).json.quoteId /* D120 round 4 (F11): the receipt of a local run is compared in full, so the price is asked for the approved run */ }); }
async function settle(b, id, ms = 90000) { const t0 = Date.now(); for (;;) { const s = (await b.api(`/api/drafts/${id}`)).json; if (!s.sending && (s.result || s.error)) return s; if (Date.now() - t0 > ms) throw new Error('no end: ' + JSON.stringify(s.status)); await sleep(300); } }
const env = (log, more = {}) => ({ TEIN_NETWORK: '1', S3DBE_TEST: '1', S3DBE_COMFY_FAKE: FAKE, FAKE_COMFY_LOG: log, COMFY_POLL_MS: '150', ...more });

// ---------------------------------------------------------------- AK101: the start folder rule
test('start folder (AK101): absolute local folder with a known layout only; UNC, "..", shell characters, a missing python.exe are refused', async () => {
  const { normRoot } = await import('../providers/comfyui.mjs');
  const v52 = fakeRoot('v52'), venv = fakeRoot('venv'), port = fakeRoot('portable'), empty = tmp('empty');
  try {
    let r = normRoot(v52); assert.ok(!r.error, JSON.stringify(r)); assert.equal(path.basename(r.layout.exe), 'python.exe'); assert.equal(r.layout.cwd, fs.realpathSync.native(path.join(v52, 'ComfyUI')));
    r = normRoot(venv); assert.ok(!r.error, JSON.stringify(r)); assert.equal(r.layout.cwd, fs.realpathSync.native(venv));
    r = normRoot(port); assert.ok(!r.error, JSON.stringify(r)); assert.match(r.layout.exe, /python_embeded/);
    const no = (v, re) => { const x = normRoot(v); assert.ok(x.error && !x.root, String(v) + ' ' + JSON.stringify(x)); if (re) assert.match(x.error, re, String(v)); };
    no('', /folder/); no(null); no('relative\\folder', /full path|drive/); no('\\\\server\\share\\ComfyUI', /network|UNC|drive/); no('//server/share', /network|UNC|drive/);
    no(v52 + '\\..\\' + path.basename(v52), /\.\./); no('C:\\a&b', /character/); no('C:\\a"b', /character/); no('C:\\a;b', /character/); no('C:\\a%PATH%', /character/); no('C:\\a|b', /character/); no('C:\\a\nb', /character/);
    no(path.join(empty, 'nope'), /does not exist/); no(empty, /python\.exe|main\.py/); no('C:\\' + 'a'.repeat(300), /long/);
  } finally { for (const d of [v52, venv, port, empty]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('the start command (ADR 0015): fixed arguments, only the port varies, spawned without a shell; no batch file, no exec', async () => {
  const { startArgs } = await import('../providers/comfyui.mjs');
  const M = 'H:\\sd\\Comfy_UI_V52\\ComfyUI\\main.py'; assert.deepEqual(startArgs(8190, M), ['-s', M, '--windows-standalone-build', '--use-sage-attention', '--listen', '127.0.0.1', '--port', '8190', '--reserve-vram', '6']);   // round 11c: 6 GB by default
  assert.deepEqual(startArgs(8190, M, 2.5).slice(-2), ['--reserve-vram', '2.5']); for (const bad of ['6; calc', '6 --x', -1, 17, NaN, '1e1', '', null, 6.25]) assert.throws(() => startArgs(8190, M, bad), /reserve/, 'reserve ' + String(bad));
  for (const bad of ['8190; calc', -1, 0, 70000, '8190 --x', 1.5]) assert.throws(() => startArgs(bad, M), /port/, String(bad)); assert.throws(() => startArgs(8190, 'main.py'), /main.py/, 'the script only by its absolute path (review F2)');
  const src = fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'providers', 'comfyui.mjs'), 'utf8') + fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'providers', 'comfyrun.mjs'), 'utf8');
  assert.match(src, /shell: false/); assert.doesNotMatch(src, /(^|[^.\w])exec(Sync)?\(|execSync|shell: true|\.bat['"]|--auto-launch['"]/);   // child_process exec, not RegExp.prototype.exec
  for (const m of src.matchAll(/spawn\(([^;]*?)\)/g)) assert.match(m[1], /shell: false/, 'every spawn says shell: false: ' + m[1].slice(0, 120));
});

test('routes (AK101, invariant): start folder, start and stop only from the editor page, never Lucia; a refused folder is not saved', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop); const r0 = fakeRoot('v52'); t.after(() => fs.rmSync(r0, { recursive: true, force: true }));
  for (const [method, pathname] of [['PUT', '/api/local-platforms/comfyui'], ['POST', '/api/local-platforms/comfyui/start'], ['POST', '/api/local-platforms/comfyui/stop']]) {
    const none = await fetch(b.base + pathname, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: 'http://127.0.0.1:1', workflow: WF, root: r0 }) }); assert.equal(none.status, 403, pathname);
    const lucia = await b.api(pathname, method, { root: r0 }, { 'x-lucia-token': 'x' }); assert.equal(lucia.status, 403, 'Lucia ' + pathname); }
  assert.ok(!fs.existsSync(path.join(b.cfg, 'local-platforms.json')));
  for (const root of ['\\\\nas\\comfy', 'C:\\x&calc', path.join(r0, 'missing')]) { const s = await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:8190', workflow: WF, root }); assert.equal(s.status, 400, root); }
  assert.ok(!fs.existsSync(path.join(b.cfg, 'local-platforms.json')), 'nothing saved for a refused folder');
  const g = (await b.api('/api/local-platforms')).json.comfyui; assert.equal(g.workflow, WF, 'ULTRA V3 is the default now'); assert.ok(g.workflows.includes('MiniMax H3 Character Swap v1.1'), 'the round-10 entry stays');
  const ok = (await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:8190', workflow: WF, root: r0 })).json.comfyui; assert.equal(ok.root, fs.realpathSync.native(r0)); assert.equal(ok.saved, true);
  const file = JSON.parse(fs.readFileSync(path.join(b.cfg, 'local-platforms.json'), 'utf8')); assert.equal(file.comfyui.roots[os.hostname().toLowerCase()], fs.realpathSync.native(r0), 'per computer');
});

// ---------------------------------------------------------------- AK104: workflow -> modes, AK105: inputs, AK106: output names
test('modes per group (AK104): the FAST branch of the mode on, speed-up and PATCH SAGE bypassed, manual size and image size muted, all else as saved', async () => {
  const { planModes } = await import('../providers/comfyrun.mjs'), wf = JSON.parse(fs.readFileSync(MINI, 'utf8'));
  const ref = planModes(wf, 'ref'); assert.equal(ref[4035], 0); assert.equal(ref[4082], 0); assert.equal(ref[4039], 4, 'Spectrum speed-up off (fails on V52)'); assert.equal(ref[4045], 4); assert.equal(ref[4038], 2); assert.equal(ref[4033], 2); assert.equal(ref[4011], undefined); assert.equal(ref[1983], undefined); assert.equal(ref[10], undefined);
  const i2v = planModes(wf, 'i2v'); assert.equal(i2v[4011], 0); assert.equal(i2v[4012], 0); assert.equal(i2v[3988], 4); assert.equal(i2v[3994], 4); assert.equal(i2v[3990], 2); assert.equal(i2v[4035], undefined);
  assert.throws(() => planModes({ ...wf, groups: wf.groups.filter((g) => g.title !== 'FASTF SPEEDUP') }, 'ref'), /FASTF SPEEDUP/); assert.throws(() => planModes(wf, 'txt'), /mode/);
});

test('inputs (AK105): prompt, seconds, seed, 480p / 720p, media list, file prefix; a missing or changed node is a clear error; PATCH SAGE in the prompt is refused', async () => {
  const { fill, h3Frames, toH3Tags } = await import('../providers/comfyrun.mjs');
  assert.deepEqual([h3Frames(5), h3Frames(10), h3Frames(15), h3Frames(3)], [124, 243, 362, 73]);
  assert.equal(toH3Tags('@Video1 then @image2 and @audio1, @video1'), '<Video 1> then <Picture 2> and <Audio 1>, <Video 1>');
  const api = () => ({ 4035: { class_type: 'PrimitiveStringMultiline', inputs: { value: '' } }, 4036: { class_type: 'PrimitiveFloat', inputs: { value: 10 } }, 4030: { class_type: 'RandomNoise', inputs: { noise_seed: 1 } }, 4029: { class_type: 'ResolutionSelector', inputs: { aspect_ratio: 'x', megapixels: 0.9 } }, 4072: { class_type: 'ResolutionSelector', inputs: { aspect_ratio: 'x', megapixels: 1.2 } }, 4032: { class_type: 'MiniMaxH3MediaLoader', inputs: { media_state: '[]', 'Open loader…': null } }, 4064: { class_type: 'VHS_VideoCombine', inputs: { filename_prefix: 'MiMx' } }, 4041: { class_type: 'VHS_VideoCombine', inputs: { filename_prefix: 'MiMx' } }, '4082:4075': { class_type: 'MiniMaxH3ReferenceToVideo', inputs: {} } });
  const media = [{ kind: 'video', file: '3dbe/blockout.mp4 [input]', has_audio: false, enabled: true }];
  let a = fill(api(), 'ref', { prompt: 'hello <Video 1>', seconds: 5, seed: 1234, res: '480p', aspect: '16:9 (Widescreen)', media, prefix: '3dbe/d1-ref' });
  assert.equal(a[4035].inputs.value, 'hello <Video 1>'); assert.equal(a[4036].inputs.value, 5); assert.equal(a[4030].inputs.noise_seed, 1234); assert.deepEqual([a[4029].inputs.megapixels, a[4072].inputs.megapixels, a[4072].inputs.aspect_ratio], [0.4, 0.4, '16:9 (Widescreen)']);
  assert.deepEqual(JSON.parse(a[4032].inputs.media_state), media); assert.ok(!('Open loader…' in a[4032].inputs), 'the loader\'s button fields are dropped'); assert.equal(a[4064].inputs.filename_prefix, '3dbe/d1-ref'); assert.equal(a[4041].inputs.filename_prefix, '3dbe/d1-ref-preview');
  a = fill(api(), 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '720p', aspect: '16:9 (Widescreen)', media, prefix: '3dbe/d1-ref' }); assert.equal(a[4072].inputs.megapixels, 0.9);
  const gone = api(); delete gone[4035]; assert.throws(() => fill(gone, 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '480p', media, prefix: 'p' }), /node 4035 \(prompt\) is missing/);
  const changed = api(); changed[4030].class_type = 'KSampler'; assert.throws(() => fill(changed, 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '480p', media, prefix: 'p' }), /node 4030 \(seed\).*RandomNoise/);
  const sage = { ...api(), 4045: { class_type: 'PathchSageAttentionKJ', inputs: {} } }; assert.throws(() => fill(sage, 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '480p', media, prefix: 'p' }), /Sage attention/);
  assert.throws(() => fill(api(), 'ref', { prompt: 'x', seconds: 5, seed: 1, res: '1080p', media, prefix: 'p' }), /480p or 720p/);
});

test('output names (AK106): only a plain .mp4 name in the subfolder 3dbe of output; "..", paths, other endings and subfolders are refused', async () => {
  const { pickOutput } = await import('../providers/comfyrun.mjs');
  const h = (o) => ({ status: { status_str: 'success', completed: true }, outputs: { 4064: { gifs: [o] } } });
  assert.deepEqual(pickOutput(h({ filename: 'd1-ref_00001-audio.mp4', subfolder: '3dbe', type: 'output', format: 'video/h264-mp4' }), '4064'), { filename: 'd1-ref_00001-audio.mp4', subfolder: '3dbe', type: 'output' });
  for (const bad of [{ filename: '../x.mp4' }, { filename: '..\\x.mp4' }, { filename: 'C:\\Windows\\x.mp4' }, { filename: '/etc/x.mp4' }, { filename: 'x.exe' }, { filename: 'x.mp4.bat' }, { filename: 'x.mp4', subfolder: '../3dbe' }, { filename: 'x.mp4', subfolder: 'other' }, { filename: 'x.mp4', type: 'temp' }, { filename: 'a/b.mp4' }])
    assert.throws(() => pickOutput(h({ filename: 'x.mp4', subfolder: '3dbe', type: 'output', format: 'video/h264-mp4', ...bad }), '4064'), /does not accept/, JSON.stringify(bad));
  assert.throws(() => pickOutput({ status: { status_str: 'success' }, outputs: {} }, '4064'), /no video/);
});

// ---------------------------------------------------------------- AK102, AK105, AK106, AK103: the whole way with a stand-in ComfyUI
test('generate (AK102, AK105, AK106, AK103): starts its own ComfyUI with the fixed command, converts in the blocked browser, uploads, runs, stores the clip; Stop ends it', { timeout: 240000 }, async (t) => {
  const log = path.join(tmp('log'), 'fake.jsonl'), up = path.join(path.dirname(log), 'uploads'), root = fakeRoot('v52'), port = await freePort(), b = await startBridge(env(log, { FAKE_UPLOAD_DIR: up }));
  t.after(async () => { await b.api('/api/local-platforms/comfyui/stop', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(path.dirname(log), { recursive: true, force: true }); });
  assert.equal((await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root })).status, 200);
  const pv = (await b.api('/api/providers')).json.providers.find((x) => x.id === 'comfyui'); assert.ok(pv, 'ComfyUI is a provider now'); assert.equal(pv.mode, 'local'); assert.equal(pv.label, 'ComfyUI · H3 · local'); assert.equal(pv.auth.set, true);
  const { id, d, prompt } = await localDraft(b);
  // paid sending stays off: the local run does not need it, but it needs confirm and a fresh receipt
  assert.equal((await b.api('/api/sending')).json.on, false);
  await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 5, look: 'sketch', prompt, provider: 'comfyui', local: { mode: 'ref', res: '480p' } });
  const nq = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'comfyui', quote: 'nope' }); assert.equal(nq.status, 400); assert.match(nq.json.error, /price was not confirmed/);
  assert.equal((await b.api(`/api/drafts/${id}/send`, 'POST', { provider: 'comfyui' })).status, 400, 'confirm is needed');
  const s1 = await generate(b, id, prompt, { mode: 'ref', res: '480p' }); assert.equal(s1.status, 200, JSON.stringify(s1.json));
  let st = await settle(b, id); assert.ok(st.result, 'result: ' + st.error);
  assert.match(fs.readFileSync(path.join(d, 'result.mp4'), 'utf8'), /^FAKE-MP4-/); const job = JSON.parse(fs.readFileSync(path.join(d, 'job.json'), 'utf8'));
  assert.deepEqual([job.provider, job.cost, job.mode, job.resolution, job.comfy, job.frames], ['comfyui', 0, 'ref', '480p', 'ours', 124]); assert.ok(Number.isInteger(job.seed));
  const L = readLog(log), start = L.find((x) => x.start);
  assert.deepEqual(start.argv, ['-s', fs.realpathSync.native(path.join(root, 'ComfyUI', 'main.py')), '--windows-standalone-build', '--use-sage-attention', '--listen', '127.0.0.1', '--port', String(port), '--reserve-vram', '6']);
  assert.equal(path.resolve(start.cwd), fs.realpathSync.native(path.join(root, 'ComfyUI'))); assert.deepEqual(start.env, { PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True,garbage_collection_threshold:0.8', NVIDIA_TF32_OVERRIDE: '1', CUDA_MODULE_LOADING: 'LAZY' });
  assert.ok(!L.some((x) => x.path && x.path.startsWith('/api/settings')), 'the browser could not write ComfyUI settings'); assert.ok(L.filter((x) => x.method && x.method !== 'GET').every((x) => ['/upload/image', '/prompt', '/free'].includes(x.path)), 'only upload, prompt and free were posted');
  { const fr = L.filter((x) => x.path === '/free'); assert.equal(fr.length, 1, 'our own ComfyUI is told to free its memory after the run (round 11c)'); assert.deepEqual(JSON.parse(fr[0].body), { unload_models: true, free_memory: true }); }
  { const os2 = await import('node:os'); assert.equal(os2.getPriority(start.pid), os2.constants.priority.PRIORITY_NORMAL, 'started at normal priority (D105, was below normal in round 11c)'); }
  const pr = JSON.parse(L.find((x) => x.path === '/prompt').body); assert.ok(pr.client_id && pr.client_id.length >= 16); const P = pr.prompt;
  assert.ok(P[4035].inputs.value.length > 100, 'the draft prompt'); assert.doesNotMatch(P[4035].inputs.value, /@Video1/); assert.equal(P[4036].inputs.value, 124 / 24, 'round 11d: 124 frames on the H3 grid'); assert.equal(P[4030].inputs.noise_seed, job.seed); assert.deepEqual([P[4029].inputs.megapixels, P[4072].inputs.megapixels], [0.4, 0.4]);
  const media = JSON.parse(P[4032].inputs.media_state); assert.equal(media[0].kind, 'video'); assert.match(media[0].file, /^3dbe\/[0-9a-f]{12}\/[\w.-]+\.mp4 \[input\]$/);   // review F3 (D109): every run uploads into its own folder assert.ok(!Object.values(P).some((n) => n.class_type === 'PathchSageAttentionKJ'), 'PATCH SAGE off'); assert.ok(!P[4011], 'only the chosen branch');
  const dims = (f) => { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]); return String(r.stdout).trim(); };
  assert.equal(dims(path.join(up, '3dbe-' + id + '-blockout.mp4')), '432,240', 'round 11d: the reference video arrives at half the 480p target size, not 1280x720 (round 11b)');
  assert.ok(fs.readdirSync(b.cfg).includes('comfyui-api'), 'the converted prompt is cached'); assert.equal(fs.readdirSync(path.join(b.cfg, 'comfyui-api')).length, 1);
  const card = (await b.api(`/api/drafts/${id}/card`)).json; assert.deepEqual([card.providerLabel, card.cost, card.resolution, card.status], ['ComfyUI · H3 · local', 0, 'Draft 480p', 'ready']);
  // Image to Video at 720p: the first frame of the blockout goes up as a picture; ComfyUI is already running (ours), not started twice
  assert.equal((await b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'Opening', at: 0, type: 'image/jpeg', name: 'look.jpg', data: refJpeg() })).status, 200, 'round 11d: I2V needs a look still');
  const s2 = await generate(b, id, prompt, { mode: 'i2v', res: '720p' }); assert.equal(s2.status, 200, JSON.stringify(s2.json)); st = await settle(b, id); assert.ok(st.result, 'i2v: ' + st.error);
  const L2 = readLog(log); assert.equal(L2.filter((x) => x.start).length, 1, 'one start only'); const P2 = JSON.parse(L2.filter((x) => x.path === '/prompt').pop().body).prompt;
  assert.equal(JSON.parse(P2[3993].inputs.media_state)[0].kind, 'picture'); assert.equal(P2[4000].inputs.megapixels, 0.9); assert.ok(!P2[4035]);
  assert.ok(L2.some((x) => x.path === '/upload/image' && /-start\.png$/.test(x.filename || '')), 'a start frame was uploaded'); assert.equal(dims(path.join(up, '3dbe-' + id + '-start.png')), '1280,736', 'the start image arrives at the 720p target size (round 11b)');
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'job.json'), 'utf8')).resolution, '720p'); assert.equal((await b.api(`/api/drafts/${id}/card`)).json.resolution, 'Draft 720p');
  // state and Stop: ours, so it may be stopped; afterwards the port is free
  const g = (await b.api('/api/local-platforms')).json.comfyui; assert.equal(g.process.state, 'ours');
  const stop = await b.api('/api/local-platforms/comfyui/stop', 'POST', {}); assert.equal(stop.status, 200, JSON.stringify(stop.json)); assert.equal(stop.json.stopped, true);
  for (let i = 0; i < 50 && !(await portFree(port)); i++) await sleep(100); assert.ok(await portFree(port), 'port free after Stop');
  assert.ok(!fs.existsSync(path.join(b.cfg, 'comfyui-process.json')), 'the record is gone');
});

test('a ComfyUI started by you (AK102, AK103): used, marked "yours", never stopped; a record whose PID now has another start is refused too; a port with something else stops the run', { timeout: 180000 }, async (t) => {
  const log = path.join(tmp('log'), 'fake.jsonl'), root = fakeRoot('v52'), port = await freePort();
  const mine = spawn(process.execPath, [FAKE, '--port', String(port)], { env: { ...process.env, FAKE_COMFY_LOG: log, FAKE_COMFY_MODE: 'hang' }, stdio: 'ignore', shell: false });
  const other = await standIn(() => ({ status: 404, json: { detail: 'Not Found' } }));
  const b = await startBridge(env(log));
  t.after(async () => { try { mine.kill(); } catch (e) {} await other.close(); await b.stop(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(path.dirname(log), { recursive: true, force: true }); });
  for (let i = 0; i < 50 && (await portFree(port)); i++) await sleep(100);
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  assert.equal((await b.api('/api/local-platforms')).json.comfyui.process.state, 'yours');
  let r = await b.api('/api/local-platforms/comfyui/stop', 'POST', {}); assert.equal(r.status, 409); assert.match(r.json.error, /not started by 3DBE/); assert.ok(alive(mine.pid), 'still running');
  // a stale record (this PID, but another start time) is refused as well
  fs.writeFileSync(path.join(b.cfg, 'comfyui-process.json'), JSON.stringify({ pid: mine.pid, started: '2001-01-01T00:00:00.000Z', exe: process.execPath, port, root, host: os.hostname().toLowerCase() }));
  r = await b.api('/api/local-platforms/comfyui/stop', 'POST', {}); assert.equal(r.status, 409); assert.ok(alive(mine.pid), 'a reused PID is not touched');
  fs.rmSync(path.join(b.cfg, 'comfyui-process.json'), { force: true });
  // generating with it: no start, the run is queued; Cancel interrupts only our prompt id
  const { id } = await localDraft(b), prompt = (await b.api(`/api/drafts/${id}`)).json.prompt; assert.equal((await generate(b, id, prompt, { mode: 'ref', res: '480p' })).status, 200);
  let job = null; for (let i = 0; i < 300 && !(job && job.id); i++) { await sleep(200); job = (await b.api(`/api/drafts/${id}`)).json.job; }
  assert.ok(job && job.id, 'the prompt id is kept at once'); assert.equal(job.comfy, 'yours'); assert.equal(readLog(log).filter((x) => x.start && x.argv.includes('--use-sage-attention')).length, 0, 'not started by the helper');
  assert.equal((await fetch(b.base + `/api/drafts/${id}/cancel`, { method: 'POST' })).status, 403, 'cancel only from the page');
  r = await b.api(`/api/drafts/${id}/cancel`, 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.json));
  const st = await settle(b, id); assert.ok(!st.result); assert.match(st.error, /cancel/i);
  const ints = readLog(log).filter((x) => x.path === '/interrupt'); assert.equal(ints.length, 1); assert.equal(JSON.parse(ints[0].body).prompt_id, job.id);
  assert.ok(alive(mine.pid), 'your ComfyUI keeps running after the run'); await sleep(500); assert.equal(readLog(log).filter((x) => x.path === '/free').length, 0, 'a ComfyUI you started never gets /free (round 11c)');
  // a port that answers, but not like ComfyUI: nothing is started, a clear error
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: other.url, workflow: WF, root });
  const n0 = readLog(log).filter((x) => x.start).length;
  assert.equal((await generate(b, id, prompt, { mode: 'ref', res: '480p' })).status, 200); const st2 = await settle(b, id); assert.match(st2.error, /answers, but not like ComfyUI/); assert.equal(readLog(log).filter((x) => x.start).length, n0, 'nothing started');
});

test('a failed start and a failed run (spec error texts): the log tail without the user profile, no result file, the own process stopped', { timeout: 120000 }, async (t) => {
  const log = path.join(tmp('log'), 'fake.jsonl'), root = fakeRoot('v52'), port = await freePort(), b = await startBridge(env(log, { FAKE_COMFY_MODE: 'die' }));
  t.after(async () => { await b.stop(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(path.dirname(log), { recursive: true, force: true }); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: `http://127.0.0.1:${port}`, workflow: WF, root });
  const { id, d, prompt } = await localDraft(b); assert.equal((await generate(b, id, prompt, { mode: 'ref', res: '480p' })).status, 200);
  const st = await settle(b, id); assert.match(st.error, /stopped while starting/); assert.match(st.error, /Traceback/); assert.doesNotMatch(st.error, /someone/); assert.ok(!fs.existsSync(path.join(d, 'result.mp4')));
  assert.ok(fs.existsSync(path.join(b.cfg, 'comfyui.log')), 'the log lives in the config folder'); assert.ok(!fs.existsSync(path.join(b.cfg, 'comfyui-process.json')));
});

test('settings page and draft page (AK107): LOCAL has the start folder, Start and Stop; the draft page lists ComfyUI with mode, size and the free local line, no paid switch', () => {
  const pu = fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'platforms-ui.js'), 'utf8'), dj = fs.readFileSync(path.join(ROOT, 'draft.js'), 'utf8');
  for (const s of ['pfCfRoot', 'pfCfVram', 'pfCfStart', 'pfCfStop', 'Stop ComfyUI', 'Start ComfyUI', 'started by 3DBE', 'started by you']) assert.ok(pu.includes(s), s);
  assert.doesNotMatch(pu, /nothing is generated through ComfyUI yet/);
  assert.doesNotMatch(dj, /coming next, set up in Settings/); assert.match(fs.readFileSync(path.join(ROOT, 'plugins', 'dev', 'plugin.mjs'), 'utf8'), /comfyRun\.adapter\.ui = \{ name: 'ComfyUI', model: 'MiniMax H3'/, 'ADR 0021: the draft page names the local run from the plugin'); for (const s of ['dLocMode', 'dLocRes', 'Local · free · uses this computer\'s GPU', " + ' starting…'", " + ' not set up'", " + ' ready'", 'Confirm and generate', '// fork (D8']) assert.ok(dj.includes(s), s);
});
