// The Higgsfield adapter against a local stand-in for Higgsfield's MCP server: the sign-in (client registration, PKCE,
// token exchange, refresh), the price, the uploads, the draft, the wait and the finalize. No real Higgsfield call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { standIn } from '../../../test/helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-hf-')), S = { expireOnce: false, tools: [], puts: [], status: 'in_progress', verifierOk: null, challenge: null };
const rpc = (id, result) => ({ status: 200, json: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } } });
const hf = await standIn(async (c) => {
  if (c.path === '/.well-known/oauth-authorization-server') return { json: { authorization_endpoint: hf.url + '/oauth2/authorize', token_endpoint: hf.url + '/oauth2/token', registration_endpoint: hf.url + '/oauth2/register' } };
  if (c.path === '/oauth2/register') return { status: 201, json: { client_id: 'client-1' } };
  if (c.path === '/oauth2/token') { const f = new URLSearchParams(c.text); if (S.tokenGate) await S.tokenGate;   // round 10 (M4): a token answer held back
    if (f.get('grant_type') === 'authorization_code') { S.verifierOk = crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') === S.challenge && f.get('code') === 'the-code' && f.get('client_id') === 'client-1'; return S.verifierOk ? { json: { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600 } } : { status: 400, json: { error: 'invalid_grant' } }; }
    if (f.get('grant_type') === 'refresh_token' && f.get('refresh_token') === 'rt-1') return { json: { access_token: 'at-2', expires_in: 3600 } };
    return { status: 400, json: { error: 'invalid_grant' } }; }
  if (c.path === '/mcp') { const tok = (c.headers.authorization || '').replace('Bearer ', ''); if (!tok) return { status: 401, json: {} };
    if (S.expireOnce && tok === 'at-1') { S.expireOnce = false; return { status: 401, json: {} }; }
    const m = c.json; if (m.method === 'initialize') return { status: 200, headers: { 'mcp-session-id': 'ses-' + tok }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
    const { name, arguments: a } = m.params; S.tools.push({ name, a, tok });
    if (name === 'balance') return rpc(m.id, { credits: 1634.92, subscription_plan_type: 'creator' });
    if (name === 'estimate_video_cost') { if (S.noEstimate) return { status: 200, json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ message: 'no estimate' }) }] } } };   // D136: each reference video after the blockout costs 25 credits here
      const c = a.params.draft_job_id ? 144 : 3 * a.params.duration + 25 * Math.max(0, (a.params.medias || []).filter((x) => x.role === 'video_references').length - 1); return rpc(m.id, { cost: { credits: c, credits_exact: c } }); }
    if (name === 'media_upload') { const id = 'media-' + (S.tools.filter((t) => t.name === 'media_upload').length); return rpc(m.id, { uploads: [{ upload_url: hf.url + '/put/' + id, media_id: id, method: 'PUT', content_type: a.content_type }] }); }
    if (name === 'media_confirm') return rpc(m.id, { ok: true });
    if (name === 'generate_video') return rpc(m.id, { job_ids: [a.params.draft_job_id ? 'job-final' : 'job-draft'] });
    if (name === 'jobs_wait') return rpc(m.id, { all_terminal: S.status !== 'in_progress', jobs: [{ index: 0, job_id: a.jobs[0].job_id, status: S.status, ...(S.status === 'completed' ? { url: hf.url + '/result.mp4' } : {}), ...(S.status === 'nsfw' ? { error: 'Blocked by moderation.' } : {}) }] });
    return { status: 200, json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ message: 'unknown tool' }) }] } } }; }
  if (c.method === 'PUT' && c.path.startsWith('/put/')) { S.puts.push({ path: c.path, bytes: c.bytes, type: c.headers['content-type'], inm: c.headers['if-none-match'], ua: c.headers['user-agent'] }); return { status: 200, json: {} }; }
});
process.env.S3DBE_TEST = '1'; process.env.HIGGSFIELD_MCP_BASE = hf.url; process.env.KEY_STORE = 'plain'; process.env.STREET_POV_CONFIG_DIR = dir;
const H = await import('../providers/higgsfield.mjs'), A = H.adapter, REDIRECT = 'http://127.0.0.1:5999/oauth/higgsfield/callback';
test.after(async () => { await hf.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const vid = path.join(dir, 'blockout.mp4'), img = path.join(dir, 'rider.jpg'); fs.writeFileSync(vid, Buffer.alloc(2048, 1)); fs.writeFileSync(img, Buffer.alloc(512, 2));
const job = () => ({ id: 'd1', prompt: '@Video1 is the blockout. @Image1 the rider.', secs: 12, frames: false, fit: false, idem: 'k', video: { file: vid, type: 'video/mp4', name: 'blockout-d1.mp4', tag: '@Video1' }, images: [{ file: img, type: 'image/jpeg', name: 'rider.jpg', tag: '@image1' }], audios: [] });
const on = { steps: [], status(s, t) { this.steps.push(t); }, log() {}, paid: async () => {} /* D120: the guard an adapter asks before its paid request; here it lets everything pass */ };

test('not connected: nothing is sent and nothing falls back to another balance', async () => {
  assert.equal((await A.auth()).set, false); await assert.rejects(A.submit(job(), on), /Higgsfield is not connected/);
  assert.equal(S.tools.length, 0); assert.equal((await A.check()).ok, false);
});
test('sign-in: registration, PKCE, state, token exchange', async () => {
  const { url } = await H.connectStart(REDIRECT), u = new URL(url); S.challenge = u.searchParams.get('code_challenge');
  assert.equal(u.origin + u.pathname, hf.url + '/oauth2/authorize'); assert.deepEqual([u.searchParams.get('client_id'), u.searchParams.get('redirect_uri'), u.searchParams.get('code_challenge_method'), u.searchParams.get('response_type')], ['client-1', REDIRECT, 'S256', 'code']); assert.equal(u.searchParams.get('resource'), hf.url + '/mcp');
  const reg = hf.calls.find((c) => c.path === '/oauth2/register').json; assert.deepEqual(reg.redirect_uris, [REDIRECT]); assert.equal(reg.token_endpoint_auth_method, 'none');
  await assert.rejects(H.connectFinish('the-code', 'wrong-state'), /not valid any more/);
  await H.connectFinish('the-code', u.searchParams.get('state')); assert.equal(S.verifierOk, true);
  await assert.rejects(H.connectFinish('the-code', u.searchParams.get('state')), /not valid any more/);   // a state works once
  const a = await A.auth(); assert.equal(a.set, true); assert.ok(!JSON.stringify(a).includes('at-1'), 'the token is never handed to the page');
  assert.equal(hf.calls.filter((c) => c.path === '/oauth2/register').length, 1); await H.connectStart(REDIRECT); assert.equal(hf.calls.filter((c) => c.path === '/oauth2/register').length, 1, 'the registered client is reused');
});
test('check reads the plan credits; the price is read live in credits', async () => {
  assert.deepEqual(await A.check(), { ok: true, balance: 1634.92, plan: 'creator' });
  const p = await A.price({ secs: 12 }); assert.deepEqual([p.amount, p.unit, p.live], [36, 'credits', true]); assert.match(p.source, /estimate_video_cost, read live/);
  assert.deepEqual(S.tools.at(-1).a.params, { model: 'seedance_2_5', mode: 'omni_reference', draft: true, duration: 12, aspect_ratio: '16:9' });
});
test('a draft: uploads, confirm, generate with the blockout as video reference', async () => {
  S.tools.length = 0; on.steps.length = 0; const rec = await A.submit(job(), on); assert.deepEqual([rec.id, rec.via], ['job-draft', 'mcp']);
  assert.deepEqual(S.tools.map((t) => t.name), ['media_upload', 'media_confirm', 'media_upload', 'media_confirm', 'generate_video']);
  assert.deepEqual(S.puts.map((p) => [p.bytes, p.type, p.inm]), [[2048, 'video/mp4', '*'], [512, 'image/jpeg', '*']]); assert.match(S.puts[0].ua, /curl/);
  assert.deepEqual(S.tools[1].a, { type: 'video', media_id: 'media-1' });
  assert.deepEqual(S.tools.at(-1).a.params, { model: 'seedance_2_5', mode: 'omni_reference', prompt: '@Video1 is the blockout. @Image1 the rider.', duration: 12, aspect_ratio: '16:9', draft: true, count: 1, medias: [{ role: 'video_references', value: 'media-1' }, { role: 'image_references', value: 'media-2' }] });
  assert.deepEqual(on.steps, ['Uploading the blockout to Higgsfield', 'Uploading @image1 to Higgsfield', 'Starting the Seedance 2.5 draft']);
});
test('waiting, a result, a blocked job', async () => {
  S.status = 'in_progress'; assert.equal((await A.poll({ id: 'job-draft' })).state, 'running');
  S.status = 'completed'; const ok = await A.poll({ id: 'job-draft' }); assert.deepEqual([ok.state, ok.url], ['succeeded', hf.url + '/result.mp4']);
  S.status = 'nsfw'; const bad = await A.poll({ id: 'job-draft' }); assert.deepEqual([bad.state, bad.error], ['failed', 'Blocked by moderation.']);
});
// D136 (ADR 0020): Higgsfield names the price of reference videos only once they are uploaded. The adapter asks again after the uploads, for exactly the
// request that follows, and stops before the paid request when that is more than the page showed.
test('D136 reference videos: the blockout is the first video; a send that would cost more than the page showed stops before the paid request', async () => {
  const rv = path.join(dir, 'vio-motion.mp4'); fs.writeFileSync(rv, Buffer.alloc(1024, 5)); let paid = 0; const on2 = { steps: [], status(s, t) { this.steps.push(t); }, log() {}, paid: async () => { paid++; } };
  const withRef = (over = {}) => ({ ...job(), prompt: '@Video1 is the blockout. @Video2 is a motion reference of Vio.', refVideos: [{ file: rv, type: 'video/mp4', name: 'vio-motion.mp4', label: 'refs/vio-motion.mp4', ph: 'refs/vio-motion.mp4', tag: '@Video2', role: 'motion' }], manifestHash: 'hash-1', ...over });
  const tool = (n) => S.tools.filter((t) => t.name === n);
  assert.equal((await A.price({ secs: 12, manifestHash: 'hash-1' })).amount, 36, 'before any upload the quote knows only the seconds');
  S.tools.length = 0; S.puts.length = 0; await assert.rejects(A.submit(withRef({ quoted: { amount: 36, unit: 'credits' } }), on2), /prices this draft at 61 credits; the page showed 36 credits\. Nothing was sent or charged\. Look at the price again: it now shows 61 credits\./);
  assert.equal(paid, 0, 'the guard of the paid request was never asked'); assert.equal(tool('generate_video').length, 0); assert.deepEqual(S.puts.map((p) => p.bytes), [2048, 1024, 512], 'the blockout goes up first, then the reference video, then the pictures');
  const est = tool('estimate_video_cost').pop().a.params; assert.deepEqual(est.medias.map((m) => [m.role, m.value]), [['video_references', 'media-1'], ['video_references', 'media-2'], ['image_references', 'media-3']]);
  assert.equal((await A.price({ secs: 12, manifestHash: 'hash-1' })).amount, 61, 'the next quote of this draft shows the price with the reference video'); assert.equal((await A.price({ secs: 12, manifestHash: 'another-draft' })).amount, 36);
  await assert.rejects(A.submit(withRef({}), on2), /the page showed no price\. Nothing was sent or charged/); await assert.rejects(A.submit(withRef({ quoted: { amount: 61, unit: 'USD' } }), on2), /the page showed no price/); assert.equal(paid, 0);
  S.noEstimate = true; await assert.rejects(A.submit(withRef({ quoted: { amount: 61, unit: 'credits' } }), on2), /named no price for this draft with its reference videos, so it was not sent\. Nothing was charged/); S.noEstimate = false; assert.equal(paid, 0); assert.equal(tool('generate_video').length, 0);
  S.tools.length = 0; const rec = await A.submit(withRef({ quoted: { amount: 61, unit: 'credits' } }), on2); assert.equal(rec.id, 'job-draft'); assert.equal(paid, 1);
  const names = S.tools.map((t) => t.name); assert.ok(names.indexOf('estimate_video_cost') > names.lastIndexOf('media_confirm') && names.indexOf('estimate_video_cost') < names.indexOf('generate_video'), names.join(' '));
  assert.deepEqual(tool('generate_video')[0].a.params, tool('estimate_video_cost')[0].a.params, 'the price was asked for exactly the request that went out'); assert.deepEqual(tool('generate_video')[0].a.params.medias.map((m) => m.role), ['video_references', 'video_references', 'image_references']);
  S.tools.length = 0; await A.submit(job(), on2); assert.equal(tool('estimate_video_cost').length, 0, 'without a reference video nothing is asked: the send of before'); assert.equal(tool('generate_video')[0].a.params.medias.filter((m) => m.role === 'video_references').length, 1);
});
test('finalize uses the draft job id; an expired token is renewed by the free check before it, the paid call is never repeated', async () => {   // D120 (ADR 0018 R3)
  S.expireOnce = true; S.tools.length = 0; const r = await A.finalize({ id: 'job-draft' }, '1080p', 'd1', on); assert.equal(r.id, 'job-final'); assert.equal(S.tools.filter((t) => t.name === 'generate_video').length, 1);
  assert.deepEqual(S.tools.at(-1).a.params, { model: 'seedance_2_5', draft_job_id: 'job-draft', resolution: '1080p' }); assert.equal(S.tools.at(-1).tok, 'at-2');
  const f = await A.price({ secs: 12, kind: 'finalize', resolution: '1080p', jobId: 'job-draft' }); assert.deepEqual([f.amount, f.live], [144, true]);
});
test('disconnect removes the sign-in', async () => { await H.disconnect(); assert.equal((await A.auth()).set, false); await assert.rejects(A.poll({ id: 'x' }), /not connected/); });

// round 10 review (M4): a sign-out wins over a sign-in or a refresh that was still on its way. Nothing is stored after it.
test('M4: a sign-out during a pending sign-in callback stores no token', async () => {
  const { url } = await H.connectStart(REDIRECT), u = new URL(url); S.challenge = u.searchParams.get('code_challenge');
  let open; S.tokenGate = new Promise((ok) => { open = ok; });
  const finish = H.connectFinish('the-code', u.searchParams.get('state')); await new Promise((ok) => setTimeout(ok, 150));
  await H.disconnect(); open(); S.tokenGate = null;
  await assert.rejects(finish, /signed out/); assert.equal((await A.auth()).set, false, 'no token after the sign-out');
});
test('M4: a sign-out during a pending token refresh stores no token', async () => {
  const { url } = await H.connectStart(REDIRECT), u = new URL(url); S.challenge = u.searchParams.get('code_challenge'); await H.connectFinish('the-code', u.searchParams.get('state'));
  assert.equal((await A.auth()).set, true);
  let open; S.tokenGate = new Promise((ok) => { open = ok; }); S.expireOnce = true;
  const call = A.check(); await new Promise((ok) => setTimeout(ok, 300));
  await H.disconnect(); open(); S.tokenGate = null; await call; S.expireOnce = false;
  assert.equal((await A.auth()).set, false, 'the refreshed token was not stored after the sign-out');
});
