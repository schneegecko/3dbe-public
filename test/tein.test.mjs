// The Tein adapter against a local stand-in: the REST path, the MCP fallback when REST refuses before a job exists,
// the errors that must NOT fall back, the wait and the finalize. No real Tein call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { standIn } from './helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-tein-')), KEY = 'sk_test_' + 'c0de'.repeat(16), S = { rest: 'ok', mcp: [], gen: null };
const rpc = (id, result) => ({ json: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } } });
const tn = await standIn((c) => {
  if (c.method === 'PUT') return { status: 200, json: {} };
  if (c.headers.authorization !== 'Bearer ' + KEY) return { status: 401, json: { error: { code: 'invalid_api_key', message: 'no' } } };
  if (c.path === '/v1/uploads') { if (S.rest === 'upgated') return { status: 403, json: { error: { code: 'direct_api_not_enabled', message: 'gated' } } }; return { json: { url: tn.url + '/up/' + c.headers['x-filename'] } }; }
  if (c.path === '/v1/generate') { S.gen = c.json; if (S.rest === 'gated') return { status: 403, json: { error: { code: 'direct_api_not_enabled', message: 'gated' } } }; if (S.rest === 'broke') return { status: 402, json: { error: { code: 'insufficient_credits', message: 'no credits' } } }; return { status: 202, json: { id: c.json.finalize ? 'job-fin' : 'job-rest', created_at: '2026-11-19T00:00:00Z' } }; }
  if (c.path === '/v1/jobs/job-rest') return { json: { status: 'succeeded', data: [{ url: tn.url + '/r.mp4' }], usage: { cost: 1.81 }, draft_expires_at: '2026-11-26' } };
  if (c.path === '/v1/jobs/gone') return { status: 404, json: {} };
  if (c.path === '/v1/jobs') return { json: { data: [] } };
  if (c.path === '/mcp') { const m = c.json; if (m.method === 'initialize') return { headers: { 'mcp-session-id': 's1' }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
    const { name, arguments: a } = m.params; S.mcp.push({ name, a });
    if (name === 'upload_asset') return rpc(m.id, a.upload_key ? { url: tn.url + '/mcp-up/' + a.upload_key } : { upload_url: tn.url + '/put/x', upload_key: 'k' + S.mcp.length });
    if (name === 'generate_video') return rpc(m.id, { request_id: 'job-mcp' });
    if (name === 'get_generation_status') return rpc(m.id, { status: 'succeeded', data: [{ url: tn.url + '/r.mp4' }], usage: { cost: 1.8 } }); }
});
process.env.S3DBE_TEST = '1'; process.env.TEIN_API_BASE = tn.url; process.env.TEIN_MCP_BASE = tn.url + '/mcp'; process.env.TEIN_PRICING = '0'; process.env.KEY_STORE = 'plain'; process.env.STREET_POV_CONFIG_DIR = dir; delete process.env.TEIN_API_KEY;
const T = await import('../providers/tein.mjs'), A = T.adapter;
test.after(async () => { await tn.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const vid = path.join(dir, 'blockout.mp4'), img = path.join(dir, 'rider.jpg'); fs.writeFileSync(vid, Buffer.alloc(2048, 1)); fs.writeFileSync(img, Buffer.alloc(512, 2));
const job = () => ({ id: 'd1', prompt: '@Video1 is a coarse-blockout generation reference. @image1 the rider.', secs: 12, frames: false, fit: false, idem: 'street-pov-d1-abc', video: { file: vid, type: 'video/mp4', name: 'blockout-d1.mp4', tag: '@video1' }, images: [{ file: img, type: 'image/jpeg', name: 'rider.jpg', tag: '@image1' }], audios: [] });
const on = { logs: [], status() {}, log(t) { this.logs.push(t); }, paid: async () => {} /* D120: the guard an adapter asks before its paid request; here it lets everything pass */ };
const { Refused } = await import('../providers/outcome.mjs');

test('key: shape is checked, the page only ever gets the last four characters', async () => {
  await assert.rejects(T.setKey('sk_live_short'), /does not look like a Tein API key/); assert.deepEqual(await T.keyStatus(), { set: false });
  assert.equal(await T.setKey(KEY), 'file'); assert.deepEqual(await T.keyStatus(), { set: true, last4: KEY.slice(-4), store: 'file', test: true });
  assert.deepEqual(await A.check(), { ok: true, test: true });
});
test('REST path: upload, generate, the same body as upstream', async () => {
  const rec = await A.submit(job(), on); assert.deepEqual([rec.id, rec.via], ['job-rest', 'rest']);
  assert.deepEqual(S.gen, { model: 'seedance-2-5', prompt: job().prompt, reference_video: [tn.url + '/up/blockout-d1.mp4'], reference_image: [tn.url + '/up/rider.jpg'], draft: true, ratio: '16:9', duration: 12, pass_faces: true, metadata: { draft: 'd1' }, idempotency_key: 'street-pov-d1-abc' });
  const p = await A.poll(rec); assert.deepEqual([p.state, p.url, p.info.cost, p.info.draft_expires_at], ['succeeded', tn.url + '/r.mp4', 1.81, '2026-11-26']);
  assert.equal((await A.poll({ id: 'gone', via: 'rest' })).state, 'missing');
});
test('D136 reference videos: uploaded after the blockout, sent after it, roles by tag, on the REST and on the MCP path', async () => {
  const rv = path.join(dir, 'vio-motion.mp4'), vs = path.join(dir, 'vio-voicesheet.mp4'); fs.writeFileSync(rv, Buffer.alloc(1024, 5)); fs.writeFileSync(vs, Buffer.alloc(1024, 6));
  const j = { ...job(), prompt: '@Video1 is a coarse-blockout generation reference.\n@Video2 is a motion reference of Vio. @Video3 is a speaking reference of Vio.', refVideos: [{ file: rv, type: 'video/mp4', name: 'vio-motion.mp4', tag: '@Video2', role: 'motion' }, { file: vs, type: 'video/mp4', name: 'vio-voicesheet.mp4', tag: '@Video3', role: 'voicesheet' }] }, roles = { '@Video1': 'blockout_coarse', '@Video2': 'motion' };
  await A.submit(j, on); assert.deepEqual(S.gen.reference_video, ['blockout-d1.mp4', 'vio-motion.mp4', 'vio-voicesheet.mp4'].map((n) => tn.url + '/up/' + n)); assert.deepEqual(S.gen.reference_roles, roles);
  S.rest = 'upgated'; S.mcp.length = 0; await A.submit(j, on); S.rest = 'ok'; const g = S.mcp.find((x) => x.name === 'generate_video').a; assert.equal(g.videos.length, 3); assert.deepEqual(g.reference_roles, roles);
  assert.deepEqual(S.mcp.filter((x) => x.name === 'upload_asset' && x.a.filename).map((x) => x.a.filename), ['blockout-d1.mp4', 'vio-motion.mp4', 'vio-voicesheet.mp4', 'rider.jpg']);
  assert.deepEqual(A.limits, { secs: [4, 30], images: 30, videos: 10, videoSecs: 30, audios: 10, audioSecs: 30, promptChars: null });
});
test('REST stops before its generate request (the upload is refused): the MCP path is tried once with the same idempotency key', async () => {   // D120: the fallback only before POST /v1/generate
  S.rest = 'upgated'; S.mcp.length = 0; on.logs.length = 0; const rec = await A.submit(job(), on); assert.deepEqual([rec.id, rec.via, rec.outcome], ['job-mcp', 'mcp', 'accepted']); S.rest = 'ok';
  assert.match(on.logs[0], /REST path stopped before its generate request .* Trying the MCP path/);
  const g = S.mcp.find((x) => x.name === 'generate_video').a; assert.deepEqual({ ...g, videos: g.videos.length, images: g.images.length }, { model: 'seedance-2-5', mode: 'multi_reference', prompt: job().prompt, videos: 1, images: 1, duration: 12, aspect_ratio: '16:9', draft: true, pass_faces: true, idempotency_key: 'street-pov-d1-abc' });
  const p = await A.poll(rec); assert.deepEqual([p.state, p.info.cost], ['succeeded', 1.8]);
});
test('no credits is final: no fallback, the plain message', async () => {
  S.rest = 'broke'; S.mcp.length = 0; await assert.rejects(A.submit(job(), on), (e) => e instanceof Refused && e.code === 'insufficient_credits' && /Not enough credits in the workspace\. Nothing was charged\./.test(e.message)); assert.equal(S.mcp.length, 0); S.rest = 'ok';
});
test('finalize sends only model, finalize, resolution and its own idempotency key', async () => {
  const r = await A.finalize({ id: 'job-rest', via: 'rest' }, '1080p', 'd1', on); assert.deepEqual([r.id, r.via], ['job-fin', 'rest']);
  await assert.rejects(A.finalize({ id: 'job-rest', via: 'rest' }, '1080p', 'd1'), /no guard/, 'D120: no paid request without the guard');
  assert.deepEqual(S.gen, { model: 'seedance-2-5', finalize: 'job-rest', resolution: '1080p', idempotency_key: 'street-pov-d1-1080p-job-rest' });
});

// D120 (ADR 0018 R3): once POST /v1/generate has been sent there is no MCP fallback in that attempt; a workspace without the direct API is remembered
test('D120: a generate request that is refused with "direct API not enabled" is a typed refusal without an MCP call; the next send starts on the MCP path', async () => {
  S.rest = 'gated'; S.mcp.length = 0; await assert.rejects(A.submit(job(), on), (e) => e instanceof Refused && e.code === 'direct_api_not_enabled' && /Send again/.test(e.message)); assert.equal(S.mcp.length, 0, 'no second generate through MCP in the same attempt');
  S.gen = null; const rec = await A.submit(job(), on); assert.deepEqual([rec.id, rec.via], ['job-mcp', 'mcp']); assert.equal(S.gen, null, 'REST was not asked again'); S.rest = 'ok';
});
test('D120: the guard stands directly before the paid request: when it refuses, nothing is generated, and the uploads before it were free', async () => {
  const T2 = await import('../providers/tein.mjs?guard'); S.gen = null; S.mcp.length = 0; let asked = 0;
  await assert.rejects(T2.adapter.submit(job(), { ...on, paid: async () => { asked++; throw new Error('Nothing was sent: the deadline of this attempt has passed.'); } }), /deadline of this attempt/); assert.equal(asked, 1); assert.equal(S.gen, null, 'no generate request'); assert.equal(S.mcp.length, 0, 'and no way around the guard through MCP');
});
