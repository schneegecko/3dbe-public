// Unit tests of the provider layer: order and default, tag spelling, limits, price maths, request shapes. No network.
process.env.TEIN_NETWORK = '0'; process.env.TEIN_PRICING = '0'; process.env.KEY_STORE = 'plain';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
process.env.STREET_POV_CONFIG_DIR = path.join(os.tmpdir(), 's3dbe-unit-' + process.pid);
Object.assign(process.env, (await import('./helpers.mjs')).noKeys(os.tmpdir()), { TEIN_API_KEY: '' });
const { PROVIDERS, DEFAULT_PROVIDER, providerOf, providerOfJob, translateTags, checkLimits, money, describe } = await import('../providers/index.mjs');
const { billedSeconds, BOARD } = await import('../providers/tein.mjs');

const job = (over = {}) => ({ id: 'd1', prompt: '@Video1 is a coarse-blockout generation reference. @image1 the rider, @image2 the street. @audio1 is the voice.', secs: 12, seconds: 12, refSecs: 12, frames: false, fit: false, idem: 'k', audioSecs: 0,
  video: { file: 'x', type: 'video/mp4', name: 'blockout-d1.mp4', label: 'blockout.mp4', ph: 'blockout.mp4 (rendered at send time)', tag: '@video1' },
  images: [{ file: 'a', type: 'image/jpeg', name: 'rider.jpg', label: 'refs/rider.jpg', ph: 'refs/rider.jpg', tag: '@image1' }], audios: [], ...over });

test('every provider has the whole interface', () => {
  for (const p of PROVIDERS) { for (const f of ['auth', 'check', 'price', 'buildRequest']) assert.equal(typeof p[f], 'function', p.id + '.' + f); if (p.mode === 'api') for (const f of ['submit', 'poll', 'finalize']) assert.equal(typeof p[f], 'function', p.id + '.' + f);
    const d = describe(p); assert.ok(d.limits.secs.length === 2 && d.draft.resolution === '480p'); assert.ok(Array.isArray(p.finalizeTo) && Array.isArray(d.finalize), p.id + ' lists what it can finalize to'); assert.ok(!JSON.stringify(d).match(/sk_|token/i)); }
});



test('Tein bills the reference seconds too, a picture reference only the output', () => { assert.equal(billedSeconds(30, 30, false), 60); assert.equal(billedSeconds(4.25, 4, false), 8.3); assert.equal(billedSeconds(0, 12, true), 12); });

