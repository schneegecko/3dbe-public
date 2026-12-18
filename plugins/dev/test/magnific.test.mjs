// D118: the Magnific adapter against a local stand-in for Magnific's MCP server and its sign-in server: discovery of the
// sign-in addresses (nothing built in), client registration, PKCE, token exchange and refresh, the live price through
// simulate_cost, the uploads, the draft, the wait, the download address, sign-out. No real Magnific call. Fork file.
// The stand-in's ANSWERS to the upload tools, video_generate and creation_status are assumptions (those tools were never
// called for real); account_balance and simulate_cost answer in the shapes read live on 2026-11-22.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { standIn } from '../../../test/helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-mg-')), S = { expireOnce: false, tools: [], puts: [], status: 'in_progress', verifierOk: null, challenge: null, meta: true, reg: true, certainty: 'exact', putHost: null, noUrl: false, noIdent: false, slow: 0 };
const rpc = (id, result) => ({ status: 200, json: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } } });
const mg = await standIn(async (c) => {
  // what the real server publishes: the protected resource names another authorization server (a path under another prefix here)
  if (c.path === '/.well-known/oauth-protected-resource') return S.meta ? { json: { resource: mg.url, authorization_servers: [mg.url + '/realms/mcp'], scopes_supported: ['openid', 'profile', 'email', 'mcp:custom-audience'], bearer_methods_supported: ['header'] } } : undefined;
  if (c.path === '/.well-known/oauth-authorization-server') return S.meta ? { json: { issuer: mg.url + '/realms/mcp', authorization_endpoint: mg.url + '/realms/mcp/auth', token_endpoint: mg.url + '/realms/mcp/token', ...(S.reg ? { registration_endpoint: mg.url + '/realms/mcp/register' } : {}), code_challenge_methods_supported: ['plain', 'S256'] } } : undefined;
  if (c.path === '/realms/mcp/register') return { status: 201, json: { client_id: 'client-mg', registration_access_token: 'reg-token-NEVER-KEPT' } };
  if (c.path === '/realms/mcp/token') { const f = new URLSearchParams(c.text); if (S.tokenGate) await S.tokenGate;
    if (f.get('grant_type') === 'authorization_code') { S.verifierOk = crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') === S.challenge && f.get('code') === 'the-code' && f.get('client_id') === 'client-mg' && f.get('resource') === mg.url; return S.verifierOk ? { json: { access_token: 'mg-at-1-SECRET', refresh_token: 'mg-rt-1-SECRET', expires_in: 300 } } : { status: 400, json: { error: 'invalid_grant' } }; }
    if (f.get('grant_type') === 'refresh_token' && f.get('refresh_token') === 'mg-rt-1-SECRET') return { json: { access_token: 'mg-at-2-SECRET', refresh_token: 'mg-rt-1-SECRET', expires_in: 300 } };
    return { status: 400, json: { error: 'invalid_grant' } }; }
  if (c.method === 'POST' && c.path === '/') { const tok = (c.headers.authorization || '').replace('Bearer ', ''); if (!tok) return { status: 401, json: { error: 'invalid_token' } };
    if (S.expireOnce && tok === 'mg-at-1-SECRET') { S.expireOnce = false; return { status: 401, json: {} }; }
    const m = c.json; if (m.method === 'initialize') return { status: 200, headers: { 'mcp-session-id': 'ses-' + tok }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
    const { name, arguments: a } = m.params; S.tools.push({ name, a, tok });
    if (name === 'account_balance') return rpc(m.id, { plan: { tier: 'premium', productName: 'Premium', isPaidPlan: true, isUnlimitedMode: false, unlimitedAppliesHere: false }, credits: { available: 13866, totalPlan: 240000, spent: 226134, hasExtraCredits: false, scope: 'personal' } });
    if (name === 'simulate_cost') { const x = a.arguments; return rpc(m.id, S.certainty === 'exact' ? { credits: x.hasVideoReference ? 120 * (x.duration + x.videoReferenceDuration) : 200 * x.duration, isUnlimited: false, certainty: 'exact' } : { credits: 120 * x.duration, isUnlimited: false, certainty: 'variable', reason: 'A video reference could not be measured.' }); }
    if (name === 'creations_request_upload') { const n = S.tools.filter((t) => t.name === 'creations_request_upload').length; return rpc(m.id, { uploads: [{ uploadUrl: (S.putHost || mg.url) + '/put/tmp-' + n, path: 'tmp/uploads/tmp-' + n }] }); }
    if (name === 'creations_finalize_upload') return rpc(m.id, { identifier: 'up-' + a.path.split('-').pop(), fileName: a.fileName });
    if (name === 'video_generate') { if (S.slow) await new Promise((ok) => setTimeout(ok, S.slow)); return rpc(m.id, S.noIdent ? { queued: true } : { identifiers: ['cr-draft-1'], status: 'queued' }); }
    if (name === 'creation_status') return rpc(m.id, { creationIdentifier: a.creationIdentifier, status: S.status, ...(S.status === 'in_progress' ? { poll_after_seconds: 5 } : {}), ...(S.status === 'failed' ? { error: { message: 'Blocked by moderation.' } } : {}) });
    if (name === 'creations_get') return rpc(m.id, S.noUrl ? { identifier: a.creationIdentifier } : { identifier: a.creationIdentifier, url: mg.url + '/result.mp4', previewUrl: mg.url + '/preview.mp4', thumbnailUrl: mg.url + '/thumb.jpg' });
    return { status: 200, json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ message: 'unknown tool' }) }] } } }; }
  if (c.method === 'PUT' && c.path.startsWith('/put/')) { S.puts.push({ path: c.path, bytes: c.bytes, type: c.headers['content-type'], auth: c.headers.authorization || null }); return { status: 200, json: {} }; }
});
process.env.S3DBE_TEST = '1'; process.env.MAGNIFIC_MCP_BASE = mg.url; process.env.KEY_STORE = 'plain'; process.env.STREET_POV_CONFIG_DIR = dir;
const M = await import('../providers/magnific.mjs'), A = M.adapter, REDIRECT = 'http://127.0.0.1:5999/oauth/magnific/callback';
const { mcpOAuth } = await import('../providers/mcp-oauth.mjs');
test.after(async () => { await mg.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const vid = path.join(dir, 'blockout.mp4'), img = path.join(dir, 'rider.jpg'), wav = path.join(dir, 'voice.wav'); fs.writeFileSync(vid, Buffer.alloc(2048, 1)); fs.writeFileSync(img, Buffer.alloc(512, 2)); fs.writeFileSync(wav, Buffer.alloc(256, 3));
const job = (over = {}) => ({ id: 'd1', prompt: '@Video1 is the blockout. @Image1 the rider.', secs: 12, refSecs: 12, frames: false, fit: false, idem: 'k', video: { file: vid, type: 'video/mp4', name: 'blockout-d1.mp4', label: 'blockout.mp4', ph: 'blockout.mp4', tag: '@Video1' }, images: [{ file: img, type: 'image/jpeg', name: 'rider.jpg', label: 'refs/rider.jpg', ph: 'refs/rider.jpg', tag: '@image1' }], audios: [], ...over });
const on = { steps: [], logs: [], status(s, t) { this.steps.push(t); }, log(t) { this.logs.push(t); }, paid: async () => {} /* D120: the guard an adapter asks before its paid request; here it lets everything pass */ };
const signIn = async () => { const { url } = await M.connectStart(REDIRECT), u = new URL(url); S.challenge = u.searchParams.get('code_challenge'); return u; };

test('the interface: a sending provider in credits, 4 to 30 s, Seedance 2.5 as a draft, nothing to finalize to', () => {
  assert.deepEqual([A.id, A.label, A.unit, A.mode, A.draft.resolution, A.finalizeTo], ['magnific', 'Magnific', 'credits', 'api', '480p', []]);
  assert.deepEqual(A.limits, { secs: [4, 30], images: 30, videos: 10, audios: 10, audioSecs: 30, promptChars: 30000 });
  assert.deepEqual([A.tags.video(1), A.tags.image(3), A.tags.audio(2)], ['@Video1', '@Image3', '@Audio2']);
});
test('not connected: nothing is sent, the price falls back to the saved rate and says so', async () => {
  assert.deepEqual(await A.auth(), { set: false, kind: 'oauth', how: 'Sign in to Magnific in your browser. The editor only keeps the sign-in token, outside this project folder.' });
  await assert.rejects(A.submit(job(), on), /Magnific is not connected\. Sign in to it in Settings first\. Nothing was charged\./);
  assert.equal(S.tools.length, 0); assert.equal((await A.check()).ok, false);
  const p = await A.price({ secs: 12, refSecs: 12 }); assert.deepEqual([p.amount, p.unit, p.live, p.estimate], [2880, 'credits', false, true]); assert.match(p.source, /Not read live: saved rate/);
  assert.equal((await A.price({ secs: 12, refSecs: 0, frames: true })).amount, 2400, 'a frames sheet is no video reference: 200 credits per second');
});
test('no built-in sign-in addresses: a server that publishes none cannot be signed in to, and nothing is registered', async () => {
  S.meta = false; await assert.rejects(M.connectStart(REDIRECT), /Magnific could not be asked for its sign-in addresses/); S.meta = true;
  assert.equal(mg.calls.filter((c) => /register|token|auth$/.test(c.path)).length, 0);
  // a server without client registration: said plainly, no client ID is invented (its own instance, so the adapter's discovery stays untouched)
  const other = await standIn((c) => (c.path === '/.well-known/oauth-protected-resource' ? { json: { resource: other.url, authorization_servers: [other.url] } } : c.path === '/.well-known/oauth-authorization-server' ? { json: { authorization_endpoint: other.url + '/a', token_endpoint: other.url + '/t' } } : undefined));
  try { await assert.rejects(mcpOAuth({ id: 'noreg', label: 'NoReg', endpoint: other.url + '/' }).connectStart(REDIRECT), /NoReg offers no client registration, so the helper cannot sign in by itself\. It would need a client ID/); assert.equal(other.calls.filter((c) => c.method === 'POST').length, 0); } finally { await other.close(); }
});
test('sign-in: discovery, registration, PKCE, state, scope and resource as published, token exchange', async () => {
  const u = await signIn();
  assert.equal(u.origin + u.pathname, mg.url + '/realms/mcp/auth'); assert.deepEqual([u.searchParams.get('client_id'), u.searchParams.get('redirect_uri'), u.searchParams.get('code_challenge_method'), u.searchParams.get('response_type')], ['client-mg', REDIRECT, 'S256', 'code']);
  assert.equal(u.searchParams.get('resource'), mg.url, 'the resource the server publishes'); assert.equal(u.searchParams.get('scope'), 'openid profile email mcp:custom-audience', 'the scopes the server publishes');
  const reg = mg.calls.find((c) => c.path === '/realms/mcp/register').json; assert.deepEqual(reg, { client_name: '3DBE 3D Blockout Editor (local helper)', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
  await assert.rejects(M.connectFinish('the-code', 'wrong-state'), /not valid any more/);
  await M.connectFinish('the-code', u.searchParams.get('state')); assert.equal(S.verifierOk, true);
  await assert.rejects(M.connectFinish('the-code', u.searchParams.get('state')), /not valid any more/);   // a state works once
  const a = await A.auth(); assert.equal(a.set, true); assert.equal(a.kind, 'oauth'); assert.ok(!/SECRET|reg-token/.test(JSON.stringify(a)), 'no token is handed to the page');
  assert.ok(!fs.readFileSync(path.join(dir, 'magnific'), 'utf8').includes('reg-token'), 'the registration token of the sign-in server is not kept');
  await M.connectStart(REDIRECT); assert.equal(mg.calls.filter((c) => c.path === '/realms/mcp/register').length, 1, 'the registered client is reused');
});
test('check reads plan and credits; the price is read live through simulate_cost with the blockout seconds', async () => {
  assert.deepEqual(await A.check(), { ok: true, balance: 13866, plan: 'Premium' });
  const p = await A.price({ secs: 12, refSecs: 12, frames: false }); assert.deepEqual([p.amount, p.unit, p.live, p.estimate], [2880, 'credits', true, false]); assert.match(p.source, /Magnific simulate_cost, read live for this request\. Billed are the output seconds plus the seconds of the blockout video\./);
  assert.deepEqual(S.tools.at(-1), { name: 'simulate_cost', tok: 'mg-at-1-SECRET', a: { tool: 'video_generate', arguments: { slug: 'bytedance-seedance-pro-2.5', duration: 12, resolution: 'Draft', aspectRatio: '16:9', hasReferenceInput: true, hasVideoReference: true, videoReferenceDuration: 12 } } });
  const w = await A.price({ secs: 10, refSecs: 10 }); assert.equal(w.amount, 2400, 'a 10-s window: 10 + 10 billed seconds');
  const f = await A.price({ secs: 12, refSecs: 0, frames: true }); assert.equal(f.amount, 2400); assert.deepEqual(S.tools.at(-1).a.arguments, { slug: 'bytedance-seedance-pro-2.5', duration: 12, resolution: 'Draft', aspectRatio: '16:9', hasReferenceInput: true, hasVideoReference: false });
  S.certainty = 'variable'; const v = await A.price({ secs: 12, refSecs: 12 }); S.certainty = 'exact'; assert.deepEqual([v.amount, v.live, v.estimate], [1440, true, true]); assert.match(v.source, /not exact: A video reference could not be measured/);
  const fin = await A.price({ secs: 12, kind: 'finalize', resolution: '1080p', jobId: 'cr-draft-1' }); assert.equal(fin.amount, null); assert.match(fin.source, /not finalized from the editor/);
});
test('the request shown in a dry run and in the export package', () => {
  const r = A.buildRequest(job()); assert.equal(r.mcp.tool, 'video_generate'); assert.equal(r.mcp.url, mg.url + '/');
  assert.deepEqual(r.mcp.arguments, { slug: 'bytedance-seedance-pro-2.5', prompt: '@Video1 is the blockout. @Image1 the rider.', duration: 12, aspectRatio: '16:9', resolution: 'Draft', promptMode: 'manual', references: [{ type: 'video', url: '<identifier of the upload of blockout.mp4>' }, { type: 'image', url: '<identifier of the upload of refs/rider.jpg>' }] });
  assert.match(r.auth, /No API key/); assert.ok(!/SECRET/.test(JSON.stringify(r)));
});
test('a draft: request an upload, PUT, finalize, then video_generate with the blockout as the first reference', async () => {
  S.tools.length = 0; S.puts.length = 0; on.steps.length = 0;
  const rec = await A.submit(job({ audios: [{ file: wav, type: 'audio/wav', name: 'voice.wav', label: 'refs/voice.wav', tag: '@audio1' }] }), on); assert.deepEqual([rec.id, rec.via], ['cr-draft-1', 'mcp']);
  assert.deepEqual(S.tools.map((t) => t.name), ['creations_request_upload', 'creations_finalize_upload', 'creations_request_upload', 'creations_finalize_upload', 'creations_request_upload', 'creations_finalize_upload', 'video_generate']);
  assert.deepEqual(S.tools.filter((t) => t.name === 'creations_request_upload').map((t) => t.a), [{ mimeType: 'video/mp4' }, { mimeType: 'image/jpeg' }, { mimeType: 'audio/wav' }]);
  assert.deepEqual(S.tools[1].a, { path: 'tmp/uploads/tmp-1', fileName: 'blockout-d1.mp4' });
  assert.deepEqual(S.puts.map((p) => [p.bytes, p.type, p.auth]), [[2048, 'video/mp4', null], [512, 'image/jpeg', null], [256, 'audio/wav', null]], 'the files go up without the sign-in token');
  assert.deepEqual(S.tools.at(-1).a, { slug: 'bytedance-seedance-pro-2.5', prompt: '@Video1 is the blockout. @Image1 the rider.', duration: 12, aspectRatio: '16:9', resolution: 'Draft', promptMode: 'manual', references: [{ type: 'video', url: 'up-1' }, { type: 'image', url: 'up-2' }, { type: 'audio', url: 'up-3' }] });
  assert.deepEqual(on.steps, ['Uploading the blockout to Magnific', 'Uploading @image1 to Magnific', 'Uploading @audio1 to Magnific', 'Starting the Seedance 2.5 draft']);
});
test('D136 reference videos go up after the blockout and are sent after it; the price counts the seconds of every video', async () => {
  const rv = path.join(dir, 'vio-motion.mp4'); fs.writeFileSync(rv, Buffer.alloc(1024, 5)); S.tools.length = 0; S.puts.length = 0;
  const j = job({ refSecs: 15, refVideos: [{ file: rv, type: 'video/mp4', name: 'vio-motion.mp4', label: 'refs/vio-motion.mp4', ph: 'refs/vio-motion.mp4', tag: '@Video2', role: 'motion' }] }), dr = A.buildRequest(j).mcp.arguments.references;
  assert.deepEqual(dr.map((r) => r.type), ['video', 'video', 'image']); assert.match(dr[0].url, /blockout\.mp4/); assert.match(dr[1].url, /vio-motion\.mp4/);
  await A.submit(j, on); const g = S.tools.find((t) => t.name === 'video_generate').a; assert.deepEqual(g.references, [{ type: 'video', url: 'up-1' }, { type: 'video', url: 'up-2' }, { type: 'image', url: 'up-3' }]); assert.deepEqual(S.puts.map((p) => p.bytes), [2048, 1024, 512]);
  assert.equal((await A.price({ secs: 12, refSecs: 15 })).amount, 120 * 27); assert.deepEqual(A.buildRequest(job()).mcp.arguments.references.map((r) => r.type), ['video', 'image'], 'without a reference video: the request of before');
});
test('what stops a send before the paid call, and what is said when the paid call\'s answer cannot be read', async () => {
  S.tools.length = 0; S.puts.length = 0;
  await assert.rejects(A.submit(job({ audios: [{ file: wav, type: 'audio/x-m4a', name: 'voice.m4a', label: 'refs/voice.m4a', tag: '@audio1' }] }), on), /Magnific takes mp4 video, JPEG, PNG or WebP pictures and mp3 or wav sound as references; refs\/voice\.m4a is audio\/x-m4a\. Nothing was sent or charged\./);
  assert.equal(S.tools.length, 0, 'a file type Magnific does not take: nothing was uploaded');
  S.putHost = 'http://127.0.0.1:9'; await assert.rejects(A.submit(job(), on), /did not give an upload link the editor can read\. Nothing was generated or charged\./); S.putHost = null;
  assert.equal(S.puts.length, 0, 'an upload address on another plain-http host is not used'); assert.ok(!S.tools.some((t) => t.name === 'video_generate'));
  S.noIdent = true; on.logs.length = 0; await assert.rejects(A.submit(job(), on), /Magnific did not return a creation identifier\. Check Magnific before sending again: a video may be in the making there\./); S.noIdent = false;
  assert.match(on.logs.join(' '), /without an identifier the editor can read \(fields: queued\)/);
});
test('waiting, a result with its download address, a stopped video', async () => {
  S.status = 'in_progress'; S.tools.length = 0; const run = await A.poll({ id: 'cr-draft-1' }); assert.deepEqual([run.state, run.text], ['running', 'in_progress']); assert.deepEqual(S.tools.at(-1).a, { creationIdentifier: 'cr-draft-1' });
  S.status = 'completed'; const ok = await A.poll({ id: 'cr-draft-1' }); assert.deepEqual([ok.state, ok.url, ok.info.unit], ['succeeded', mg.url + '/result.mp4', 'credits']); assert.deepEqual(S.tools.slice(-2).map((t) => t.name), ['creation_status', 'creations_get']);
  // AK10 #1 (Codex 25.11.2026): finished without a download address is not a failure. The job exists and was paid; "succeeded" without a url
  // makes the core keep it on record (job-no-video), so an ordinary second send does not buy another video
  S.noUrl = true; const lost = await A.poll({ id: 'cr-draft-1' }); S.noUrl = false; assert.equal(lost.state, 'succeeded'); assert.equal(lost.url, null); assert.equal(lost.error, undefined);
  S.status = 'failed'; const bad = await A.poll({ id: 'cr-draft-1' }); assert.deepEqual([bad.state, bad.error], ['failed', 'Blocked by moderation.']);
});
test('a refused token is refreshed once and the call repeated; a draft is not finalized from the editor', async () => {
  S.expireOnce = true; S.tools.length = 0; assert.equal((await A.check()).ok, true); assert.equal(S.tools.at(-1).tok, 'mg-at-2-SECRET');
  await assert.rejects(A.finalize({ id: 'cr-draft-1' }, '1080p'), /cannot be finalized from the editor yet/); assert.ok(!S.tools.some((t) => /final/.test(t.name)));
});
test('a paid call without an answer in time says that a video may exist', async () => {
  const slow = mcpOAuth({ id: 'magnific', label: 'Magnific', endpoint: mg.url + '/', ms: 5000 }); S.slow = 700;
  try { await assert.rejects(slow.call('video_generate', { slug: 'x' }, { paid: true, ms: 200 }), (e) => e.timeout === true && /Magnific did not answer in time\. Check Magnific before sending again: a video may already be in the making there\./.test(e.message)); } finally { S.slow = 0; }
});
test('sign-out removes the sign-in; one during a pending sign-in or refresh stores no token', async () => {
  await M.disconnect(); assert.equal((await A.auth()).set, false); await assert.rejects(A.poll({ id: 'x' }), /not connected/); assert.ok(!fs.existsSync(path.join(dir, 'magnific')));
  let u = await signIn(), open; S.tokenGate = new Promise((ok) => { open = ok; });
  const finish = M.connectFinish('the-code', u.searchParams.get('state')); await new Promise((ok) => setTimeout(ok, 150));
  await M.disconnect(); open(); S.tokenGate = null; await assert.rejects(finish, /signed out of Magnific/); assert.equal((await A.auth()).set, false, 'no token after the sign-out');
  u = await signIn(); await M.connectFinish('the-code', u.searchParams.get('state')); assert.equal((await A.auth()).set, true);
  S.tokenGate = new Promise((ok) => { open = ok; }); S.expireOnce = true; const call = A.check(); await new Promise((ok) => setTimeout(ok, 300));
  await M.disconnect(); open(); S.tokenGate = null; await call; S.expireOnce = false; assert.equal((await A.auth()).set, false, 'the refreshed token was not stored after the sign-out');
});
