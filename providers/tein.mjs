// Tein adapter: Seedance 2.5 through the Tein API (https://api.tein.ai) with Tein's MCP as fallback.
// This is the upstream send path of v0.1.5, moved out of bridge.mjs behind the provider interface (see index.mjs).
// The requests, the REST-then-MCP order, the idempotency keys and the error texts are unchanged.
// The Seedream 5.5 picture code in bridge.mjs still uses the transport exported here.
import fs from 'node:fs';
import { getSecret, setSecret, delSecret, setSecretIf, generation, bumpGeneration, withLock } from '../keystore.mjs';
import { needNet, testBase, noteSecret, upstream, videosOf /* fork (D136, ADR 0020) */ } from './runtime.mjs';
import { Refused, accepted, paidSignal } from './outcome.mjs';   // fork (D120, ADR 0018 R3): typed outcomes of the paid call

export const TEIN = testBase('TEIN_API_BASE', 'https://api.tein.ai'), MODEL = 'seedance-2-5', MCP = testBase('TEIN_MCP_BASE', 'https://mcp.tein.ai/seedance-2-5');
let rpcId = 1;

// ---- key
export const KEY_RE = /^sk_(live|test)_[0-9a-f]{64}$/;
export async function getKey() { const s = await getSecret('tein'); return s ? { key: s.value, store: s.store === 'dpapi' ? 'file' : s.store } : null; }
export async function setKey(k) { if (typeof k !== 'string' || !KEY_RE.test(k)) throw new Error('That does not look like a Tein API key (sk_live_ or sk_test_ followed by 64 characters)'); const st = await setSecret('tein', k); return st === 'dpapi' ? 'file' : st; }
export const delKey = () => { bumpGeneration('tein'); return withLock('tein', () => delSecret('tein')); };   // fork.8 review (M4): wins over a save on its way
// fork.8 review (L6): the last four characters only from a key of 12 characters on (TEIN_API_KEY can be anything)
export const keyStatus = async () => { const k = await getKey(); return k ? { set: true, last4: k.key.length >= 12 ? k.key.slice(-4) : null, store: k.store, test: k.key.startsWith('sk_test_') } : { set: false }; };
// fork.8 review (M3): Settings saves a key only after Tein answered for THIS key (the candidate, not the saved or the environment one),
// one save or removal at a time; a refused key changes nothing, the working key stays. Saved unchecked only when Tein could not answer.
const REFUSE = ['missing_api_key', 'invalid_api_key', 'read_only_key', 'account_suspended'];
export async function saveKey(k, { net = true } = {}) {
  k = String(k == null ? '' : k).trim();
  if (!KEY_RE.test(k)) return { error: 'That does not look like a Tein API key (sk_live_ or sk_test_ followed by 64 characters 0-9 and a-f). Nothing was saved.' };
  noteSecret(k);
  return withLock('tein', async () => {
    const gen = generation('tein'); let checked = false, unchecked = null;
    if (!net) unchecked = 'the network is switched off in this helper';
    else { let r = null; try { r = await tein('/v1/jobs?limit=1', k, { signal: AbortSignal.timeout(10000) }); } catch (e) { unchecked = 'Tein could not be reached'; }
      if (r && r.ok) checked = true;
      else if (r && (r.status >= 500 || r.status === 429)) unchecked = 'Tein answered ' + r.status;
      else if (r) { const code = r.json && r.json.error && r.json.error.code; return { refused: true, error: (REFUSE.includes(code) || r.status === 401 || r.status === 403 ? 'Tein did not accept this key (' + teinErr(r) + ').' : 'Tein did not confirm this key (' + teinErr(r) + ').') + ' Nothing was saved; a key you had saved before is kept.' }; } }
    try { const store = await setSecretIf('tein', k, gen); return { ok: true, checked, unchecked, store: store === 'dpapi' ? 'file' : store }; }
    catch (e) { if (e.removed) return { error: 'The Tein key was removed while this one was being checked, so nothing was saved.', removed: true }; throw e; }
  });
}

// ---- transport and plain-language errors
const PLAIN = { missing_api_key: 'No API key was sent.', invalid_api_key: 'Tein did not accept the API key.', insufficient_credits: 'Not enough credits in the workspace. Nothing was charged.', key_limit_reached: 'This API key reached its spending limit. Nothing was charged.', read_only_key: 'This is a read-only key. Use an inference key.',
  direct_api_not_enabled: 'Direct API calls are not enabled for this workspace.', account_suspended: 'The Tein account is suspended.', workspace_paused: 'The Tein workspace is paused.', role_cannot_run: 'This account role cannot run jobs.', creative_mode_restricted: 'Creative mode is not available for this workspace.',
  request_in_progress: 'Tein is still admitting this request. Try again in a few seconds.', draft_expired: 'Draft expired. Make a new draft.', rate_limited: 'Too many requests. Wait a moment and try again. Nothing was charged.', concurrency_limit_exceeded: 'Too many jobs are running at once on this plan. Try again shortly.', capacity: 'No capacity right now. Nothing was charged. Try again.',
  content_blocked: 'Blocked by content moderation. Nothing was charged.', face_detected: 'A reference shows a real face. Nothing was charged.', copyright_blocked: 'Refused for copyright. Nothing was charged.', task_type_mismatch: 'The inputs do not fit this task. Nothing was charged.', invalid_input: 'Tein could not read the reference video. Nothing was charged.',
  expired: 'The job ran past its time limit. Nothing was charged.', server_error: 'Something failed on Tein\'s side. Nothing was charged.', cancelled: 'The job was cancelled. Nothing was charged.' };
export const plain = (code, msg) => PLAIN[code] || (code === 'invalid_params' ? 'Tein refused a field: ' + upstream(msg || '') + ' Nothing was charged.' : upstream(msg || code || 'Unknown error'));   // fork.8 review (M1): Tein's own text redacted and capped
export const dig = (o, re, depth = 0) => { if (!o || typeof o !== 'object' || depth > 6) return null; for (const k of Object.keys(o)) if (re.test(k) && typeof o[k] === 'string' && o[k]) return o[k]; for (const k of Object.keys(o)) { const v = dig(o[k], re, depth + 1); if (v) return v; } return null; };
export async function tein(pathname, key, init = {}) { needNet(); const r = await fetch(TEIN + pathname, { signal: AbortSignal.timeout(NET_MS) /* fork (D120, R4) */, ...init, headers: { ...(init.headers || {}), ...(key ? { authorization: 'Bearer ' + key } : {}) } }); const j = await r.json().catch(() => ({})); return { status: r.status, ok: r.ok, json: j, retry: Number(r.headers.get('retry-after')) || 0 }; }
const NET_MS = 120e3, UP_MS = 600e3;   // fork (D120, ADR 0018 R4): one request, one upload
export const teinErr = (r) => { const e = r.json && r.json.error; return typeof e === 'string' ? plain(r.json.code, e) : e ? plain(e.code, e.message) : 'HTTP ' + r.status; };
async function mcpPost(msg, key, session, ep = MCP, signal = null) { needNet(); const r = await fetch(ep, { method: 'POST', signal: signal || AbortSignal.timeout(NET_MS) /* fork (D120, R4) */, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(key ? { authorization: 'Bearer ' + key } : {}), ...(session ? { 'mcp-session-id': session } : {}) }, body: JSON.stringify(msg) });
  const text = await r.text(); let j = null; if ((r.headers.get('content-type') || '').includes('event-stream')) { for (const line of text.split('\n')) if (line.startsWith('data:')) { try { j = JSON.parse(line.slice(5)); } catch (e) {} } } else { try { j = JSON.parse(text); } catch (e) {} } return { status: r.status, json: j, session: r.headers.get('mcp-session-id') || session }; }
export async function mcpOpen(key, ep = MCP) { const r = await mcpPost({ jsonrpc: '2.0', id: rpcId++, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'blockout-editor-bridge', version: '1' } } }, key, null, ep); if (r.status >= 400) throw new Error(r.status === 401 ? plain('invalid_api_key') : 'Tein MCP answered ' + r.status);
  await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' }, key, r.session, ep).catch(() => {}); return r.session; }
export async function mcpCall(tool, args, key, session, ep = MCP, signal = null) { const r = await mcpPost({ jsonrpc: '2.0', id: rpcId++, method: 'tools/call', params: { name: tool, arguments: args } }, key, session, ep, signal); if (r.status === 401) throw Object.assign(new Error(plain('invalid_api_key')), { status: 401 }); if (!r.json) throw new Error('Tein MCP answered ' + r.status);   // fork (D120): status and code stay on the error, the adapter decides by them, never by the words
  if (r.json.error) throw Object.assign(new Error(plain(r.json.error.data && r.json.error.data.code, r.json.error.message)), { code: (r.json.error.data && r.json.error.data.code) || null }); const res = r.json.result || {}; let out = res.structuredContent || null; if (!out && Array.isArray(res.content)) for (const c of res.content) if (c.type === 'text') { try { out = JSON.parse(c.text); } catch (e) { out = { text: c.text }; } break; }
  out = out || {}; if (res.isError) { const e = out.error || out; throw Object.assign(new Error(plain(e.code, e.message || out.text)), { code: e.code || null }); } return out; }
// Tein's MCP answers are Markdown text, not JSON (read from the server's executor, origin/stg, 14 Nov 2026): "**Upload link ready** ... curl ... "<put url>" ... upload_key: "<key>"",
// "**File uploaded to Tein** - **URL:** <url>", "- **Request ID:** `<id>`", "- **Status:** Succeeded", "- **Cost:** $0.02", "**Image URL:** <url>", "**Video:** <url>". JSON answers are read with dig first.
const MD = { put: /--data-binary @\S+ "(https?:\/\/[^"]+)"/, upKey: /upload_key: "([^"]+)"/, url: /\*\*URL:\*\*\s*(\S+)/, rid: /Request ID:\*\*\s*`([^`]+)`/, status: /\*\*Status:\*\*\s*([A-Za-z_ ]+?)\s*(?:\n|$)/, image: /\*\*Image URL:\*\*\s*(\S+)/, video: /\*\*Video:\*\*\s*(\S+)/, cost: /\*\*Cost:\*\*\s*\$?([\d.]+)/ };
export const mdf = (o, k) => { const t = o && typeof o.text === 'string' ? o.text : '', m = MD[k].exec(t); return m ? m[1] : null; };
export async function restUpload(k, file, type, name) { const up = await tein('/v1/uploads', k.key, { method: 'POST', signal: AbortSignal.timeout(UP_MS), headers: { 'content-type': type, 'x-filename': name }, body: fs.readFileSync(file) }); if (!up.ok || !up.json.url) { const e = new Error('Upload refused: ' + teinErr(up)); e.code = up.json && up.json.error && up.json.error.code; e.http = up.status; throw e; } return up.json.url; }
export async function mcpUpload(k, ses, bytes, type, name, ep = MCP) { const u1 = await mcpCall('upload_asset', { filename: name, byte_size: bytes.length, content_type: type }, k.key, ses, ep), putUrl = dig(u1, /put|upload_url|presigned|^url$/i) || mdf(u1, 'put'), upKey = dig(u1, /upload_key|^key$/i) || mdf(u1, 'upKey'); if (!putUrl || !upKey) throw new Error('Tein did not give an upload link.');
  const put = await fetch(putUrl, { method: 'PUT', headers: { 'content-type': type }, body: bytes, signal: AbortSignal.timeout(UP_MS) }); if (!put.ok) throw new Error('The upload was refused (' + put.status + ').'); const u2 = await mcpCall('upload_asset', { upload_key: upKey }, k.key, ses, ep), url = dig(u2, /^url$|signed|file_url/i) || mdf(u2, 'url'); if (!url) throw new Error('Tein did not return the uploaded file link.'); return url; }

// ---- the exact generate bodies (REST and MCP) for a draft; uploads are given as their URLs (or, for a dry run, as placeholders)
// fork (D136, ADR 0020): rv = the reference videos after the blockout, [{ url, role, tag }]. Only with one of them the request names roles, by tag:
// @Video1 is the blockout (coarse or fine, as the prompt's first line says), a motion video is "motion"; a voicesheet has no role at Tein.
export function genBodies(prompt, secs, idem, id, vurl, iurls, aurls, fit, rv = []) {
  const more = vurl ? rv : [], vids = vurl ? [vurl, ...more.map((v) => v.url)] : [];
  const roles = more.length ? { '@Video1': /fine-blockout/i.test(String(prompt || '').split('\n')[0]) ? 'blockout_fine' : 'blockout_coarse', ...Object.fromEntries(more.filter((v) => v.role === 'motion').map((v) => [v.tag, 'motion'])) } : undefined;   // no role field without a reference video: the prompt's own first line says coarse blockout (the format that worked on 14 Nov 2026)
  const rest = { model: MODEL, prompt, ...(vurl ? { reference_video: vids } : {}), reference_roles: roles, ...(iurls.length ? { reference_image: iurls } : {}), ...(aurls.length ? { reference_audio: aurls } : {}), ...(fit ? { auto_fit_images: true } : {}), draft: true, ratio: '16:9', duration: secs, pass_faces: true, metadata: { draft: id }, idempotency_key: idem };
  const mcp = { model: MODEL, mode: 'multi_reference', prompt, ...(vurl ? { videos: vids } : {}), reference_roles: roles, ...(iurls.length ? { images: iurls } : {}), ...(aurls.length ? { audios: aurls } : {}), ...(fit ? { auto_fit_images: true } : {}), duration: secs, aspect_ratio: '16:9', draft: true, pass_faces: true, idempotency_key: idem };
  return { rest, mcp }; }

// ---- price: the public, keyless, read-only price list, cached for an hour (TEIN_PRICING=0 stops even that)
// price board used only when the live price cannot be read: per billed second. draft480 = with a reference video, draft480img = 480p Omni Reference without a video (frames mode).
export const BOARD = { date: '2026-10-01', draft480: { Starter: 0.0755, Plus: 0.0717, Scale: 0.0702 }, draft480img: { Starter: 0.124, Plus: 0.1178, Scale: 0.1174 }, finalize1080: { Starter: 0.4218, Plus: 0.4008, Scale: 0.3780 }, finalize4k: { Starter: 0.8103, Plus: 0.7090, Scale: 0.6673 } };
export const PRICING = process.env.TEIN_PRICING !== '0'; let priceCache = null;   // fork (D121): exported, the helper's picture price reads the same switch
function boardFrom(j) { const m = j && j.board && (j.board.models || []).find((x) => x.model === MODEL), pick = (res, vid = true) => { const v = m && m.variants.find((x) => x.resolution === res && x.task === 'omni' && !!x.withVideo === vid); const d = v && (v.draft || v.price); return d ? { Starter: d.starter, Plus: d.plus, Scale: d.scale } : null; }, a = pick('480p'), ai = pick('480p', false), b = pick('1080p'), c = pick('4k'); return a ? { date: j.board.generated || j.board.checked, draft480: a, draft480img: ai || BOARD.draft480img, finalize1080: b || BOARD.finalize1080, finalize4k: c || BOARD.finalize4k } : null; }
export async function livePrice() { if (priceCache && Date.now() - priceCache.at < 3600e3) return priceCache.v; if (!PRICING) return { live: false, off: true, board: BOARD };
  try { const r = await fetch(TEIN + '/v1/pricing/models?model=' + MODEL, { signal: AbortSignal.timeout(8000) }), b = r.ok ? boardFrom(await r.json()) : null; if (b) { priceCache = { at: Date.now(), v: { live: true, board: b } }; return priceCache.v; } } catch (e) {} return { live: false, board: BOARD }; }
// Tein's rule for a job with a reference video; a picture reference (frames mode) bills the output seconds only.
export const billedSeconds = (refSecs, outSecs, frames) => (frames ? outSecs : Math.max(Math.ceil(refSecs * 10) / 10 + outSecs, outSecs + Math.ceil((2 / 3) * outSecs)));

const PLANS = ['Starter', 'Plus', 'Scale'];

// ---- D158 (Masterprompt 1 AK11 to AK17, Masterprompt 4 AK15): the models this adapter sends to. Seedance 2.5 is the default and keeps the
// REST-then-MCP path above. HappyWan goes through its own MCP endpoint (https://mcp.tein.ai/<model>, tools generate_video, upload_asset,
// get_generation_status, read with tools/list on 18.12.2026): mode multi_reference, the blockout in videos, references named in words
// ("video 1", "image 1"). It has no draft and no finalize: the run is made at 480p and that is the result.
// Prices: GET /v1/pricing/models (the API channel) names more per second than the MCP channel's list ($0.0454 against $0.03 at 480p on
// 18.12.2026). Which one a run through the MCP endpoint is billed at is not documented, so the editor shows the higher one; the real cost is on the job.
const HW = { 'happywan-standard': { label: 'HappyWan Standard', board: { Starter: 0.0454, Plus: 0.044, Scale: 0.0414 } }, 'happywan-prime': { label: 'HappyWan Prime', board: { Starter: 0.066, Plus: 0.064, Scale: 0.0602 } } };
const HW_DATE = '2026-12-18';   // the saved 480p rates of HW per plan, read from GET /v1/pricing/models on that day (board of 2026-10-01)
const words = { video: (n = 1) => 'video ' + n, image: (n) => 'image ' + n, audio: (n) => 'audio ' + n };
const HW_LIMITS = { secs: [4, 45], images: 50, videos: 10, videoSecs: 45.01 /* "45 s or less in all", the blockout counts */, audios: 10, audioSecs: 45, promptChars: 20000 };
export const MODELS = [
  { id: MODEL, label: 'Seedance 2.5', family: 'seedance', takesVideoRef: true, maxSecs: 30, resolutions: ['480p', '1080p', '4k'], tested: '2026-11-24, d20261124-195808', source: 'Tein API, model seedance-2-5' },
  ...Object.entries(HW).map(([id, h]) => ({ id, label: h.label, family: 'happywan', takesVideoRef: true, maxSecs: 45, resolutions: ['480p'], draftRes: '480p', finalize: false, tested: null, tags: words, limits: HW_LIMITS,
    source: 'Tein MCP https://mcp.tein.ai/' + id + ' (tools/list, 18.12.2026); price from GET /v1/pricing/models?model=' + id })),
];
const isHW = (m) => Object.prototype.hasOwnProperty.call(HW, String(m || ''));
const mcpOf = (m) => (isHW(m) ? MCP.replace(/seedance-2-5$/, m) : MCP);   // a test base (TEIN_MCP_BASE) serves every model at its one address
const hwCache = new Map();
async function hwRate(m, plan) { const c = hwCache.get(m); let v = c && Date.now() - c.at < 3600e3 ? c.v : null;
  if (!v) { v = { live: false, board: HW[m].board };
    if (PRICING) { try { const r = await fetch(TEIN + '/v1/pricing/models?model=' + m, { signal: AbortSignal.timeout(8000) }), j = r.ok ? await r.json() : null, x = j && j.board && (j.board.models || []).find((y) => y.model === m), vr = x && x.variants.find((y) => y.resolution === '480p'), pr = vr && vr.price;
      if (pr && ['starter', 'plus', 'scale'].every((k) => typeof pr[k] === 'number')) v = { live: true, board: { Starter: pr.starter, Plus: pr.plus, Scale: pr.scale } }; } catch (e) {} }
    hwCache.set(m, { at: Date.now(), v }); }
  return { live: v.live, rate: v.board[PLANS.includes(plan) ? plan : 'Starter'] }; }
// the generate_video arguments of a HappyWan run; urls of the uploads (or placeholders for a dry run)
const hwArgs = (job, vids, imgs, auds) => ({ mode: 'multi_reference', prompt: job.prompt, duration: job.secs, resolution: '480p', aspect_ratio: '16:9', ...(vids.length ? { videos: vids } : {}), ...(imgs.length ? { images: imgs } : {}), ...(auds.length ? { audios: auds } : {}) });
async function hwSubmit(job, k, on) {
  const ep = mcpOf(job.model), ses = await mcpOpen(k.key, ep), vids = [], imgs = [], auds = [];
  for (const [i, v] of videosOf(job).entries()) { on.status('upload', i ? 'Uploading ' + v.tag + ' to Tein' : 'Uploading the blockout to Tein'); vids.push(await mcpUpload(k, ses, fs.readFileSync(v.file), v.type, v.name, ep)); }
  for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Tein' : 'Uploading ' + r.tag + ' to Tein'); imgs.push(await mcpUpload(k, ses, fs.readFileSync(r.file), r.type, r.name, ep)); }
  for (const r of job.audios) { on.status('upload', 'Uploading ' + r.tag + ' to Tein'); auds.push(await mcpUpload(k, ses, fs.readFileSync(r.file), r.type, r.name, ep)); }
  on.status('generate', 'Starting the ' + HW[job.model].label + ' run');
  const sig = await on.paid(); let g; try { g = await mcpCall('generate_video', hwArgs(job, vids, imgs, auds), k.key, ses, ep, paidSignal(sig, NET_MS)); } catch (e) { if (e && (e.status === 401 || REFUSALS.includes(e.code))) throw new Refused(e.message, { code: e.code || 401 }); throw e; }
  const rid = dig(g, /request_id|^id$|job_id/i) || mdf(g, 'rid'); if (!rid) throw new Error('Tein did not return a job id.');
  return accepted(rid, 'mcp@' + job.model, { created_at: new Date().toISOString() });   // the model rides in "via": poll asks its own endpoint, finalize refuses
}
const FINAL = ['invalid_api_key', 'missing_api_key', 'insufficient_credits', 'key_limit_reached', 'read_only_key', 'account_suspended', 'workspace_paused', 'role_cannot_run', 'invalid_params', 'content_blocked', 'face_detected', 'copyright_blocked'];
// fork (D120, ADR 0018 R3): the answers of Tein that are a definitive refusal of a generate request (nothing was accepted). Everything else is ambiguous.
const REFUSALS = [...FINAL, 'direct_api_not_enabled', 'creative_mode_restricted', 'rate_limited', 'concurrency_limit_exceeded', 'capacity', 'task_type_mismatch', 'invalid_input', 'draft_expired'];
const gated = new Set();   // keys whose workspace has no direct API: their next send goes through the MCP path at once
/** POST /v1/generate, guarded. Refused: HTTP 401 or 403, or HTTP 4xx with a parsed JSON body whose code is in REFUSALS. */
async function paidRest(k, body, on) { const text = JSON.stringify(body), sig = await on.paid(); /* round 4 (F4): nothing is awaited between the guard and this request; it ends with the attempt's deadline */ const gen = await tein('/v1/generate', k.key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, signal: paidSignal(sig, NET_MS) });
  if ((gen.status === 202 || gen.status === 200) && gen.json && gen.json.id) return gen;
  const er = gen.json && gen.json.error, code = typeof er === 'string' ? gen.json.code : er && er.code;
  if (gen.status === 401 || gen.status === 403 || (gen.status >= 400 && gen.status < 500 && REFUSALS.includes(code))) { if (code === 'direct_api_not_enabled') gated.add(k.key); throw new Refused(er ? teinErr(gen) + (code === 'direct_api_not_enabled' ? ' Send again: the editor then uses Tein\'s MCP path.' : '') : 'Tein did not accept the API key (HTTP ' + gen.status + '). Nothing was charged.', { code: code || gen.status }); }
  throw new Error('Tein answered the generate request with HTTP ' + gen.status + ' and no job id' + (code ? ' (' + upstream(String(code)).slice(0, 40) + ')' : '') + '.'); }
/** tool generate_video, guarded. Refused: HTTP 401 on the call, or an error with a code in REFUSALS. */
async function paidMcp(k, ses, args, on) { const sig = await on.paid(); let g; try { g = await mcpCall('generate_video', args, k.key, ses, MCP, paidSignal(sig, NET_MS)); } catch (e) { if (e && (e.status === 401 || REFUSALS.includes(e.code))) throw new Refused(e.message, { code: e.code || 401 }); throw e; }
  const rid = dig(g, /request_id|^id$|job_id/i) || mdf(g, 'rid'); if (!rid) throw new Error('Tein did not return a job id.'); return rid; }
const sessions = new Map();   // key -> MCP session, opened on first use
const sessionOf = async (k) => { if (!sessions.has(k.key)) sessions.set(k.key, await mcpOpen(k.key)); return sessions.get(k.key); };

async function restSubmit(job, k, on) {
  const iu = [], au = [], rv = []; let vurl = null;
  for (const [i, v] of videosOf(job).entries()) { on.status('upload', i ? 'Uploading ' + v.tag + ' to Tein' : 'Uploading the blockout to Tein'); const url = await restUpload(k, v.file, v.type, v.name); if (i) rv.push({ url, role: v.role, tag: v.tag }); else vurl = url; }
  for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Tein' : 'Uploading ' + r.tag + ' to Tein'); iu.push(await restUpload(k, r.file, r.type, r.name)); }
  for (const r of job.audios) { on.status('upload', 'Uploading ' + r.tag + ' to Tein'); au.push(await restUpload(k, r.file, r.type, r.name)); }
  on.status('generate', 'Starting the Seedance 2.5 draft');
  const gen = await paidRest(k, genBodies(job.prompt, job.secs, job.idem, job.id, vurl, iu, au, job.fit, rv).rest, on);   // fork (D120): the guard, then the one paid request, a typed end
  return accepted(gen.json.id, 'rest', { created_at: gen.json.created_at });
}
async function mcpSubmit(job, k, on) {
  const ses = await mcpOpen(k.key), iu = [], au = [], rv = []; let vurl = null; sessions.set(k.key, ses);
  for (const [i, v] of videosOf(job).entries()) { on.status('upload', i ? 'Uploading ' + v.tag + ' to Tein' : 'Uploading the blockout to Tein'); const url = await mcpUpload(k, ses, fs.readFileSync(v.file), v.type, v.name); if (i) rv.push({ url, role: v.role, tag: v.tag }); else vurl = url; }
  for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Tein' : 'Uploading ' + r.tag + ' to Tein'); iu.push(await mcpUpload(k, ses, fs.readFileSync(r.file), r.type, r.name)); }
  for (const r of job.audios) { on.status('upload', 'Uploading ' + r.tag + ' to Tein'); au.push(await mcpUpload(k, ses, fs.readFileSync(r.file), r.type, r.name)); }
  on.status('generate', 'Starting the Seedance 2.5 draft');
  const rid = await paidMcp(k, ses, genBodies(job.prompt, job.secs, job.idem, job.id, vurl, iu, au, job.fit, rv).mcp, on);   // fork (D120)
  return accepted(rid, 'mcp', { created_at: new Date().toISOString() });
}

export const adapter = {
  id: 'tein', label: 'Tein', unit: 'USD', mode: 'api', plans: PLANS, credit: 'Built on the Tein API', models: MODELS /* D158 */,
  draft: { resolution: '480p' }, finalizeTo: ['1080p', '4k'],
  limits: { secs: [4, 30], images: 30, videos: 10, videoSecs: 30 /* fork (D136): Tein's schema, read 23 Nov 2026: up to 10 videos, combined duration under 30 s, the blockout counts */, audios: 10, audioSecs: 30, promptChars: null },
  tags: { native: true, video: (n = 1) => '@Video' + n, image: (n) => '@image' + n, audio: (n) => '@audio' + n },   // native: the editor's own spelling, the prompt goes out as written
  hint: null,
  idem: (id) => 'street-pov-' + id + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),

  async auth() { const s = await keyStatus(); return { ...s, kind: 'key', how: 'Paste a Tein API key (Dashboard, API keys). Ask for an inference key.' }; },
  async check() { const k = await getKey(); if (!k) return { ok: false, reason: 'no key saved' }; const r = await tein('/v1/jobs?limit=1', k.key); return r.ok ? { ok: true, test: k.key.startsWith('sk_test_') } : { ok: false, reason: teinErr(r) }; },

  async price({ secs, refSecs, frames, plan = 'Starter', kind = 'draft', resolution = '1080p', model = MODEL }) {
    if (isHW(model)) { if (kind === 'finalize') return { amount: null, unit: 'USD', estimate: true, live: false, source: HW[model].label + ' has no finalize: the run is the result.' };
      const pl = PLANS.includes(plan) ? plan : 'Starter', r = await hwRate(model, pl), billed = Math.ceil(((frames ? 0 : +refSecs || 0) + secs) * 10 - 1e-9) / 10;   // output seconds plus every second of reference video, rounded up (Codex review), at the output rate
      return { amount: +(r.rate * billed).toFixed(2), unit: 'USD', estimate: true, live: r.live, plan: pl, billedSeconds: billed,
        source: (r.live ? 'Tein public price list (API), read live: ' : 'Last known Tein price (API list, ' + HW_DATE + '): ') + HW[model].label + ' 480p $' + r.rate + ' per second (plan ' + pl + '), output plus reference video seconds. Tein\'s MCP list names less; the real cost is on the job.' }; }
    const p = await livePrice(), b = p.board, pl = PLANS.includes(plan) ? plan : 'Starter', billed = billedSeconds(refSecs, secs, frames);
    const rate = kind === 'finalize' ? (resolution === '4k' ? b.finalize4k : b.finalize1080)[pl] : (frames ? b.draft480img || b.draft480 : b.draft480)[pl];
    return { amount: +(rate * billed).toFixed(2), unit: 'USD', estimate: true, live: !!p.live, plan: pl, billedSeconds: billed,
      source: (p.live ? 'Tein public price list, read live, board of ' : 'Last known Tein price, board of ') + b.date + ' (plan ' + pl + '). The real cost is on the job.' };
  },

  // the request as it would be sent, with placeholders for the uploads (dry run, export)
  buildRequest(job) {
    if (isHW(job.model)) { const ph = (f) => `<url of the upload of ${f}>`;
      return { uploads: [...videosOf(job), ...job.images, ...job.audios].map((x) => ({ file: x.label, type: x.type, mcp: 'upload_asset (presigned PUT)' })), mcp: { url: mcpOf(job.model), tool: 'generate_video', arguments: hwArgs(job, videosOf(job).map((v) => ph(v.ph)), job.images.map((r) => ph(r.ph)), job.audios.map((r) => ph(r.ph))) } }; }
    const ph = (f) => `<url of the upload of ${f}>`, b = genBodies(job.prompt, job.secs, job.idem, job.id, job.video ? ph(job.video.ph) : null, job.images.map((r) => ph(r.ph)), job.audios.map((r) => ph(r.ph)), job.fit, videosOf(job).slice(1).map((v) => ({ url: ph(v.ph), role: v.role, tag: v.tag })));
    return { uploads: [...videosOf(job), ...job.images, ...job.audios].map((x) => ({ file: x.label, type: x.type, rest: { method: 'POST', url: TEIN + '/v1/uploads', headers: { authorization: 'Bearer sk_…REDACTED', 'content-type': x.type } }, mcp: 'upload_asset (presigned PUT)' })),
      rest: { method: 'POST', url: TEIN + '/v1/generate', headers: { authorization: 'Bearer sk_…REDACTED', 'content-type': 'application/json' }, body: b.rest }, mcp: { url: MCP, tool: 'generate_video', arguments: b.mcp } };
  },

  // Main path: the REST API. If it stops BEFORE its generate request for a reason the MCP can get around (direct API not enabled or a file too
  // large at the upload, transport trouble), the MCP path is tried once with the same idempotency key.
  // fork (D120, ADR 0018 R3): once POST /v1/generate has been sent there is no MCP fallback in this attempt: a REST request without an answer
  // may have made a job, and a refusal of the MCP could not say anything about it. A workspace whose generate answers "direct API not enabled"
  // is remembered, and its next send starts on the MCP path.
  async submit(job, on) {
    const k = await getKey(); if (!k) throw new Error('No API key is saved.');
    if (typeof on.paid !== 'function') throw new Error('This send has no guard for its paid request. Nothing was sent.');
    if (isHW(job.model)) return hwSubmit(job, k, on);   // D158: its own endpoint, one path
    if (job.model && job.model !== MODEL) throw new Error('Tein: the model ' + String(job.model).slice(0, 40) + ' is not offered here. Nothing was sent.');
    if (!gated.has(k.key)) { let reached = false; const on2 = { ...on, paid: async () => { reached = true; return on.paid(); } };   // round 4 (F4): the guard's signal is handed on
      try { return await restSubmit(job, k, on2); } catch (e) { if (reached || e instanceof Refused || FINAL.includes(e.code)) throw e; on.log('REST path stopped before its generate request (' + String(e.message || e) + '). Trying the MCP path.'); } }
    return mcpSubmit(job, k, on);
  },

  async poll(rec) {
    const k = await getKey(); if (!k) throw new Error('No API key is saved.');
    if (rec.via === 'mcp' || /^mcp@/.test(String(rec.via))) {
      const hm = String(rec.via).slice(4), ep = isHW(hm) ? mcpOf(hm) : MCP, ses = ep === MCP ? await sessionOf(k) : await mcpOpen(k.key, ep);   // D158: a HappyWan job is asked at its own endpoint
      const j = await mcpCall('get_generation_status', { request_id: rec.id }, k.key, ses, ep), st = dig(j, /^status$/i) || mdf(j, 'status') || '';
      if (/succeed|complete/i.test(st)) return { state: 'succeeded', text: st, url: dig(j.data || j.output || j, /url$/i) || mdf(j, 'video'), info: { status: st, cost: j.usage ? j.usage.cost : mdf(j, 'cost') != null ? +mdf(j, 'cost') : undefined } };
      if (/fail|expire|cancel/i.test(st)) { const e = j.error || {}; return { state: 'failed', text: st, error: plain(e.code, e.message || st) }; }
      return { state: 'running', text: st };
    }
    const j = await tein('/v1/jobs/' + rec.id, k.key);
    if (j.status === 429) return { state: 'running', text: 'waiting', wait: j.retry || 20, quiet: true };
    if (j.status === 404) return { state: 'missing' };
    const st = j.json && j.json.status; if (!st) return { state: 'unknown' };
    if (st === 'succeeded') return { state: 'succeeded', text: st, url: j.json.data && j.json.data[0] && j.json.data[0].url, info: { status: st, cost: j.json.usage && j.json.usage.cost, draft_expires_at: j.json.draft_expires_at } };
    if (st === 'failed' || st === 'expired' || st === 'cancelled') { const e = j.json.error || {}; return { state: 'failed', text: st, error: plain(e.code, e.message || st) }; }
    return { state: 'running', text: st };
  },

  // Finalize: the same take at 1080p or 4K. Uses the draft's job id; only model, finalize, resolution (and the idempotency key) are sent.
  async finalize(rec, res, draftId, on) {   // fork (D120): on.paid is the guard, the end is typed like a send's
    if (/^mcp@/.test(String(rec && rec.via))) throw new Error('A ' + ((HW[String(rec.via).slice(4)] || {}).label || 'HappyWan') + ' run has no finalize at Tein: the run is the result. Nothing was sent or charged.');   // D158
    const k = await getKey(); if (!k) throw new Error('No API key is saved.'); if (!on || typeof on.paid !== 'function') throw new Error('This finalize has no guard for its paid request. Nothing was sent.');
    const idem = 'street-pov-' + draftId + '-' + res + '-' + rec.id;   // the finalize body names the draft's job: another job = another request = another key
    if (rec.via === 'mcp') { const ses = await sessionOf(k); return accepted(await paidMcp(k, ses, { model: MODEL, finalize: rec.id, resolution: res, idempotency_key: idem }, on), 'mcp'); }
    const gen = await paidRest(k, { model: MODEL, finalize: rec.id, resolution: res, idempotency_key: idem }, on);
    return accepted(gen.json.id, 'rest');
  },
};
