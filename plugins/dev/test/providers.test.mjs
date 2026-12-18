// Unit tests of the provider layer: order and default, tag spelling, limits, price maths, request shapes. No network.
process.env.TEIN_NETWORK = '0'; process.env.TEIN_PRICING = '0'; process.env.KEY_STORE = 'plain';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
process.env.STREET_POV_CONFIG_DIR = path.join(os.tmpdir(), 's3dbe-unit-' + process.pid);
process.env.TOPVIEW_CRED_FILE = path.join(os.tmpdir(), 's3dbe-unit-none.json'); process.env.TOPVIEW_UID = ''; process.env.TOPVIEW_API_KEY = ''; process.env.TEIN_API_KEY = '';
const { PROVIDERS, DEFAULT_PROVIDER, providerOf, providerOfJob, translateTags, checkLimits, money, describe } = await import('../../../providers/index.mjs');
await (await import('../../../test/helpers.mjs')).loadDev();   // ADR 0021: the pro providers come from the plugin
const { billedSeconds, BOARD } = await import('../../../providers/tein.mjs');

const job = (over = {}) => ({ id: 'd1', prompt: '@Video1 is a coarse-blockout generation reference. @image1 the rider, @image2 the street. @audio1 is the voice.', secs: 12, seconds: 12, refSecs: 12, frames: false, fit: false, idem: 'k', audioSecs: 0,
  video: { file: 'x', type: 'video/mp4', name: 'blockout-d1.mp4', label: 'blockout.mp4', ph: 'blockout.mp4 (rendered at send time)', tag: '@video1' },
  images: [{ file: 'a', type: 'image/jpeg', name: 'rider.jpg', label: 'refs/rider.jpg', ph: 'refs/rider.jpg', tag: '@image1' }], audios: [], ...over });

test('the list order is Higgsfield, Topview, Tein, Magnific, OpenArt and Higgsfield is the default', async () => {
  assert.deepEqual(PROVIDERS.map((p) => p.id), ['higgsfield', 'topview', 'tein', 'comfyui', 'magnific', 'openart', 'export']);   // round 11 (D82): ComfyUI, mode 'local'; ADR 0021: the core's export package last
  assert.deepEqual(PROVIDERS.filter((p) => p.mode === 'export').map((p) => p.id), ['openart', 'export']);   // D118: Magnific sends, OpenArt is signed in but still export only
  assert.deepEqual(PROVIDERS.filter((p) => p.mode === 'local').map((p) => p.id), ['comfyui']);
  assert.equal((await import('../../../providers/index.mjs')).DEFAULT_PROVIDER, 'higgsfield');   // ADR 0021: a live binding, set when the plugin registered
  assert.deepEqual(PROVIDERS.filter((p) => p.mode === 'api').map((p) => p.id), ['higgsfield', 'topview', 'tein', 'magnific']);
});
test('a draft made before the fork belongs to Tein', () => { assert.equal(providerOfJob({ id: 'x', via: 'rest' }).id, 'tein'); assert.equal(providerOfJob({ provider: 'topview' }).id, 'topview'); assert.equal(providerOf('nope'), null); });

test('tags are spelled the way each provider expects them', () => {
  const src = 'This is a blockout video (@video1). @Video1 leads, @image1 and @image12, voice @audio2. mail@example.com stays.';
  assert.equal(translateTags(src, providerOf('higgsfield')), 'This is a blockout video (@Video1). @Video1 leads, @Image1 and @Image12, voice @Audio2. mail@example.com stays.');
  assert.equal(translateTags(src, providerOf('topview')), 'This is a blockout video (<<<Video1>>>). <<<Video1>>> leads, <<<Image1>>> and <<<Image12>>>, voice @audio2. mail@example.com stays.');
  assert.equal(translateTags(src, providerOf('magnific')), translateTags(src, providerOf('higgsfield')));
  assert.equal(providerOf('tein').tags.native, true);   // Tein gets the prompt exactly as written
});

test('limits are checked per provider before anything is sent', () => {
  assert.deepEqual(checkLimits(providerOf('higgsfield'), job()), []);
  assert.match(checkLimits(providerOf('higgsfield'), job({ secs: 31 }))[0], /4 to 30 s/);
  assert.match(checkLimits(providerOf('tein'), job({ secs: 3 }))[0], /4 to 30 s/);
  assert.match(checkLimits(providerOf('higgsfield'), job({ refSecs: 30.5 }))[0], /at most 30 s/);
  assert.match(checkLimits(providerOf('topview'), job({ audios: [{ tag: '@audio1' }] }))[0], /no sound references/);
  assert.match(checkLimits(providerOf('topview'), job({ prompt: 'x'.repeat(5001) }))[0], /5001 characters/);
  assert.match(checkLimits(providerOf('tein'), job({ images: Array(31).fill({}) }))[0], /up to 30 reference pictures/);
  assert.match(checkLimits(providerOf('tein'), job({ audios: [{}], audioSecs: 31 }))[0], /up to 30 s/);
});

test('prices come in the unit of the provider, with their source', async () => {
  const t = await providerOf('tein').price({ secs: 12, refSecs: 12, frames: false, plan: 'Starter' });
  assert.equal(t.unit, 'USD'); assert.equal(t.billedSeconds, 24); assert.equal(t.amount, +(BOARD.draft480.Starter * 24).toFixed(2)); assert.equal(t.live, false); assert.match(t.source, /Last known Tein price/); assert.equal(money(t), '$1.81');
  const tf = await providerOf('tein').price({ secs: 30, refSecs: 30, plan: 'Scale', kind: 'finalize', resolution: '1080p' }); assert.equal(tf.amount, +(BOARD.finalize1080.Scale * 60).toFixed(2));
  const h = await providerOf('higgsfield').price({ secs: 12 }); assert.deepEqual([h.amount, h.unit, h.live], [36, 'credits', false]); assert.match(h.source, /Not read live/); assert.equal(money(h), '36 credits');
  const hf = await providerOf('higgsfield').price({ secs: 12, kind: 'finalize', resolution: '1080p' }); assert.equal(hf.amount, 192);
  const tv = await providerOf('topview').price({ secs: 12 }); assert.deepEqual([tv.amount, tv.unit, tv.live], [8.16, 'credits', false]); assert.match(tv.source, /measured/);
  const tvf = await providerOf('topview').price({ secs: 12, kind: 'finalize' }); assert.equal(tvf.amount, null);
  const m = await providerOf('magnific').price({ secs: 12, refSecs: 12 }); assert.deepEqual([m.amount, m.unit, m.live], [2880, 'credits', false]); assert.match(m.source, /Not read live: saved rate \(with the blockout video 120 credits per billed second/); assert.equal(money(m), '2880 credits');   // D118
  const o = await providerOf('openart').price({ secs: 12 }); assert.equal(money(o), null); assert.match(o.source, /Not sent from the editor/);
});

test('each provider builds its own request and never shows a secret', () => {
  const hp = providerOf('higgsfield'), hj = job({ prompt: translateTags(job().prompt, hp) }), h = hp.buildRequest(hj);
  assert.equal(h.mcp.tool, 'generate_video'); assert.deepEqual(h.mcp.arguments.params.medias.map((m) => m.role), ['video_references', 'image_references']);
  assert.deepEqual({ ...h.mcp.arguments.params, medias: 0, prompt: 0 }, { model: 'seedance_2_5', mode: 'omni_reference', prompt: 0, duration: 12, aspect_ratio: '16:9', draft: true, count: 1, medias: 0 });
  assert.match(h.auth, /No API key, no dollar balance/);
  const tp = providerOf('topview'), tj = job({ prompt: translateTags(job().prompt, tp) }), t = tp.buildRequest(tj);
  assert.equal(t.rest.url, 'https://api.topview.ai/v1/common_task/omni_reference/task/submit');
  assert.deepEqual({ ...t.rest.body, prompt: 0 }, { model: 'Seedance 2.5', prompt: 0, inputImages: [{ fileId: '<file id of the upload of refs/rider.jpg>', name: 'Image1' }], inputVideos: [{ fileId: '<file id of the upload of blockout.mp4 (rendered at send time)>', name: 'Video1' }], aspectRatio: '16:9', resolution: 480, duration: 12, generatingCount: 1 });
  assert.match(t.rest.body.prompt, /<<<Video1>>> is a coarse-blockout/); assert.match(t.rest.headers.authorization, /REDACTED/);
  const te = providerOf('tein').buildRequest(job());
  assert.deepEqual(Object.keys(te.rest.body), ['model', 'prompt', 'reference_video', 'reference_roles', 'reference_image', 'draft', 'ratio', 'duration', 'pass_faces', 'metadata', 'idempotency_key']);
  assert.equal(te.rest.body.prompt, job().prompt); assert.match(te.rest.headers.authorization, /REDACTED/);
  const m = providerOf('openart').buildRequest(job()); assert.equal(m.manual.references.video, 'blockout.mp4'); assert.match(m.manual.order, /exactly this order/);
  const gp = providerOf('magnific'), g = gp.buildRequest(job({ prompt: translateTags(job().prompt, gp) }));   // D118
  assert.equal(g.mcp.tool, 'video_generate'); assert.deepEqual({ ...g.mcp.arguments, prompt: 0, references: g.mcp.arguments.references.map((r) => r.type) }, { slug: 'bytedance-seedance-pro-2.5', prompt: 0, duration: 12, aspectRatio: '16:9', resolution: 'Draft', promptMode: 'manual', references: ['video', 'image'] });
  assert.match(g.mcp.arguments.prompt, /@Video1 is a coarse-blockout.*@Image1 the rider/); assert.match(g.auth, /No API key/);
});
test('without a sign-in the adapters say so and never fall back to another balance', async () => {
  assert.equal((await providerOf('higgsfield').auth()).set, false); assert.equal((await providerOf('topview').auth()).set, false); assert.equal((await providerOf('tein').auth()).set, false);
  for (const id of ['magnific', 'openart']) assert.deepEqual([(await providerOf(id).auth()).set, (await providerOf(id).auth()).kind], [false, 'oauth'], id);   // D118
  await assert.rejects(providerOf('magnific').submit(job(), { status() {}, log() {}, paid: async () => {} /* D120: the guard an adapter asks before its paid request; here it lets everything pass */ }), /network is switched off|not connected/); await assert.rejects(providerOf('magnific').finalize({ id: 'c' }, '1080p'), /cannot be finalized from the editor yet/);
  const on = { status() {}, log() {}, paid: async () => {} /* D120: the guard an adapter asks before its paid request; here it lets everything pass */ };
  for (const id of ['higgsfield', 'topview', 'tein', 'magnific']) await assert.rejects(providerOf(id).submit(job(), { status() {}, log() {} }), /no guard|No API key|not connected|network is switched off/, id + ': no paid request without the guard (D120)');
  await assert.rejects(providerOf('higgsfield').submit(job({ video: null, images: [] }), on), /network is switched off|not connected/);
  await assert.rejects(providerOf('topview').submit(job({ audios: [{}] }), on), /no sound references/);
  await assert.rejects(providerOf('topview').finalize({ id: 't' }, '1080p'), /cannot finalize/);
});
