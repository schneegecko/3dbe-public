// D158 (Masterprompt 1 AK11 to AK17, Masterprompt 4 AK7 and AK15): the model choice per provider, proven against a stand-in for Tein.
// The list, a HappyWan run (its own MCP path, references in words, no REST generate), the model in the manifest hash (a model changed
// after the approval or the price is refused before anything is uploaded or paid), an unknown model, and a HappyWan job that has no
// finalize. Nothing here talks to a real provider. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft } from './helpers.mjs';
import { modelOf, modelsOf, modelName, listModels, checkLimits, translateTags, viewOf } from '../providers/index.mjs';
import { adapter as tein } from '../providers/tein.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night past @image1.';
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(250); } }

/** Tein's REST and MCP, enough for a HappyWan run: uploads and generate_video at /mcp, the job running */
async function teinStandIn(t) {
  const S = { rest: [], mcp: [] }, rpc = (id, r) => ({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(r) }] } });
  const srv = http.createServer(async (req, res) => { const ch = []; for await (const x of req) ch.push(x); let j = null; try { j = JSON.parse(Buffer.concat(ch).toString('utf8')); } catch (e) {}
    const out = (code, body, h = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(body)); }, p = req.url.split('?')[0];
    if (req.method === 'PUT') return out(200, {});
    if (p === '/v1/generate') { S.rest.push(j); return out(202, { id: 'rest-1' }); }
    if (p.startsWith('/v1/jobs')) return out(200, { status: 'running', data: [] });
    if (p === '/mcp') { const m = j || {}; if (m.method === 'initialize') return out(200, { jsonrpc: '2.0', id: m.id, result: {} }, { 'mcp-session-id': 's1' }); if (m.method === 'notifications/initialized') return out(202, {});
      const { name, arguments: a } = m.params || {}; S.mcp.push({ name, a });
      if (name === 'upload_asset') return out(200, rpc(m.id, a.upload_key ? { url: 'http://' + req.headers.host + '/asset/' + a.upload_key } : { upload_url: 'http://' + req.headers.host + '/put', upload_key: 'k' + S.mcp.length }));
      if (name === 'generate_video') return out(200, rpc(m.id, { request_id: 'hw-job-1' }));
      return out(200, rpc(m.id, { status: 'running' })); }
    out(404, {}); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = 'http://127.0.0.1:' + srv.address().port;
  t.after(() => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok); }));
  S.env = { TEIN_API_BASE: url, TEIN_MCP_BASE: url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S;
}
async function fixedDraft(b, seconds = 8) { const { id } = await makeDraft(b, { seconds, ref: true }), d = path.join(b.drafts, id), rq = readJ(path.join(d, 'request.json'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', String(seconds), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0); return { id, d }; }
const stateOf = async (b, id) => (await b.api(`/api/drafts/${id}`)).json;
const quote = async (b, id, model) => (await b.api(`/api/drafts/${id}/quote?provider=tein&plan=Starter${model ? '&model=' + model : ''}`)).json;
const approve = (b, id, more = {}) => b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt: P, provider: 'tein', plan: 'Starter', ...more });
const sendIt = async (b, id, q) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval: (await stateOf(b, id)).approvalHash });
const on = async (b) => { await b.api('/api/sending', 'POST', { on: true }); return b; };

test('D158 the contract: every model names id, label, family, takesVideoRef, maxSecs, resolutions and tested; Seedance 2.5 stays the default', () => {
  const L = listModels(tein);
  assert.deepEqual(L.map((m) => m.id), ['seedance-2-5', 'happywan-standard', 'happywan-prime']);
  for (const m of L) { for (const k of ['id', 'label', 'family', 'maxSecs', 'resolutions', 'source']) assert.ok(m[k], m.id + ' ' + k); assert.equal(typeof m.takesVideoRef, 'boolean'); assert.ok('tested' in m); }
  assert.ok(L[0].default && L[0].tested, 'Seedance 2.5 on Tein: default and tested'); assert.ok(L.slice(1).every((m) => !m.tested && m.finalize === false && m.takesVideoRef && m.family === 'happywan'));
  assert.equal(modelOf(tein, 'Seedance 2.5'), modelsOf(tein)[0], 'an approval made before D158 names the default by its label'); assert.equal(modelOf(tein, undefined), modelsOf(tein)[0]); assert.equal(modelOf(tein, 'kling'), null);
  assert.equal(modelName(tein, modelsOf(tein)[0]), 'Seedance 2.5', 'the manifest keeps the old label of the default, so old approvals keep their hash'); assert.equal(modelName(tein, modelOf(tein, 'happywan-prime')), 'happywan-prime');
  const bare = { mode: 'api', limits: { secs: [4, 30] }, draft: { resolution: '480p' }, finalizeTo: [] };   // an adapter without a list (Topview, OpenArt)
  assert.equal(modelsOf(bare), modelsOf(bare), 'one fallback list per adapter (Codex review)'); assert.equal(modelName(bare, modelOf(bare, undefined)), 'Seedance 2.5'); assert.equal(modelName(bare, modelOf(bare, 'Seedance 2.5')), 'Seedance 2.5', 'its old approvals keep their hash');
  const hw = viewOf(tein, modelOf(tein, 'happywan-standard'));
  assert.equal(translateTags('@Video1 is the camera, @image2 the rider, @audio1 the rain.', hw), 'video 1 is the camera, image 2 the rider, audio 1 the rain.', 'HappyWan names references in words');
  const job = (secs, extra = {}) => ({ secs, refSecs: secs, blockSecs: secs, video: {}, images: [], audios: [], refVideos: [], prompt: 'x', ...extra });
  assert.deepEqual(checkLimits(tein, job(40, { model: 'happywan-standard' })).filter((x) => /take must be/.test(x)), [], 'HappyWan takes 40 s');
  assert.match(checkLimits(tein, job(40, { model: 'seedance-2-5' })).join(), /4 to 30 s for Seedance 2\.5/);
});

test('D158 price: HappyWan bills output plus blockout seconds at its 480p rate of the plan; it has no finalize', async () => {
  const q = await tein.price({ secs: 12, refSecs: 12, frames: false, plan: 'Starter', model: 'happywan-standard' });
  assert.equal(q.unit, 'USD'); assert.equal(q.billedSeconds, 24); assert.ok(q.amount > 0.5 && q.amount < 1.5, String(q.amount)); assert.match(q.source, /HappyWan Standard 480p .* output plus reference video seconds/);
  assert.equal((await tein.price({ secs: 4, refSecs: 4.04, model: 'happywan-standard' })).billedSeconds, 8.1, 'rounded up, never down (Codex review)');
  const p = await tein.price({ secs: 12, refSecs: 12, plan: 'Scale', model: 'happywan-prime' }); assert.equal(p.plan, 'Scale'); assert.ok(p.amount > q.amount * 0.9, 'Prime costs more per second');
  const f = await tein.price({ secs: 12, refSecs: 12, kind: 'finalize', model: 'happywan-standard' }); assert.equal(f.amount, null); assert.match(f.source, /no finalize/);
  await assert.rejects(tein.finalize({ id: 'x', via: 'mcp@happywan-standard' }, '1080p', 'd', { paid: async () => { throw new Error('the guard must not be reached'); } }), /no finalize at Tein/);
});

test('D158 a HappyWan run on Tein: its own MCP path, mode multi_reference, the blockout in videos, references in words, never REST', { timeout: 120000 }, async (t) => {
  const T = await teinStandIn(t), b = await on(await startBridge(T.env)); t.after(() => b.stop());
  const L = (await b.api('/api/providers')).json.providers.find((p) => p.id === 'tein').models; assert.deepEqual(L.map((m) => m.id), ['seedance-2-5', 'happywan-standard', 'happywan-prime'], 'the page reads the list');
  const { id, d } = await fixedDraft(b);
  assert.equal((await approve(b, id, { model: 'happywan-standard' })).status, 200);
  const q = await quote(b, id, 'happywan-standard'); assert.deepEqual(q.problems || [], []); assert.equal(q.billedSeconds, 16); assert.match(q.source, /HappyWan Standard/);
  const r = await sendIt(b, id, q); assert.equal(r.status, 200, JSON.stringify(r.json));
  await until(() => T.mcp.some((c) => c.name === 'generate_video'));
  const g = T.mcp.find((c) => c.name === 'generate_video').a;
  assert.equal(g.mode, 'multi_reference'); assert.equal(g.duration, 8); assert.equal(g.resolution, '480p'); assert.equal(g.videos.length, 1); assert.equal(g.images.length, 1);
  assert.match(g.prompt, /^video 1 is a coarse-blockout/); assert.match(g.prompt, /past image 1\./); assert.doesNotMatch(g.prompt, /@/, 'no @ tags for HappyWan');
  assert.equal(T.rest.length, 0, 'no REST generate'); assert.equal(T.mcp.filter((c) => c.name === 'generate_video').length, 1, 'one paid request');
  const job = await until(() => readJ(path.join(d, 'job.json'))); assert.equal(job.via, 'mcp@happywan-standard'); assert.equal(job.id, 'hw-job-1');
  const man = readJ(path.join(d, 'attempts', job.attempt, 'manifest.json')); assert.equal(man.manifest.model, 'happywan-standard', 'the model is in the manifest of the attempt');
});

test('D158 the model is in the manifest hash: a model changed after the approval or after the price is refused, nothing uploaded or paid', { timeout: 120000 }, async (t) => {
  const T = await teinStandIn(t), b = await on(await startBridge(T.env)); t.after(() => b.stop());
  // approved for Seedance 2.5, the price read for HappyWan
  let { id } = await fixedDraft(b); assert.equal((await approve(b, id, { model: 'Seedance 2.5' })).status, 200);
  let r = await sendIt(b, id, await quote(b, id, 'happywan-standard')); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /the model|approved again|changed after it was approved/);
  // approved for HappyWan, the price read for the default (the page always names the model)
  ({ id } = await fixedDraft(b)); assert.equal((await approve(b, id, { model: 'happywan-standard' })).status, 200);
  r = await sendIt(b, id, await quote(b, id, 'seedance-2-5')); assert.equal(r.status, 409, JSON.stringify(r.json));
  // price and approval for HappyWan, then approved again for Prime: the price does not cover it
  ({ id } = await fixedDraft(b)); await approve(b, id, { model: 'happywan-standard' }); const q = await quote(b, id, 'happywan-standard');
  await approve(b, id, { model: 'happywan-prime' }); r = await sendIt(b, id, q); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /differs now in: .*the model/);
  await sleep(500); assert.equal(T.mcp.filter((c) => c.name === 'upload_asset' || c.name === 'generate_video').length, 0, 'nothing uploaded, nothing paid'); assert.equal(T.rest.length, 0);
  // a model the provider does not offer is not approved
  ({ id } = await fixedDraft(b)); r = await approve(b, id, { model: 'kling-v4' }); assert.equal(r.status, 400); assert.match(r.json.error, /does not offer that model/);
});

test('D158 the draft page has one model field per provider; the default goes out by its old label, every other model by its id', () => {
  const s = fs.readFileSync(new URL('../draft.js', import.meta.url), 'utf8');
  assert.match(s, /<select id="dModelSel"/); assert.match(s, /<span>Model<\/span><b>\$\{esc\(\(modelNow\(p\) \|\| \{\}\)\.label \|\| 'Seedance 2\.5'\)\}/, 'the confirmation names the chosen model (Codex review)'); assert.match(s, /' \(untested\)'/); assert.match(s, /'camera from blockout not used'/);
  assert.match(s, /model: LO \? 'MiniMax H3' : modelSent\(p\)/); assert.match(s, /return !m \|\| m\.default \? 'Seedance 2\.5' : m\.id;/); assert.match(s, /\$\{modelQ\(want\)\}/); assert.match(s, /return m && x\.mode !== 'local' \? '&model=' \+ encodeURIComponent\(m\.id\) : ''; \};/, 'the price always names the model');
});
