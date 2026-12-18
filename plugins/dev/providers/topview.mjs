// Topview adapter: Seedance 2.5 through Topview's Omni Reference API (https://api.topview.ai).
//
// Sign-in, first match wins: TOPVIEW_UID + TOPVIEW_API_KEY from the environment; the user ID and key saved in
// Settings > Video platforms (fork.8, D76: the secret store, keystore.mjs, entry "topview", checked with Topview before
// it is saved); the credentials the official Topview skill saved on this computer (~/.topview/credentials.json,
// written by its "auth.py login"), which this adapter only reads and never changes.
// Known limits (measured, see docs/adr/0001-provider-adapters.md):
//   - at most 720p; a draft is the 480p resolution; there is no "finalize the same take"
//   - the API takes pictures and videos, NO sound references
//   - references are named in the prompt as <<<Video1>>> / <<<Image1>>> (the API refuses @Image1)
//   - the API bills the API credit wallet (plan credits and bought packs); "Ultra" credits are app-only
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { keystore, outcome, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { needNet, testBase, noteSecret, upstream } = runtime;
const { Refused, accepted, paidSignal } = outcome;   // fork (D120, ADR 0018 R3): typed outcomes of the paid call
const { getJson, setJsonIf, delSecret, generation, bumpGeneration, withLock } = keystore;

const BASE = testBase('TOPVIEW_API_BASE', 'https://api.topview.ai'), MODEL = 'Seedance 2.5';
const SUBMIT = '/v1/common_task/omni_reference/task/submit', QUERY = '/v1/common_task/omni_reference/task/query';
const credFile = () => process.env.TOPVIEW_CRED_FILE || path.join(os.homedir(), '.topview', 'credentials.json');
// credits per output second at 480p, measured in the Topview board (not readable through the API)
const SAVED = { video: 0.68, image: 0.56, note: 'saved rate, measured 2026-10-22 (6 s draft with a reference video = 4.08 credits)' };
const CODES = { 401: 'Topview did not accept the saved user ID and key. Set them up again in Settings, Video platforms.', 4000: 'Topview refused a field', 4007: 'Topview is still working on an earlier task. Wait for it and try again.', 4100: 'Not enough credits in the Topview API wallet. Nothing was charged.', 5003: 'Topview is busy. Try again later. Nothing was charged.', 6001: 'Topview stopped this for a security check. Nothing was charged.' };

async function creds() {
  const uid = (process.env.TOPVIEW_UID || '').trim(), key = (process.env.TOPVIEW_API_KEY || '').trim(); if (uid && key) { noteSecret(key); return { uid, key, from: 'env' }; }
  const own = await getJson('topview'); if (own && own.uid && own.api_key) return { uid: String(own.uid), key: String(own.api_key), from: 'editor' };
  try { const j = JSON.parse(fs.readFileSync(credFile(), 'utf8')), u = String(j.uid || '').trim(), k = String(j.api_key || '').trim(); if (u && k) { noteSecret(k); return { uid: u, key: k, from: 'file' }; } } catch (e) {}
  return null;
}
// fork.8 review (M2): HTTP 401 / 403 are a refusal whatever the body says; success needs an HTTP 2xx AND body code 200.
// e.refused = Topview turned the sign-in down; e.unavailable = Topview could not answer (network, timeout, 5xx, 429, busy).
// Topview's own message text is redacted and capped (M1).
// fork (D120, ADR 0018 R3): e.definite = Topview answered and the answer is a refusal (HTTP 401 or 403, or a parsed body with one of the codes above).
// Every other failure says nothing about what Topview did with the request. No failure here claims "nothing was charged" on a guess.
const fail = (msg, code, o = {}) => Object.assign(new Error(msg), { code, ...o });
const NET_MS = 120e3, UP_MS = 600e3;   // D120, R4: one request, one upload
async function api(pathname, { method = 'GET', query = null, json = null, as = null, timeout = NET_MS, signal = null } = {}) {
  needNet(); const c = as || await creds(); if (!c) throw new Error('Topview is not connected on this computer. Set it up in Settings, Video platforms. Nothing was charged.');
  let r; try { r = await fetch(BASE + pathname + (query ? '?' + new URLSearchParams(query) : ''), { method, headers: { 'Topview-Uid': c.uid, authorization: 'Bearer ' + c.key, ...(json ? { 'content-type': 'application/json' } : {}) }, body: json ? JSON.stringify(json) : undefined, ...(signal ? { signal } : timeout ? { signal: AbortSignal.timeout(timeout) } : {}) }); }
  catch (e) { throw fail('Topview could not be reached (' + (e.name === 'TimeoutError' ? 'no answer in time' : String((e.cause && e.cause.code) || 'network').slice(0, 40)) + ').', 'net', { unavailable: true }); }
  if (r.status === 401 || r.status === 403) { if (r.body) r.body.cancel().catch(() => {}); throw fail(CODES[401], String(r.status), { refused: true, definite: true }); }
  const j = await r.json().catch(() => null), code = j && typeof j === 'object' ? String(j.code ?? '') : '';
  if (!r.ok && !CODES[code]) throw fail('Topview answered ' + r.status + '.', 'http' + r.status, { unavailable: r.status >= 500 || r.status === 429 });
  if (!j || typeof j !== 'object') throw fail('Topview answered without a readable body.', 'nobody');
  if (code !== '200') { const known = CODES[code], detail = j.message ? ': ' + upstream(j.message) : ''; throw fail(code === '4000' ? known + detail + '. Nothing was charged.' : known || 'Topview refused the request (' + upstream(code).slice(0, 20) + ')' + detail, code, { refused: code === '401' || code === '403', unavailable: code === '5003', definite: !!known && r.status < 500 /* round 4 (F10): a 5xx says nothing, whatever code it carries */ }); }
  return j.result !== undefined ? j.result : j;
}
const EXT = { 'video/mp4': 'mp4', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
async function upload(file, type) {
  const fmt = EXT[type] || path.extname(file).slice(1).toLowerCase(), cred = await api('/v1/upload/credential', { query: { format: fmt, needAccelerateUrl: '' } });
  if (!cred || !cred.fileId || !cred.uploadUrl) throw new Error('Topview did not give an upload link.');
  const put = await fetch(cred.uploadUrl, { method: 'PUT', body: fs.readFileSync(file), signal: AbortSignal.timeout(UP_MS) }); if (!put.ok) throw new Error('The upload to Topview was refused (' + put.status + ').');
  const ok = await api('/v1/upload/check', { query: { fileId: cred.fileId } }); if (!(ok === true || String(ok) === 'true')) throw new Error('Topview could not confirm the upload.');
  return cred.fileId;
}
// D160 (Christian, 18.12.2026): HappyWan and HappyWan Prime through the same Omni Reference endpoint, by their display names
// (docs.topview.ai, Omni Reference usage guide, read 18.12.2026: up to 10 reference videos, 45 s in all, 2-45 s, prompt up to
// 20,000 characters, tags <<<Video1>>>). This adapter sends the blockout as the one video, as for Seedance. No finalize. The price
// comes live from POST /v1/agent/topview/generation/credit/estimate (free); without it a HappyWan run is not sent.
const HW = { HappyWan: 'HappyWan', 'HappyWan Prime': 'HappyWan Prime' }, isHW = (m) => Object.prototype.hasOwnProperty.call(HW, String(m || ''));
export const MODELS = [
  { id: MODEL, label: 'Seedance 2.5', family: 'seedance', takesVideoRef: true, maxSecs: 30, resolutions: ['480p', '720p'], tested: null, source: 'Topview API, Omni Reference, model "Seedance 2.5"' },
  ...Object.keys(HW).map((id) => ({ id, label: id, family: 'happywan', takesVideoRef: true, maxSecs: 45, resolutions: ['480p'], draftRes: '480p', finalize: false, tested: null,
    limits: { secs: [4, 45], images: 50, videos: 1, audios: 0, audioSecs: null, promptChars: 20000 }, source: 'Topview API, Omni Reference, model "' + id + '" (docs.topview.ai, 18.12.2026); price from credit/estimate' })),
];
const ESTIMATE = '/v1/agent/topview/generation/credit/estimate';
function body(job, vid, imgs) {
  return { model: isHW(job.model) ? job.model : MODEL, prompt: job.prompt, ...(imgs.length ? { inputImages: imgs.map((fileId, i) => ({ fileId, name: 'Image' + (i + 1) })) } : {}), ...(vid ? { inputVideos: [{ fileId: vid, name: 'Video1' }] } : {}), aspectRatio: '16:9', resolution: 480, duration: job.secs, generatingCount: 1 };
}

export const adapter = {
  id: 'topview', label: 'Topview', unit: 'credits', mode: 'api', plans: null, credit: null, models: MODELS /* D160 */,
  draft: { resolution: '480p' }, finalizeTo: [],
  limits: { secs: [4, 30], images: 30, videos: 1, audios: 0, audioSecs: null, promptChars: 5000 },
  tags: { video: (n = 1) => '<<<Video' + n + '>>>' /* fork (D136): a second video is refused by its limits (videos: 1), the tag is only spelled */, image: (n) => '<<<Image' + n + '>>>', audio: () => null },
  hint: 'Topview offers Seedance 2.5 and HappyWan (Standard, Prime); the price is Topview\'s own estimate. Seedance 2.5 renders at 720p at most. A draft here is 480p and cannot be finalized to 1080p: a sharper version is a new 720p take or an upscale in the Topview app. The API takes no sound references and bills the API credit wallet, not Ultra credits.',
  idem: (id) => 's3dbe-' + id + '-' + Date.now().toString(36),

  // fork.8 (D76): `from` tells Settings where the key comes from; only an editor-saved key can be removed there. Never the key itself.
  async auth() { const c = await creds(); return c ? { set: true, kind: 'key', from: c.from, label: { env: 'From the environment', editor: 'Saved in this editor', file: 'From the Topview skill' }[c.from], last4: c.key.length >= 12 ? c.key.slice(-4) : null, uid4: c.uid.length >= 8 ? c.uid.slice(-4) : null, how: '' }   /* fork.8 review (L6): a suffix only from 12 (key) and 8 (user ID) characters */ : { set: false, kind: 'key', how: 'Paste your Topview user ID and API key in Settings, Video platforms (they are on topview.ai/api-settings).' }; },
  // the balance is the API credit wallet (remainCredit), not the Ultra credits of the app
  async check() { try { const r = await api('/user/credit/detail'), c = r && typeof r === 'object' ? r.remainCredit ?? r.credit : r; return { ok: true, balance: typeof c === 'number' ? c : Number(c) || null }; } catch (e) { return { ok: false, reason: String(e.message || e) }; } },

  async price({ secs, frames, refSecs = 0, kind = 'draft', model = MODEL }) {
    if (kind === 'finalize') return { amount: null, unit: 'credits', estimate: true, live: false, source: 'Topview cannot finalize a draft.' };
    const m = isHW(model) ? model : MODEL, ref = !frames && +refSecs > 0;   // D160: Topview's own estimate, for every model
    try { const r = await api(ESTIMATE, { method: 'POST', json: { taskType: 'omni_reference', model: m, resolution: 480, aspectRatio: '16:9', duration: secs, count: 1, hasReferenceVideo: ref }, timeout: 15000 }), c = r && (r.estimatedPayableCredits ?? r.estimatedCredits);
      if (typeof c === 'number' && isFinite(c)) return { amount: c, unit: 'credits', estimate: true, live: true, source: 'Topview credit estimate, read live (' + m + ', 480p, ' + secs + ' s' + (ref ? ', with the blockout as reference video' : '') + '). The real cost is on the task.' }; } catch (e) {}
    if (isHW(model)) return { amount: null, unit: 'credits', estimate: true, live: false, source: 'Topview named no price for ' + model + '. Connect Topview; without a live price nothing is sent.' };
    return { amount: +((frames ? SAVED.image : SAVED.video) * secs).toFixed(2), unit: 'credits', estimate: true, live: false, source: 'Not read live (the Topview API has no price call for Seedance 2.5): ' + SAVED.note + '. The real cost is on the job.' };
  },

  buildRequest(job) {
    const ph = (x) => `<file id of the upload of ${x.ph}>`;
    return { uploads: [...(job.video ? [job.video] : []), ...job.images].map((x) => ({ file: x.label, type: x.type, rest: 'GET /v1/upload/credential, PUT to the returned link, GET /v1/upload/check' })),
      rest: { method: 'POST', url: BASE + SUBMIT, headers: { 'Topview-Uid': '…REDACTED', authorization: 'Bearer …REDACTED', 'content-type': 'application/json' }, body: body(job, job.video ? ph(job.video) : null, job.images.map(ph)) } };
  },

  async submit(job, on) {
    if (typeof on.paid !== 'function') throw new Error('This send has no guard for its paid request. Nothing was sent.');
    if (isHW(job.model) && !(job.quoted && typeof job.quoted.amount === 'number')) throw new Error('Topview named no price for ' + job.model + ' when you confirmed, so it was not sent. Look at the price again. Nothing was charged.');   // D160
    if (job.audios.length) throw new Error('Topview\'s API takes no sound references. Remove them or choose another provider. Nothing was sent.');
    let vid = null; const imgs = [];
    if (job.video) { on.status('upload', 'Uploading the blockout to Topview'); vid = await upload(job.video.file, job.video.type); }
    for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Topview' : 'Uploading ' + r.tag + ' to Topview'); imgs.push(await upload(r.file, r.type)); }
    on.status('generate', isHW(job.model) ? 'Starting the ' + job.model + ' run' : 'Starting the Seedance 2.5 draft');
    // fork (D120, ADR 0018 R3): the guard directly before the one paid request; its end is a type. Refused only for an answer Topview gave as a refusal.
    // round 4 (F4): the credentials are read BEFORE the guard; between the guard and the request nothing is awaited, and the request ends with the attempt's deadline
    const c = await creds(); if (!c) throw new Error('Topview is not connected on this computer. Set it up in Settings, Video platforms. Nothing was charged.'); const json = body(job, vid, imgs);
    const sig = await on.paid(); let res; try { res = await api(SUBMIT, { method: 'POST', json, as: c, signal: paidSignal(sig, NET_MS) }); } catch (e) { if (e && e.definite) throw new Refused(e.message, { code: e.code }); throw e; }
    const id = res && res.taskId; if (!id) throw new Error('Topview did not return a task id. Check the Topview board before sending again: a task may exist.');
    return accepted(id, 'rest', { created_at: new Date().toISOString() });
  },

  async poll(rec) {
    const r = await api(QUERY, { query: { taskId: rec.id } }), st = String((r && r.status) || '').toLowerCase(), vids = (r && r.videos) || [], v = vids.find((x) => String(x.status || '').toLowerCase() === 'success' && x.filePath);
    if (st === 'success' && v) return { state: 'succeeded', text: st, url: v.filePath, info: { status: st, cost: r.costCredit ?? undefined, unit: 'credits' } };
    if (st === 'success' && !v) return { state: 'succeeded', text: st, url: null, info: { status: st, cost: r.costCredit ?? undefined, unit: 'credits' } };   // round 4 (F10a): the job exists and is finished; the helper keeps it on record and pays for nothing new
    if (st === 'failed' || st === 'fail') return { state: 'failed', text: st, error: (r && r.errorMsg) || (vids[0] && vids[0].errorMsg) || 'Topview could not make the video.' };
    return { state: 'running', text: st || 'waiting', wait: 5 };
  },

  async finalize() { throw new Error('Topview cannot finalize a draft. Make a new 720p take in Topview, or upscale the draft there.'); },
};

// ---- Settings > Video platforms (fork.8, D76): save and remove the editor's own Topview user ID and key.
const UID_RE = /^[A-Za-z0-9_-]{1,64}$/, KEY_RE = /^[!-~]{8,256}$/;
/** Checks the pair with Topview (a free balance read) and saves it only if Topview did not refuse it. Never returns the key.
 * fork.8 review: saved unchecked only when Topview was unavailable (M2); one save or removal at a time, and a removal that came
 * in while the check ran wins: nothing is written after it (M4). */
export async function saveKey(uid, key, { net = true } = {}) {
  uid = String(uid == null ? '' : uid).trim(); key = String(key == null ? '' : key).trim();
  if (!UID_RE.test(uid)) return { error: 'The user ID is 1 to 64 letters, digits, - or _. Copy it from topview.ai/api-settings.' };
  if (!KEY_RE.test(key)) return { error: 'The API key is 8 to 256 characters without spaces. Copy it from topview.ai/api-settings.' };
  noteSecret(key);
  return withLock('topview', async () => {
    const gen = generation('topview'); let checked = false, unchecked = null, balance = null;
    if (!net) unchecked = 'the network is switched off in this helper';
    else { try { const r = await api('/user/credit/detail', { as: { uid, key }, timeout: 10000 }), c = r && typeof r === 'object' ? r.remainCredit ?? r.credit : r; checked = true; balance = typeof c === 'number' ? c : Number(c) || null; }
      catch (e) { if (e.refused) return { error: 'Topview did not accept this user ID and key, so nothing was saved.', refused: true };
        if (!e.unavailable) return { error: 'Topview did not confirm this user ID and key (' + upstream(e.message) + '), so nothing was saved.' };
        unchecked = upstream(e.message); } }
    try { await setJsonIf('topview', { uid, api_key: key, saved: new Date().toISOString() }, gen); } catch (e) { if (e.removed) return { error: 'The Topview key was removed while this one was being checked, so nothing was saved.', removed: true }; throw e; }
    return { ok: true, checked, unchecked, balance };
  });
}
export const removeKey = () => { bumpGeneration('topview'); return withLock('topview', () => delSecret('topview')); };
