// Two editions from one core (D148, ADR 0021): the helper without any plugin (S3DBE_NO_PLUGINS=1, the public edition).
// The tests with 3DBE dev loaded are in its repo. The five names come from the public edition's filter, spelled in parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startBridge, makeDraft } from './helpers.mjs';

import { FIVE } from '../tools/public-edition.mjs';
const [HF, TV, , , CF] = FIVE.source.split('|');   // the cloud provider with sign-in, the one with a key, the local one

test('AK2 core alone: Tein and the export package only, Tein is the default, no route of the five answers', async (t) => {
  const b = await startBridge({ S3DBE_NO_PLUGINS: '1' }); t.after(() => b.stop());
  const L = (await b.api('/api/providers')).json;
  assert.deepEqual(L.providers.map((p) => p.id), ['tein', 'export']);
  assert.equal(L.default, 'tein');
  assert.equal((await b.api('/api/info')).json.defaultProvider, 'tein');
  assert.doesNotMatch(JSON.stringify(L), FIVE, 'the provider list names none of the five');
  for (const [m, p] of [['POST', `/api/providers/${TV}/key`], ['DELETE', `/api/providers/${TV}/key`], ['POST', `/api/providers/${HF}/connect`], ['GET', '/api/local-platforms'], ['PUT', `/api/local-platforms/${CF}ui`], ['GET', `/oauth/${HF}/callback?code=x&state=y`]]) {
    const r = await b.api(p, m, m === 'GET' ? undefined : {}); assert.equal(r.status, 404, m + ' ' + p);
  }
});

test('AK2 core alone: the pages, scripts and styles the editor loads and the helper\'s answers name none of the five (exceptions only from tools/public-allow.txt)', async (t) => {
  const ROOT = path.resolve(import.meta.dirname, '..');
  const allow = fs.readFileSync(path.join(ROOT, 'tools', 'public-allow.txt'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split(' | ').map((s) => s.trim()));
  for (const a of allow) assert.equal(a.length, 3, 'file | text | reason: ' + a.join(' | '));
  const hits = [];
  for (const f of fs.readdirSync(ROOT).filter((f) => /\.(js|html|css)$/.test(f))) {
    let s = fs.readFileSync(path.join(ROOT, f), 'utf8'); for (const [af, txt] of allow) if (af === f) s = s.split(txt).join('');
    s.split(/\r?\n/).forEach((l, i) => { if (FIVE.test(l)) hits.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 100)); });
  }
  const b = await startBridge({ S3DBE_NO_PLUGINS: '1' }); t.after(() => b.stop());
  for (const p of ['/api/info', '/api/providers', '/api/cast-tags']) { const r = await b.api(p); assert.equal(r.status, 200, p); if (FIVE.test(JSON.stringify(r.json))) hits.push(p + ' ' + JSON.stringify(r.json).match(new RegExp('.{0,40}' + FIVE.source + '.{0,40}', 'i'))[0]); }
  assert.deepEqual((await b.api('/api/info')).json.pluginUi, [], 'no plugin module to load');
  assert.deepEqual(hits, []);
});

test('AK7 core alone: a draft approved for a pro provider opens and is refused as "needs 3DBE dev" before any network call', async (t) => {
  const b = await startBridge({ S3DBE_NO_PLUGINS: '1' }); t.after(() => b.stop());
  const { id } = await makeDraft(b);
  const d = path.join(b.drafts, id), ap = { prompt: 'x', provider: HF, look: 'neutral', seconds: 12 };
  fs.writeFileSync(path.join(d, 'approved.json'), JSON.stringify(ap));
  fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'hf-old-1', via: 'mcp', provider: HF, created_at: '2026-11-20T10:00:00Z' }));
  const st = await b.api(`/api/drafts/${id}`); assert.equal(st.status, 200, 'the draft opens');
  assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  const r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send' });
  assert.equal(r.status, 400); assert.match(r.json.error, /needs 3DBE dev/); assert.match(r.json.error, /Nothing was sent/);
  assert.doesNotMatch(b.log(), /uncaught|TypeError/i, 'the helper did not crash');
  // AK10 #6: finalize says the same, not a generic "provider this editor does not know"
  const f = await b.api(`/api/drafts/${id}/finalize`, 'POST', { confirm: 'finalize', resolution: '1080p' });
  assert.equal(f.status, 400); assert.match(f.json.error, /needs 3DBE dev/); assert.match(f.json.error, /Nothing was sent/);
  // AK10 #6: the library card keeps the recorded provider, it does not call the draft a Tein draft
  const card = (await b.api(`/api/drafts/${id}/card`)).json; assert.equal(card.provider, HF); assert.doesNotMatch(String(card.providerLabel), /^Tein$/); assert.match(String(card.providerLabel), /needs 3DBE dev/);
});

test('AK10 #7: a plugin provider whose auth() throws does not take the provider list down; Tein and the export package stay', async (t) => {
  const os = await import('node:os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-authplug-')), P = path.join(dir, 'zz');
  const core = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'package.json'), 'utf8')).version;
  fs.mkdirSync(P); fs.writeFileSync(path.join(P, 'plugin.json'), JSON.stringify({ id: 'zz', name: 'ZZ', version: '1.0.0', coreRange: core }));
  fs.writeFileSync(path.join(P, 'plugin.mjs'), `export function register(core) { core.addProvider({ id: 'zz-video', label: 'ZZ', mode: 'export', limits: { secs: [4, 15] }, draft: { resolution: '480p' }, finalizeTo: [], tags: { video: () => '@Video1', image: (n) => '@Image' + n, audio: (n) => '@Audio' + n },
    auth: async () => { throw new Error('token store unreadable key-SECRET-123'); }, check: async () => ({ ok: false }), price: async () => ({ amount: null }), buildRequest: () => ({}) }, { order: 50 }); }`);
  const b = await startBridge({ S3DBE_NO_PLUGINS: '', S3DBE_PLUGIN_DIRS: P }); t.after(async () => { await b.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const r = await b.api('/api/providers'); assert.equal(r.status, 200, JSON.stringify(r.json));
  const ids = r.json.providers.map((p) => p.id); for (const id of ['tein', 'zz-video', 'export']) assert.ok(ids.includes(id), id + ' is listed: ' + ids.join(', '));   // plugins/dev of this checkout may be listed as well
  const z = r.json.providers.find((p) => p.id === 'zz-video'); assert.equal(z.auth.set, false); assert.match(z.auth.error, /ZZ could not read its sign-in state/);
  assert.doesNotMatch(JSON.stringify(r.json), /SECRET/, 'the thrown text is not handed to the page');
});

test('a plugin whose core range does not fit: the helper starts alone and says why', async (t) => {
  const os = await import('node:os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-oldplug-')), P = path.join(dir, 'old');
  fs.mkdirSync(P); fs.writeFileSync(path.join(P, 'plugin.json'), JSON.stringify({ id: 'old', name: 'Old', version: '0.1.0', coreRange: '>=9.0.0 <10.0.0' })); fs.writeFileSync(path.join(P, 'plugin.mjs'), 'export function register() { throw new Error("must not run"); }');
  const b = await startBridge({ S3DBE_NO_PLUGINS: '', S3DBE_PLUGIN_DIRS: P }); t.after(async () => { await b.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  assert.match(b.log(), /Old 0\.1\.0 needs core >=9\.0\.0 <10\.0\.0, started without it/);
  assert.equal((await b.api('/api/providers')).status, 200);
});
