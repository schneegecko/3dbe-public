// D118 (Christian 22.11.2026): Magnific and OpenArt connected in Settings like Higgsfield, through the helper's own routes,
// with local stand-ins for both MCP servers and their sign-in servers. No real call, no cost. Fork file.
// Magnific: sign-in round trip, the token never reaches the page, price receipt in credits, the three money locks, a stale
// receipt, the take window (4 to 30 s, the cut window goes up), send, wait, download, export package, sign-out.
// OpenArt: sign in, check, sign out; sending stays by export package.
// The blockout is a 30-s stand-in (testsrc, request.fixedBlockout), so nothing is rendered here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn } from '../../../test/helpers.mjs';

const dur = (f) => +String(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout).trim();
const PROMPT = ['@Video1 is a coarse-blockout generation reference. Follow its camera exactly. @image1 is the rider.', '', 'Real, unedited 30-second footage in one take, no cuts.',
  'Dialogue, exact words: at 2.0 s Rider: "Go"; at 10.0 s Rider: "Left"; at 25.0 s Rider: "Home".', '', '0.0–6.0 s: the depot.', '6.0–14.0 s: the bridge.', '14.0–22.0 s: the market.', '22.0–30.0 s: the harbour.'].join('\n');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
const rpc = (id, result) => ({ status: 200, json: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } } });
const s256 = (v) => crypto.createHash('sha256').update(v).digest('base64url');

// one stand-in per provider: sign-in server and MCP server on one host. S.challenge is set from the sign-in address the helper hands out.
async function signInServer(S, prefix, tok) {
  const srv = await standIn(async (c) => {
    if (c.path === '/.well-known/oauth-protected-resource' + (prefix === '/mcp' ? '/mcp' : '')) return { json: { resource: srv.url + (prefix === '/mcp' ? '/mcp' : ''), authorization_servers: [srv.url + '/as'], scopes_supported: ['openid'] } };
    if (c.path === '/.well-known/oauth-authorization-server/as') return { json: { issuer: srv.url + '/as', authorization_endpoint: srv.url + '/as/authorize', token_endpoint: srv.url + '/as/token', registration_endpoint: srv.url + '/as/register', code_challenge_methods_supported: ['S256'] } };
    if (c.path === '/as/register') { S.registered = c.json; return { status: 201, json: { client_id: 'client-' + tok } }; }
    if (c.path === '/as/token') { const f = new URLSearchParams(c.text); return f.get('grant_type') === 'authorization_code' && f.get('code') === 'the-code' && s256(f.get('code_verifier')) === S.challenge ? { json: { access_token: tok + '-at-SECRET', refresh_token: tok + '-rt-SECRET', expires_in: 3600 } } : { status: 400, json: { error: 'invalid_grant' } }; }
    if (c.method === 'PUT' && c.path.startsWith('/put/')) { if (S.putFail) return { status: 500, json: {} }; S.puts.push(c.bytes); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.method === 'POST' && c.path === (prefix === '/mcp' ? '/mcp' : '/')) { if ((c.headers.authorization || '') !== 'Bearer ' + tok + '-at-SECRET') return { status: 401, json: { error: 'invalid_token' } };
      const m = c.json; if (m.method === 'initialize') return { status: 200, headers: { 'mcp-session-id': 'ses' }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
      if (m.method === 'tools/list') { S.lists++; return { json: { jsonrpc: '2.0', id: m.id, result: { tools: ['openart_model_list', 'openart_model_form_get', 'openart_model_cost', 'openart_upload_sign', 'openart_upload_metadata_get', 'openart_generate_video', 'openart_creation_get'].map((name) => ({ name, inputSchema: { type: 'object' } })) } } }; }
      const { name, arguments: a } = m.params; S.tools.push({ name, a });
      if (name === 'account_balance') return rpc(m.id, { plan: { tier: 'premium', productName: 'Premium' }, credits: { available: 13866 } });
      if (name === 'simulate_cost') { const x = a.arguments; return rpc(m.id, { credits: x.hasVideoReference ? 120 * (x.duration + x.videoReferenceDuration) : 200 * x.duration, isUnlimited: false, certainty: 'exact' }); }
      if (name === 'creations_request_upload') { const n = S.tools.filter((t) => t.name === name).length; return rpc(m.id, { uploads: [{ uploadUrl: srv.url + '/put/tmp-' + n, path: 'tmp/uploads/tmp-' + n }] }); }
      if (name === 'creations_finalize_upload') return rpc(m.id, { identifier: 'up-' + a.path.split('-').pop() });
      if (name === 'video_generate') { S.gen.push(a); return rpc(m.id, S.noIdent ? { queued: true } : { identifiers: ['cr-draft-' + S.gen.length] }); }
      if (name === 'creation_status') { S.polls++; return rpc(m.id, S.polls < 2 ? { status: 'in_progress', poll_after_seconds: 5 } : { status: 'completed' }); }
      if (name === 'creations_get') return rpc(m.id, S.noUrl ? { identifier: a.creationIdentifier } : { identifier: a.creationIdentifier, url: srv.url + '/result.mp4' });
      return { status: 200, json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ message: 'unknown tool' }) }] } } }; }
  });
  return srv;
}

test('D118: Magnific signed in and sent to through the helper; OpenArt signed in, sending by export package (stand-ins)', { timeout: 300000 }, async (t) => {
  const M = { puts: [], tools: [], gen: [], polls: 0, lists: 0 }, O = { puts: [], tools: [], gen: [], polls: 0, lists: 0 };
  const mg = await signInServer(M, '/', 'mg'), oa = await signInServer(O, '/mcp', 'oa');
  const b = await startBridge({ MAGNIFIC_MCP_BASE: mg.url, OPENART_MCP_BASE: oa.url, TEIN_SEND: '1', TEIN_NETWORK: '1' });
  t.after(async () => { await b.stop(); await mg.close(); await oa.close(); });
  const seen = [], api = async (...a) => { const r = await b.api(...a); seen.push(JSON.stringify(r.json)); return r; };   // everything the page gets
  const prov = async (id) => (await api('/api/providers')).json.providers.find((p) => p.id === id);
  // the sign-in as the page and the browser do it: POST connect (page only), then the browser comes back to the helper's callback
  const signIn = async (id, S) => { const r = await api(`/api/providers/${id}/connect`, 'POST', {}); assert.equal(r.status, 200, JSON.stringify(r.json)); const u = new URL(r.json.url); S.challenge = u.searchParams.get('code_challenge');
    assert.equal(u.searchParams.get('redirect_uri'), `http://127.0.0.1:${b.port}/oauth/${id}/callback`); return u; };
  const back = async (id, q) => { const r = await fetch(`${b.base}/oauth/${id}/callback?${q}`); const text = await r.text(); seen.push(text); return { status: r.status, text }; };

  await t.test('the list: Magnific sends in credits and wants a sign-in, OpenArt is signed in to but export only', async () => {
    const m = await prov('magnific'), o = await prov('openart');
    assert.deepEqual([m.mode, m.unit, m.auth.set, m.auth.kind, m.limits.secs, m.finalize], ['api', 'credits', false, 'oauth', [4, 30], []]);
    assert.deepEqual([o.mode, o.unit, o.auth.set, o.auth.kind], ['export', null, false, 'oauth']);
  });

  await t.test('Magnific sign-in: only the page starts it, the browser comes back to the helper, the token never reaches the page', async () => {
    const stranger = await fetch(`${b.base}/api/providers/magnific/connect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); assert.equal(stranger.status, 403, 'not from the editor page: refused');
    assert.equal(mg.calls.length, 0, 'nothing was asked of Magnific before the page started the sign-in');
    const u = await signIn('magnific', M); assert.equal(u.origin + u.pathname, mg.url + '/as/authorize'); assert.deepEqual(M.registered.redirect_uris, [`http://127.0.0.1:${b.port}/oauth/magnific/callback`]);
    let r = await back('magnific', 'error=access_denied&state=' + u.searchParams.get('state')); assert.equal(r.status, 400); assert.match(r.text, /Magnific did not complete the sign-in \(access_denied\)/);
    r = await back('magnific', 'code=the-code&state=nope'); assert.equal(r.status, 400); assert.match(r.text, /The sign-in did not work/); assert.equal((await prov('magnific')).auth.set, false);
    r = await back('magnific', 'code=the-code&state=' + u.searchParams.get('state')); assert.equal(r.status, 200); assert.match(r.text, /<title>Magnific sign-in<\/title>/); assert.match(r.text, /Magnific is connected/);
    const m = await prov('magnific'); assert.deepEqual([m.auth.set, m.auth.kind, m.auth.label], [true, 'oauth', 'Signed in']);
    assert.deepEqual((await api('/api/providers/magnific/check', 'POST', {})).json, { ok: true, balance: 13866, plan: 'Premium' });
    assert.equal((await prov('higgsfield')).auth.set, false, 'a Magnific sign-in signs nobody else in');
  });

  let id, d, quote, approval;   // approval: the hash of the approval a send must name (review round 2, A1)
  await t.test('the price receipt: live in credits for the take window, 4 to 30 s on Magnific', async () => {
    ({ id } = await makeDraft(b, { seconds: 30 })); d = path.join(b.drafts, id); const rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
    fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await api(`/api/drafts/${id}/prompt`, 'PUT', PROMPT);
    assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '30', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0);
    quote = async () => (await api(`/api/drafts/${id}/quote?provider=magnific`)).json;
    const whole = await quote(); assert.deepEqual([whole.seconds, whole.amount, whole.unit, whole.text, whole.live, whole.window], [30, 7200, 'credits', '7200 credits', true, null], 'the whole 30-s take: 30 + 30 billed seconds');
    await api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 3 }); assert.match((await quote()).problems.join(' '), /the take must be 4 to 30 s for Seedance 2\.5 on Magnific; this one is 3 s/, 'the window is held to Magnific\'s limits');
    await api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 }); const q = await quote();
    assert.deepEqual([q.seconds, q.amount, q.text, q.live, q.window, q.take, q.problems, q.resolution], [12, 2880, '2880 credits', true, { start: 7, len: 12 }, 30, [], '480p']); assert.match(q.source, /Magnific simulate_cost, read live/);
    assert.deepEqual(M.tools.at(-1), { name: 'simulate_cost', a: { tool: 'video_generate', arguments: { slug: 'bytedance-seedance-pro-2.5', duration: 12, resolution: 'Draft', aspectRatio: '16:9', hasReferenceInput: true, hasVideoReference: true, videoReferenceDuration: 12 } } });
    assert.equal(q.canSend, false, 'paid sending is off at the start');
  });

  await t.test('the three money locks hold for Magnific: switch, receipt, confirmation; a stale receipt is refused', async () => {
    const send = (body) => api(`/api/drafts/${id}/send`, 'POST', { approval, ...body });
    await api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); const q10 = await quote(); assert.equal(q10.amount, 2400); await api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 });
    const q12 = await quote(), ap = await api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: PROMPT, provider: 'magnific', estimate: q12.amount, unit: q12.unit }); assert.equal(ap.status, 200, JSON.stringify(ap.json)); approval = ap.json.approvalHash; assert.ok(approval, 'the approval has its hash');
    let r = await send({ confirm: 'send', provider: 'magnific', quote: q12.quoteId }); assert.equal(r.status, 403); assert.match(r.json.error, /Sending is switched off/);
    assert.equal((await api('/api/sending', 'POST', { on: true })).json.on, true);
    r = await send({ confirm: 'send', provider: 'magnific' }); assert.ok(r.status >= 400); assert.match(r.json.error, /The price was not confirmed for this send/);
    r = await send({ provider: 'magnific', quote: (await quote()).quoteId }); assert.ok(r.status >= 400, 'no confirmation: ' + JSON.stringify(r.json));
    const other = (await api(`/api/drafts/${id}/quote?provider=higgsfield`)).json; r = await send({ confirm: 'send', provider: 'magnific', quote: other.quoteId }); assert.ok(r.status >= 400); assert.match(r.json.error, /The price was not confirmed for this send/);
    r = await send({ confirm: 'send', provider: 'magnific', quote: q10.quoteId }); assert.equal(r.status, 409 /* D120 (ADR 0018): a receipt that does not fit is 409 and names what differs */); assert.match(r.json.error, /The price was for the draft as it was then\. It differs now in: .*(the window|the length)/, 'a receipt for another window');
    r = await send({ confirm: 'send', provider: 'magnific', quote: (await quote()).quoteId, approval: undefined }); assert.equal(r.status, 400); assert.match(r.json.error, /does not name the approval/, 'a send must name the approval it is for');
    assert.equal(M.gen.length, 0, 'nothing was generated'); assert.equal(M.puts.length, 0, 'nothing was uploaded');
  });

  await t.test('send, wait, download: the cut window and the picture go up, Seedance 2.5 as a 12-s draft, result.mp4 in the draft folder', async () => {
    const q = await quote(); assert.equal(q.canSend, true); let r = await api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'magnific', quote: q.quoteId, approval }); assert.equal(r.status, 200, JSON.stringify(r.json));
    let st; for (let i = 0; i < 240; i++) { await new Promise((ok) => setTimeout(ok, 500)); st = (await api(`/api/drafts/${id}`)).json; if (st.result || st.error) break; }
    assert.equal(st.error, null); assert.equal(st.result, true); assert.deepEqual(fs.readFileSync(path.join(d, 'result.mp4')), MP4);
    assert.equal(M.gen.length, 1); const g = M.gen[0];
    assert.deepEqual({ ...g, prompt: 0 }, { slug: 'bytedance-seedance-pro-2.5', prompt: 0, duration: 12, aspectRatio: '16:9', resolution: 'Draft', promptMode: 'manual', references: [{ type: 'video', url: 'up-1' }, { type: 'image', url: 'up-2' }] });
    assert.match(g.prompt, /@Video1 is a coarse-blockout/); assert.match(g.prompt, /@Image1 is the rider/); assert.match(g.prompt, /12-second footage/); assert.doesNotMatch(g.prompt, /depot|harbour/, 'the prompt of the window, in Magnific\'s tag spelling');
    const win = path.join(d, 'blockout-window.mp4'); assert.ok(Math.abs(dur(win) - 12) <= 1 / 24, 'the window is 12.0 s'); assert.equal(M.puts.length, 2); assert.equal(M.puts[0], fs.statSync(win).size, 'the cut window is what went up');
    assert.deepEqual(M.tools.filter((x) => /upload/.test(x.name)).map((x) => [x.name, x.a.mimeType || x.a.fileName]), [['creations_request_upload', 'video/mp4'], ['creations_finalize_upload', `blockout-${id}.mp4`], ['creations_request_upload', 'image/jpeg'], ['creations_finalize_upload', 'rider.jpg']]);
    assert.deepEqual([st.job.id, st.job.via, st.job.provider, st.job.unit], ['cr-draft-1', 'mcp', 'magnific', 'credits']);
    const card = (await api(`/api/drafts/${id}/card`)).json; assert.deepEqual([card.provider, card.providerLabel, card.unit, card.canFinalize, card.status, card.seconds], ['magnific', 'Magnific', 'credits', false, 'ready', 12]);
    // the receipt is used up, and a paid draft with its video is never sent a second time
    r = await api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'magnific', quote: q.quoteId, approval }); assert.ok(r.status >= 400); assert.equal(M.gen.length, 1);
    assert.equal(st.pending, null, 'no pending send is left after the job was recorded'); assert.ok(!fs.existsSync(path.join(d, 'pending-send.json')));
    const f = (await api(`/api/drafts/${id}/quote?provider=magnific&kind=finalize&resolution=1080p`)).json; assert.match(f.problems.join(' '), /Magnific cannot finalize a draft/); assert.equal(f.canSend, false);
  });

  await t.test('a failed upload leaves nothing pending; a paid call whose answer cannot be read leaves the pending record and the next send stops (review round 2, A3)', async () => {
    const z = await makeDraft(b, { seconds: 8 }), zd = path.join(b.drafts, z.id), rq = JSON.parse(fs.readFileSync(path.join(zd, 'request.json'), 'utf8')), prompt = '@Video1 is a coarse-blockout generation reference. Follow its camera exactly. @image1 is the rider. Real, unedited 8-second footage in one take, no cuts.';
    fs.writeFileSync(path.join(zd, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '8', '-pix_fmt', 'yuv420p', path.join(zd, 'blockout-fixed.mp4')]).status, 0);
    const zq = async () => (await api(`/api/drafts/${z.id}/quote?provider=magnific`)).json, q0 = await zq(); assert.equal(q0.amount, 1920, '8 + 8 billed seconds');
    const ap = await api(`/api/drafts/${z.id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt, provider: 'magnific', estimate: q0.amount, unit: q0.unit }); assert.equal(ap.status, 200, JSON.stringify(ap.json)); const h = ap.json.approvalHash;
    const go = async (extra = {}) => api(`/api/drafts/${z.id}/send`, 'POST', { confirm: 'send', provider: 'magnific', quote: (await zq()).quoteId, approval: h, ...extra }), settle = async () => { let st; for (let i = 0; i < 240; i++) { await new Promise((ok) => setTimeout(ok, 250)); st = (await api(`/api/drafts/${z.id}`)).json; if (!st.sending) break; } return st; };
    const gen = M.gen.length; M.putFail = true; assert.equal((await go()).status, 200); let st = await settle(); M.putFail = false;
    assert.match(st.error, /The upload to Magnific was refused \(500\)\. Nothing was generated or charged\./); assert.equal(st.pending, null, 'before the paid call: definite, nothing pending'); assert.equal(M.gen.length, gen);
    M.noIdent = true; assert.equal((await go()).status, 200); st = await settle(); M.noIdent = false;
    assert.match(st.error, /Magnific did not return a creation identifier\. Check Magnific before sending again/); assert.equal(M.gen.length, gen + 1, 'the paid call went out once'); assert.ok(st.pending && st.pending.attempt, 'the pending record stays'); assert.equal(st.pending.provider, 'magnific');
    const again = await go(); assert.equal(again.status, 409, JSON.stringify(again.json)); assert.equal(again.json.pending, st.pending.attempt); await new Promise((ok) => setTimeout(ok, 400)); assert.equal(M.gen.length, gen + 1, 'no second paid call without "Send anew"');
  });

  await t.test('AK10 #1: a job Magnific finished without a download address stays on record; an ordinary second send pays nothing', async () => {
    const w = await makeDraft(b, { seconds: 8 }), wd = path.join(b.drafts, w.id), rq = JSON.parse(fs.readFileSync(path.join(wd, 'request.json'), 'utf8')), prompt = '@Video1 is a coarse-blockout generation reference. Follow its camera exactly. @image1 is the rider. Real, unedited 8-second footage in one take, no cuts.';
    fs.writeFileSync(path.join(wd, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '8', '-pix_fmt', 'yuv420p', path.join(wd, 'blockout-fixed.mp4')]).status, 0);
    const wq = async () => (await api(`/api/drafts/${w.id}/quote?provider=magnific`)).json, q0 = await wq();
    const ap = await api(`/api/drafts/${w.id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt, provider: 'magnific', estimate: q0.amount, unit: q0.unit }); assert.equal(ap.status, 200, JSON.stringify(ap.json)); const h = ap.json.approvalHash;
    const go = async () => api(`/api/drafts/${w.id}/send`, 'POST', { confirm: 'send', provider: 'magnific', quote: (await wq()).quoteId, approval: h });
    const gen = M.gen.length; M.noUrl = true; M.polls = 0; t.after(() => { M.noUrl = false; });
    assert.equal((await go()).status, 200); let st; for (let i = 0; i < 240; i++) { await new Promise((ok) => setTimeout(ok, 250)); st = (await api(`/api/drafts/${w.id}`)).json; if (!st.sending) break; }
    M.noUrl = false;
    assert.match(st.error, /Magnific reports the job cr-draft-\d+ as finished but gave no address for its video\. The job exists there/); assert.equal(M.gen.length, gen + 1, 'one paid call');
    const again = await go(); assert.equal(again.status, 409, JSON.stringify(again.json)); assert.match(again.json.error, /reported finished without a video\. Look for it there\. "Send anew" pays again\./);
    await new Promise((ok) => setTimeout(ok, 400)); assert.equal(M.gen.length, gen + 1, 'no second paid call without "Send anew"');
  });

  await t.test('the export package is still there for Magnific, with the request the editor would send', async () => {
    const x = await makeDraft(b, { approve: { provider: 'magnific' } }), xd = path.join(b.drafts, x.id), rq = JSON.parse(fs.readFileSync(path.join(xd, 'request.json'), 'utf8'));
    fs.writeFileSync(path.join(xd, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '12', '-pix_fmt', 'yuv420p', path.join(xd, 'blockout-fixed.mp4')]).status, 0);
    const gen = M.gen.length, puts = M.puts.length, r = await api(`/api/drafts/${x.id}/export`, 'POST', { provider: 'magnific' }); assert.equal(r.status, 200, JSON.stringify(r.json));
    const req = JSON.parse(fs.readFileSync(path.join(xd, 'export', 'request.json'), 'utf8')); assert.ok(fs.existsSync(path.join(xd, 'export', 'blockout.mp4'))); assert.match(JSON.stringify(req), /video_generate/); assert.match(JSON.stringify(req), /bytedance-seedance-pro-2\.5/);
    assert.deepEqual([M.gen.length, M.puts.length], [gen, puts], 'an export sends nothing');
  });

  await t.test('OpenArt: sign in, check, sign out; a draft for it is never sent', async () => {
    const u = await signIn('openart', O); assert.equal(u.origin + u.pathname, oa.url + '/as/authorize'); assert.equal(u.searchParams.get('resource'), oa.url + '/mcp');
    const r = await back('openart', 'code=the-code&state=' + u.searchParams.get('state')); assert.equal(r.status, 200); assert.match(r.text, /OpenArt is connected/);
    const o = await prov('openart'); assert.deepEqual([o.auth.set, o.auth.kind, o.mode], [true, 'oauth', 'export']);
    assert.deepEqual((await api('/api/providers/openart/check', 'POST', {})).json, { ok: true, tools: 7, needed: 7, found: 7, missing: [], saved: 'openart-tools.json' }); assert.ok(fs.existsSync(path.join(b.cfg, 'openart-tools.json')), 'the tool list is kept outside the project');
    const ex = await makeDraft(b, { approve: { provider: 'openart' } }), q = (await api(`/api/drafts/${ex.id}/quote?provider=openart`)).json; assert.deepEqual([q.text, q.canSend, q.provider.mode], [null, false, 'export']);
    const s = await api(`/api/drafts/${ex.id}/send`, 'POST', { confirm: 'send', provider: 'openart', quote: q.quoteId, approval: ex.state.approvalHash }); assert.equal(s.status, 400); assert.match(s.json.error, /export package/);
    assert.deepEqual([O.tools.length, O.gen.length, O.puts.length], [0, 0, 0], 'no OpenArt tool was called: only the tool list was read'); assert.equal(O.lists, 1);
    assert.equal((await api('/api/providers/openart/connect', 'DELETE')).json.set, false); assert.equal((await prov('openart')).auth.set, false);
    assert.equal((await api('/api/providers/openart/check', 'POST', {})).json.ok, false);
  });

  await t.test('Magnific sign-out: the token leaves this computer and nothing can be sent', async () => {
    const left = await api('/api/providers/magnific/connect', 'DELETE'); assert.deepEqual([left.status, left.json.set], [200, false]); assert.equal((await prov('magnific')).auth.set, false);
    assert.ok(!fs.existsSync(path.join(b.cfg, 'magnific')), 'the saved sign-in is gone');
    const y = await makeDraft(b, { approve: { provider: 'magnific' } }), q = (await api(`/api/drafts/${y.id}/quote?provider=magnific`)).json; assert.deepEqual([q.canSend, q.live, q.amount], [false, false, 2880], 'signed out: the saved rate, marked as not live');
    const gen = M.gen.length, r = await api(`/api/drafts/${y.id}/send`, 'POST', { confirm: 'send', provider: 'magnific', quote: q.quoteId, approval: y.state.approvalHash }); assert.equal(r.status, 400); assert.match(r.json.error, /Magnific is not connected/); assert.equal(M.gen.length, gen);
  });

  await t.test('no token, refresh token or registration secret in anything the page got, in the draft folders or in the helper\'s output', async () => {
    const SECRET = /-at-SECRET|-rt-SECRET/; assert.ok(seen.length > 30); for (const s of seen) assert.ok(!SECRET.test(s), 'a page payload holds a token: ' + s.slice(0, 200));
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    for (const f of walk(b.drafts).filter((f) => /\.(json|txt)$/.test(f))) assert.ok(!SECRET.test(fs.readFileSync(f, 'utf8')), 'a token in ' + f);
    assert.ok(!SECRET.test(b.log()), 'a token in the helper\'s output'); assert.match(fs.readFileSync(path.join(d, 'send-log.txt'), 'utf8'), /Sent to Magnific as job cr-draft-1 \(mcp\)/);
  });
});
