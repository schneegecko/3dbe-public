// Higgsfield adapter: Seedance 2.5 (model seedance_2_5, mode omni_reference) through Higgsfield's own MCP server.
//
// Why the MCP and not the REST API: on Higgsfield the plan credits of a subscription are reachable only through the
// MCP sign-in; the REST API bills a separate dollar balance. So the helper signs in to https://mcp.higgsfield.ai/mcp
// itself: OAuth 2.1 authorization code with PKCE, a loopback redirect to this helper, dynamic client registration.
// The user signs in on higgsfield.ai in their own browser; this helper only ever holds the resulting tokens, in the
// secret store (keystore.mjs), never in the project folder. This adapter has NO dollar-balance path.
//
// Tools used (schemas read on 2026-11-19): media_upload -> PUT -> media_confirm, estimate_video_cost,
// generate_video, jobs_wait, balance. Answers are read defensively (dig) where their exact shape is not confirmed.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { keystore, mcpClient, outcome, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { getJson, setJson, setJsonIf, delSecret, generation, bumpGeneration, withLock } = keystore;
const { mcpOpen, mcpCall, dig } = mcpClient;
const { needNet, testBase, videosOf } = runtime;
const { Refused, accepted, paidSignal } = outcome;   // fork (D120, ADR 0018 R3): typed outcomes of the paid call

const BASE = testBase('HIGGSFIELD_MCP_BASE', 'https://mcp.higgsfield.ai'), ENDPOINT = BASE + '/mcp', MODEL = 'seedance_2_5', SCOPE = 'openid email offline_access';
const META_FALLBACK = { authorization_endpoint: BASE + '/oauth2/authorize', token_endpoint: BASE + '/oauth2/token', registration_endpoint: BASE + '/oauth2/register' };
// measured rates, used only when the live estimate cannot be read (credits per output second)
const SAVED = { draft: 3, '1080p': 16, note: 'saved rate (draft 3 credits/s and a 1080p take 16 credits/s, both read from estimate_video_cost on 2026-11-19; the price of finalizing a draft is only known once the draft job exists)' };

let meta = null, session = null;
// fork (D136, ADR 0020): estimate_video_cost prices references only once they are uploaded. What it said for a draft with reference videos is kept here
// by the hash of the draft's manifest, so the next quote of the same draft shows that number.
const measured = new Map();
const creditsOf = (r) => { const c = r && r.cost && (r.cost.credits_exact ?? r.cost.credits); return typeof c === 'number' && isFinite(c) ? c : null; };
const pending = new Map();   // state -> { verifier, redirect, client_id, at }
const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function metadata() { if (meta) return meta; needNet(); try { const r = await fetch(BASE + '/.well-known/oauth-authorization-server', { signal: AbortSignal.timeout(8000) }); if (r.ok) { const j = await r.json(); if (j.authorization_endpoint && j.token_endpoint) meta = j; } } catch (e) {} return (meta = meta || META_FALLBACK); }
const form = (o) => new URLSearchParams(o).toString();
const NET_MS = 120e3, UP_MS = 600e3;   // fork (D120, ADR 0018 R4): one request, one upload
async function tokenCall(body) { const m = await metadata(), r = await fetch(m.token_endpoint, { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: form(body) }); const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) { const e = new Error('Higgsfield did not accept the sign-in' + (j.error ? ' (' + j.error + ')' : '') + '.'); e.oauth = j.error || r.status; throw e; } return j; }
// fork.8 review (M4): tokens are written only while no sign-out happened since the sign-in or refresh began (gen)
const store = (tok, old = {}, gen = generation('higgsfield')) => setJsonIf('higgsfield', { ...old, access_token: tok.access_token, refresh_token: tok.refresh_token || old.refresh_token || null, expires_at: tok.expires_in ? Date.now() + tok.expires_in * 1000 : null, saved: new Date().toISOString() }, gen);

/** Step 1 of the sign-in: returns the URL the user opens in their browser. `redirect` is this helper's callback. */
export async function connectStart(redirect) {
  const m = await metadata(), saved = (await getJson('higgsfield')) || {};
  let client_id = saved.client && saved.client.redirect === redirect ? saved.client.id : null;
  if (!client_id) {
    if (!m.registration_endpoint) throw new Error('Higgsfield offers no client registration, so the helper cannot sign in.');
    const r = await fetch(m.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ client_name: 'Seedance 3D Blockout Editor (local helper)', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: SCOPE }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.client_id) throw new Error('Higgsfield refused to register this helper as a sign-in client (' + (j.error || r.status) + ').');
    client_id = j.client_id; await setJson('higgsfield', { ...saved, client: { id: client_id, redirect } });
  }
  const verifier = b64u(crypto.randomBytes(48)), state = b64u(crypto.randomBytes(24)), challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
  for (const [k, v] of pending) if (Date.now() - v.at > 15 * 60e3) pending.delete(k);
  pending.set(state, { verifier, redirect, client_id, at: Date.now(), gen: generation('higgsfield') });
  return { url: m.authorization_endpoint + '?' + form({ response_type: 'code', client_id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', state, scope: SCOPE, resource: ENDPOINT }) };
}
/** Step 2: the browser came back to the helper with ?code=&state=. */
export async function connectFinish(code, state) {
  const p = pending.get(state); if (!p || !code) throw new Error('This sign-in link is not valid any more. Start again from the editor.'); pending.delete(state);
  const tok = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: p.redirect, client_id: p.client_id, code_verifier: p.verifier, resource: ENDPOINT });
  try { await withLock('higgsfield', async () => store(tok, { ...((await getJson('higgsfield')) || {}), client: { id: p.client_id, redirect: p.redirect } }, p.gen)); } catch (e) { if (e.removed) throw new Error('You signed out of Higgsfield while this sign-in was on its way, so it was not kept. Sign in again if you want to.'); throw e; }
  session = null;
}
export async function disconnect() { bumpGeneration('higgsfield'); pending.clear(); session = null; await withLock('higgsfield', () => delSecret('higgsfield')); }   // fork.8 review (M4): open sign-ins and refreshes lose

async function token(force) {
  const gen = generation('higgsfield'), s = await getJson('higgsfield'); if (!s || !s.access_token) throw new Error('Higgsfield is not connected. Connect it in the editor first. Nothing was charged.');
  if (!force && (!s.expires_at || s.expires_at - Date.now() > 60e3)) return s.access_token;
  if (!s.refresh_token || !s.client) throw new Error('The Higgsfield sign-in has expired. Connect it again in the editor. Nothing was charged.');
  let tok; try { tok = await tokenCall({ grant_type: 'refresh_token', refresh_token: s.refresh_token, client_id: s.client.id, resource: ENDPOINT }); } catch (e) { throw new Error('The Higgsfield sign-in has expired. Connect it again in the editor. Nothing was charged.'); }
  try { await withLock('higgsfield', () => store(tok, s, gen)); } catch (e) { if (e.removed) throw new Error('Higgsfield is not connected: you signed out. Nothing was charged.'); throw e; }
  session = null; return tok.access_token;
}
// one tool call; a refused token is refreshed once and the call repeated
// fork (D120, ADR 0018 R3): `guard` marks the paid call. The guard runs directly before that one request, the request is never repeated (a 401 is a
// definitive refusal, like a JSON-RPC "unknown method" or "invalid params"), and everything else is left as it is: ambiguous for the helper.
const RPC_REFUSED = [-32601, -32602];
async function call(tool, args, guard = null) {
  needNet();
  for (let attempt = 0; ; attempt++) {
    const t = await token(attempt > 0);
    try { if (!session) session = await mcpOpen(ENDPOINT, t, 'blockout-editor-bridge', NET_MS); const sig = guard ? await guard() : null; /* round 4 (F4): token and session are there before the guard; the paid request ends with the attempt's deadline */ return await mcpCall(ENDPOINT, tool, args, t, session, guard ? paidSignal(sig, NET_MS) : NET_MS); }
    catch (e) { session = null; if (guard) { if (e.status === 401) { let renewed = false; try { await token(true); renewed = true; } catch (e2) {} throw new Refused(renewed ? 'The Higgsfield sign-in had run out and was renewed. Nothing was sent or charged: do it again.' : 'Higgsfield did not accept the sign-in. Connect it again in the editor. Nothing was charged.', { code: 401 }); } if (RPC_REFUSED.includes(e.rpc)) throw new Refused('Higgsfield refused the request (' + String(e.message || '').slice(0, 160) + '). Nothing was charged.', { code: e.rpc }); throw e; }
      if (e.status === 401 && attempt === 0) continue; if (/fetch failed/i.test(String(e.message))) throw new Error('Higgsfield could not be reached (' + ((e.cause && e.cause.code) || 'network') + ').'); if (e.status === 401) throw new Error('Higgsfield did not accept the sign-in. Connect it again in the editor. Nothing was charged.'); throw e; }
  }
}

const EXT_KIND = { 'video/mp4': 'video', 'video/quicktime': 'video', 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'audio/mpeg': 'audio', 'audio/mp3': 'audio', 'audio/wav': 'audio', 'audio/x-wav': 'audio', 'audio/wave': 'audio', 'audio/mp4': 'audio', 'audio/x-m4a': 'audio', 'audio/m4a': 'audio' };
async function upload(file, type, name) {
  const u = await call('media_upload', { filename: name, content_type: type }), slot = (u.uploads && u.uploads[0]) || u, putUrl = slot.upload_url || dig(u, /upload_url/i), mediaId = slot.media_id || dig(u, /media_id/i);
  if (!putUrl || !mediaId) throw new Error('Higgsfield did not give an upload link.');
  // the signed link covers content-type, host and if-none-match; without a browser-like agent the upload host answers 403
  const put = await fetch(putUrl, { method: 'PUT', headers: { 'content-type': slot.content_type || type, 'if-none-match': '*', 'user-agent': 'curl/8.9.1', accept: '*/*' }, body: fs.readFileSync(file), signal: AbortSignal.timeout(UP_MS) });
  if (!put.ok) throw new Error('The upload to Higgsfield was refused (' + put.status + ').');
  await call('media_confirm', { type: EXT_KIND[type] || 'image', media_id: mediaId });
  return mediaId;
}
// D158 (Masterprompt 4 AK15): the models. Happy Wan and Happy Wan Prime take up to 10 video references, 45 s in all (models_explore,
// 18.12.2026). They have no draft and no finalize: the run is made at 480p and is the result. The price is only taken live
// (estimate_video_cost); without it nothing is sent.
const words = { video: (n = 1) => 'video ' + n, image: (n) => 'image ' + n, audio: (n) => 'audio ' + n };
const HW = { happy_wan: 'Happy Wan', happy_wan_prime: 'Happy Wan Prime' }, isHW = (m) => Object.prototype.hasOwnProperty.call(HW, String(m || ''));
export const MODELS = [
  { id: MODEL, label: 'Seedance 2.5', family: 'seedance', takesVideoRef: true, maxSecs: 30, resolutions: ['480p', '1080p', '4k'], tested: '2026-11-23, d20261123-222737', source: 'Higgsfield MCP generate_video, model seedance_2_5' },
  ...Object.entries(HW).map(([id, label]) => ({ id, label, family: 'happywan', takesVideoRef: true, maxSecs: 45, resolutions: ['480p'], draftRes: '480p', finalize: false, tested: null, tags: words,
    limits: { secs: [4, 45], images: 50, videos: 10, videoSecs: 45.01, audios: 10, audioSecs: 45, promptChars: 20000 }, source: 'Higgsfield MCP models_explore, ' + id + ' (18.12.2026)' })),
];
// generate_video params for a draft; media values are media ids (or placeholders for a dry run)
// vids: the media of videosOf(job), in that order (the blockout first)
function params(job, vids, imgs, auds) {
  const media = [...vids.map((v) => ({ role: 'video_references', value: v })), ...imgs.map((v) => ({ role: 'image_references', value: v })), ...auds.map((v) => ({ role: 'audio_references', value: v }))];
  if (isHW(job.model)) return { model: job.model, mode: 'generate', prompt: job.prompt, duration: job.secs, resolution: '480p', aspect_ratio: '16:9', medias: media };   // D158
  return { model: MODEL, mode: 'omni_reference', prompt: job.prompt, duration: job.secs, aspect_ratio: '16:9', draft: true, count: 1,
    medias: [...vids.map((v) => ({ role: 'video_references', value: v })), ...imgs.map((v) => ({ role: 'image_references', value: v })), ...auds.map((v) => ({ role: 'audio_references', value: v }))] };
}
const jobIdOf = (g) => { const a = g && (g.job_ids || g.jobs || g.results); if (Array.isArray(a) && a.length) return typeof a[0] === 'string' ? a[0] : a[0].job_id || a[0].id; return dig(g, /^job_id$|^id$|request_id/i); };

export const adapter = {
  id: 'higgsfield', label: 'Higgsfield', unit: 'credits', mode: 'api', plans: null, credit: null, models: MODELS /* D158 */,
  draft: { resolution: '480p' }, finalizeTo: ['1080p', '4k'],
  limits: { secs: [4, 30], images: 30, videos: 10, audios: 10, audioSecs: null, promptChars: null },
  refVideoPrice: 'after-upload',   // fork (D136): the quote cannot name what a reference video adds; submit asks after the uploads
  tags: { video: (n = 1) => '@Video' + n, image: (n) => '@Image' + n, audio: (n) => '@Audio' + n },
  hint: 'Uses the plan credits of your Higgsfield subscription (sign-in through Higgsfield\'s MCP). The dollar balance of the Higgsfield API is never used.',
  idem: (id) => 's3dbe-' + id + '-' + Date.now().toString(36),

  async auth() { const s = await getJson('higgsfield'); return s && s.access_token ? { set: true, kind: 'oauth', label: 'Signed in', since: s.saved || null, how: '' } : { set: false, kind: 'oauth', how: 'Sign in to Higgsfield in your browser. The editor only keeps the sign-in token, outside this project folder.' }; },
  async check() { try { const b = await call('balance', {}); return { ok: true, balance: typeof b.credits === 'number' ? b.credits : null, plan: b.subscription_plan_type || null }; } catch (e) { return { ok: false, reason: String(e.message || e) }; } },

  async price({ secs, kind = 'draft', resolution = '1080p', jobId = null, manifestHash = null, model = MODEL }) {
    if (isHW(model)) { if (kind === 'finalize') return { amount: null, unit: 'credits', estimate: true, live: false, source: HW[model] + ' has no finalize: the run is the result.' };   // D158
      if (manifestHash && measured.has(manifestHash)) return { amount: measured.get(manifestHash), unit: 'credits', estimate: true, live: true, source: 'Higgsfield estimate_video_cost for this run with its reference videos uploaded, read at its last send attempt.' };
      try { const c = creditsOf(await call('estimate_video_cost', { params: { model, mode: 'generate', duration: secs, resolution: '480p', aspect_ratio: '16:9' } })); if (c != null) return { amount: c, unit: 'credits', estimate: true, live: true, source: 'Higgsfield estimate_video_cost, read live (' + HW[model] + ', 480p, without the reference videos). The blockout\'s seconds may be billed too: the send asks again after the uploads and stops if it is more.' }; } catch (e) {}
      return { amount: null, unit: 'credits', estimate: true, live: false, source: 'Higgsfield named no price for ' + HW[model] + '. Sign in to Higgsfield; without a live price nothing is sent.' }; }
    if (kind === 'draft' && manifestHash && measured.has(manifestHash)) return { amount: measured.get(manifestHash), unit: 'credits', estimate: true, live: true, source: 'Higgsfield estimate_video_cost for this draft with its reference videos uploaded, read at its last send attempt. The real cost is on the job.' };   // fork (D136)
    const p = kind === 'finalize' ? { model: MODEL, draft_job_id: jobId || '<draft job id>', resolution } : { model: MODEL, mode: 'omni_reference', draft: true, duration: secs, aspect_ratio: '16:9' };
    if (!(kind === 'finalize' && !jobId)) { try { const r = await call('estimate_video_cost', { params: p }), c = r && r.cost && (r.cost.credits_exact ?? r.cost.credits); if (typeof c === 'number') return { amount: c, unit: 'credits', estimate: true, live: true, source: 'Higgsfield estimate_video_cost, read live for this request. Reference files can change the final charge; the real cost is on the job.' }; } catch (e) {} }
    const rate = kind === 'finalize' ? (resolution === '4k' ? null : SAVED['1080p']) : SAVED.draft;
    return rate == null ? { amount: null, unit: 'credits', estimate: true, live: false, source: 'No saved rate for 4K. Connect Higgsfield to read the live price.' } : { amount: rate * secs, unit: 'credits', estimate: true, live: false, source: 'Not read live: ' + SAVED.note + '. Connect Higgsfield for the live price.' };
  },

  buildRequest(job) {
    const ph = (x) => `<media id of the upload of ${x.ph}>`;
    return { uploads: [...videosOf(job), ...job.images, ...job.audios].map((x) => ({ file: x.label, type: x.type, mcp: 'media_upload (signed PUT), then media_confirm' })),
      mcp: { url: ENDPOINT, tool: 'generate_video', arguments: { params: params(job, videosOf(job).map(ph), job.images.map(ph), job.audios.map(ph)) } }, auth: 'OAuth sign-in (plan credits). No API key, no dollar balance.' };
  },

  async submit(job, on) {
    if (typeof on.paid !== 'function') throw new Error('This send has no guard for its paid request. Nothing was sent.');
    const vids = [], imgs = [], auds = [];
    for (const [i, v] of videosOf(job).entries()) { on.status('upload', i ? 'Uploading ' + v.tag + ' to Higgsfield' : 'Uploading the blockout to Higgsfield'); vids.push(await upload(v.file, v.type, v.name)); }
    for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Higgsfield' : 'Uploading ' + r.tag + ' to Higgsfield'); imgs.push(await upload(r.file, r.type, r.name)); }
    for (const r of job.audios) { on.status('upload', 'Uploading ' + r.tag + ' to Higgsfield'); auds.push(await upload(r.file, r.type, r.name)); }
    // fork (D136, ADR 0020): with a reference video the price is asked once more, for exactly the request that follows, before the guard. More than the
    // page showed, or no price at all: the send stops here. Nothing was paid; the number is kept, so the next quote of this draft shows it.
    if (vids.length > 1 || isHW(job.model)) { on.status('price', 'Asking Higgsfield for the price with the reference videos'); let real = null; try { real = creditsOf(await call('estimate_video_cost', { params: params(job, vids, imgs, auds) })); } catch (e) {}
      if (real == null) throw new Error('Higgsfield named no price for this draft with its reference videos, so it was not sent. Nothing was charged. Try again, or remove the reference videos.');
      if (job.manifestHash) { measured.set(job.manifestHash, real); if (measured.size > 200) measured.delete(measured.keys().next().value); }
      const shown = job.quoted && typeof job.quoted.amount === 'number' && job.quoted.unit === 'credits' ? job.quoted.amount : null;
      if (shown == null || real > shown) throw new Error('With its reference videos Higgsfield prices this draft at ' + real + ' credits; the page showed ' + (shown == null ? 'no price' : shown + ' credits') + '. Nothing was sent or charged. Look at the price again: it now shows ' + real + ' credits.'); }
    on.status('generate', isHW(job.model) ? 'Starting the ' + HW[job.model] + ' run' : 'Starting the Seedance 2.5 draft');
    const g = await call('generate_video', { params: params(job, vids, imgs, auds) }, on.paid);   // fork (D120): guarded, typed
    if (g && g.unlim_choice) throw new Refused('Higgsfield asked which balance to use and submitted nothing. Nothing was charged.', { code: 'unlim_choice' });
    const id = jobIdOf(g); if (!id) throw new Error('Higgsfield did not return a job id. Check Higgsfield before sending again: a job may exist.');
    return accepted(id, isHW(job.model) ? 'mcp@' + job.model : 'mcp', { created_at: new Date().toISOString() });   // D158: the model rides in "via"
  },

  async poll(rec) {
    const r = await call('jobs_wait', { jobs: [{ index: 0, job_id: rec.id }], timeout_seconds: 10 }), j = (r.jobs && r.jobs[0]) || (r.results && r.results[0]) || r, st = String(j.status || dig(j, /^status$/i) || '');
    if (/complete|succe|done|finish/i.test(st)) return { state: 'succeeded', text: st, url: j.url || j.result_url || j.raw_url || j.rawUrl || dig(j, /^(raw_?)?url$|result_url|video_url/i), info: { status: st, cost: j.credits ?? j.cost ?? undefined, unit: 'credits' } };
    if (/fail|nsfw|ip_detected|cancel|error|expire|not_found/i.test(st)) return { state: 'failed', text: st, error: (j.error && (j.error.message || j.error)) || 'Higgsfield stopped the job (' + st + ').' };
    return { state: 'running', text: st || 'waiting', quiet: false, wait: 5 };
  },

  // Finalize: the same take at 1080p (or 4K), from the draft's job id, within seven days.
  async finalize(rec, res, draftId, on) {   // fork (D120): on.paid is the guard, the end is typed like a send's
    if (/^mcp@/.test(String(rec && rec.via))) throw new Error((HW[String(rec.via).slice(4)] || 'This model') + ' has no finalize at Higgsfield: the run is the result. Nothing was sent or charged.');   // D158
    if (!on || typeof on.paid !== 'function') throw new Error('This finalize has no guard for its paid request. Nothing was sent.');
    await call('balance', {});   // free: a sign-in that ran out is renewed here, because the paid request below is never repeated
    const g = await call('generate_video', { params: { model: MODEL, draft_job_id: rec.id, resolution: res } }, on.paid), id = jobIdOf(g);
    if (g && g.unlim_choice) throw new Refused('Higgsfield asked which balance to use and submitted nothing. Nothing was charged.', { code: 'unlim_choice' });
    if (!id) throw new Error('Higgsfield did not return a job id. Check Higgsfield before finalizing again: a job may exist.'); return accepted(id, 'mcp');
  },
};
