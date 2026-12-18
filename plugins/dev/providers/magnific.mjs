// Magnific adapter (fork, D118, 2026-11-22): Seedance 2.5 (slug bytedance-seedance-pro-2.5) through Magnific's own MCP
// server https://mcp.magnific.com, signed in like Higgsfield (providers/mcp-oauth.mjs). It spends the credits of the
// user's Magnific account; there is no API key and no other balance in this adapter.
//
// Tools used. Arguments are from the server's tool schemas (read on 2026-11-22):
//   account_balance {}                                      -> { plan: { tier, productName }, credits: { available } }   (answer read live)
//   simulate_cost { tool: 'video_generate', arguments }     -> { credits, isUnlimited, certainty, reason? }              (answer read live)
//   creations_request_upload { mimeType }, a PUT, creations_finalize_upload { path, fileName }
//   video_generate { slug, prompt, duration, aspectRatio, resolution, promptMode, references[] of { type, url } }
//   creation_status { creationIdentifier }, creations_get { creationIdentifier } -> url
// NOT confirmed by a real run (they cost credits or change the account, so they were never called): the answers of the
// upload tools, of video_generate and of creation_status. They are read defensively (dig) and a missing piece stops the
// send with a plain message. The first real run is the confirmation.
import fs from 'node:fs';
import { mcpOAuth } from './mcp-oauth.mjs';
import { mcpClient, outcome, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { dig } = mcpClient;
const { testBase, videosOf } = runtime;
const { accepted } = outcome;   // fork (D120, ADR 0018 R3): typed outcomes of the paid call

const BASE = testBase('MAGNIFIC_MCP_BASE', 'https://mcp.magnific.com'), ENDPOINT = BASE + '/';   // the MCP endpoint is the server's root (docs.magnific.com/modelcontextprotocol)
const SLUG = 'bytedance-seedance-pro-2.5', RES = 'Draft';   // 'Draft' costs what 480p costs (simulate_cost, 2026-11-22) and Magnific can render it in HD later
// read from simulate_cost on 2026-11-22 (4, 12 and 30 s): with a video reference 120 credits per billed second, billed = output + seconds of
// the video reference; without one (frames sheet, pictures only) 200 credits per output second
const SAVED = { video: 120, plain: 200, note: 'saved rate (with the blockout video 120 credits per billed second, billed are the output seconds plus the seconds of the blockout; without a video reference 200 credits per output second; read from simulate_cost on 2026-11-22)' };
const O = mcpOAuth({ id: 'magnific', label: 'Magnific', endpoint: ENDPOINT });
export const { connectStart, connectFinish, disconnect } = O;

// the editor's file types -> the MIME types creations_request_upload takes; Seedance sound references are mp3 or wav only (video_models_list)
const MIME = { 'video/mp4': 'video/mp4', 'video/quicktime': 'video/quicktime', 'image/jpeg': 'image/jpeg', 'image/jpg': 'image/jpeg', 'image/png': 'image/png', 'image/webp': 'image/webp', 'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mpeg', 'audio/wav': 'audio/wav', 'audio/x-wav': 'audio/x-wav', 'audio/wave': 'audio/wav' };
const okPut = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || (BASE.startsWith('http://') && x.origin === new URL(BASE).origin); } catch (e) { return false; } };
// the identifier of a creation in an answer: the tools call it `identifier` (video_generate "returns queued identifiers")
const identOf = (o) => { if (!o || typeof o !== 'object') return null; if (typeof o.identifier === 'string' && o.identifier) return o.identifier; if (typeof o.creationIdentifier === 'string' && o.creationIdentifier) return o.creationIdentifier;
  for (const k of ['identifiers', 'creationIdentifiers', 'creations', 'uploads', 'results', 'items']) { const a = o[k]; if (Array.isArray(a) && a.length) { if (typeof a[0] === 'string') return a[0]; const v = identOf(a[0]); if (v) return v; } }
  const v = dig(o, /^(creation_?)?identifier$/i); return typeof v === 'string' ? v : null; };

function unsupported(job) { for (const x of [...videosOf(job), ...job.images, ...job.audios]) if (!MIME[String(x.type || '').toLowerCase()]) return 'Magnific takes mp4 video, JPEG, PNG or WebP pictures and mp3 or wav sound as references; ' + (x.label || x.name) + ' is ' + (x.type || 'of an unknown type') + '. Nothing was sent or charged.'; return null; }
async function upload(file, type, name) {
  const mimeType = MIME[String(type || '').toLowerCase()], u = await O.call('creations_request_upload', { mimeType }), slot = (Array.isArray(u.uploads) && u.uploads[0]) || u;
  const putUrl = dig(slot, /upload_?url|put_?url|signed_?url|presigned_?url/i) || dig(slot, /^url$/i), p = (typeof slot.path === 'string' && slot.path) || dig(slot, /^path$/i);
  if (typeof putUrl !== 'string' || !okPut(putUrl) || typeof p !== 'string' || !p) throw new Error('Magnific did not give an upload link the editor can read. Nothing was generated or charged.');
  const extra = slot.headers && typeof slot.headers === 'object' && !Array.isArray(slot.headers) ? Object.fromEntries(Object.entries(slot.headers).filter(([k, v]) => typeof v === 'string' && !/^(authorization|cookie|host|content-length)$/i.test(k))) : {};
  const put = await fetch(putUrl, { method: 'PUT', headers: { 'content-type': mimeType, ...extra }, body: fs.readFileSync(file), signal: AbortSignal.timeout(600000) });
  if (!put.ok) throw new Error('The upload to Magnific was refused (' + put.status + '). Nothing was generated or charged.');
  const id = identOf(await O.call('creations_finalize_upload', { path: p, fileName: name }));
  if (!id) throw new Error('Magnific took the upload but did not name it, so it cannot be used as a reference. Nothing was generated or charged.');
  return id;
}
// D158 (Masterprompt 4 AK15): the models. HappyWan and HappyWan Prime take up to 10 video references, 45 s in all (video_models_list,
// 18.12.2026), at 480p; neither has a draft. Their price is only taken live (simulate_cost); without it nothing is sent.
const words = { video: (n = 1) => 'video ' + n, image: (n) => 'image ' + n, audio: (n) => 'audio ' + n };
const HW = { 'happy-wan': 'HappyWan', 'happy-wan-prime': 'HappyWan Prime' }, isHW = (m) => Object.prototype.hasOwnProperty.call(HW, String(m || ''));
export const MODELS = [
  { id: SLUG, label: 'Seedance 2.5', family: 'seedance', takesVideoRef: true, maxSecs: 30, resolutions: ['Draft'], tested: null, source: 'Magnific MCP video_generate, slug ' + SLUG },
  ...Object.entries(HW).map(([id, label]) => ({ id, label, family: 'happywan', takesVideoRef: true, maxSecs: 45, resolutions: ['480p'], draftRes: '480p', finalize: false, tested: null, tags: words,
    limits: { secs: [4, 45], images: 50, videos: 10, videoSecs: 45.01, audios: 10, audioSecs: 45, promptChars: 20000 }, source: 'Magnific MCP video_models_list, slug ' + id + ' (18.12.2026)' })),
];
const slugOf = (job) => (isHW(job.model) ? job.model : SLUG), resOf = (job) => (isHW(job.model) ? '480p' : RES);
// video_generate arguments for a draft; reference values are creation identifiers (or placeholders for a dry run).
// promptMode 'manual': Magnific renders the prompt as written instead of directing the shots itself.
const args = (job, vids, imgs, auds) => ({ slug: slugOf(job), prompt: job.prompt, duration: job.secs, aspectRatio: '16:9', resolution: resOf(job), ...(isHW(job.model) ? {} : { promptMode: 'manual' }),
  references: [...vids.map((v) => ({ type: 'video', url: v })),   // vids: the uploads of videosOf(job), in that order
    ...imgs.map((v) => ({ type: 'image', url: v })), ...auds.map((v) => ({ type: 'audio', url: v }))] });

export const adapter = {
  id: 'magnific', label: 'Magnific', unit: 'credits', mode: 'api', plans: null, credit: null, models: MODELS /* D158 */,
  draft: { resolution: '480p' }, finalizeTo: [],
  limits: { secs: [4, 30], images: 30, videos: 10, audios: 10, audioSecs: 30, promptChars: 30000 },
  tags: { video: (n = 1) => '@Video' + n, image: (n) => '@Image' + n, audio: (n) => '@Audio' + n },   // documented for Magnific's Seedance 2.5 API (1-indexed, per type, in array order); through the MCP unverified until the first real run
  hint: 'Uses the credits of your Magnific account (sign-in through Magnific\'s MCP). A 12 s draft with the blockout as video reference costs 2,880 credits (read on 2026-11-22). No API key.',
  idem: (id) => 's3dbe-' + id + '-' + Date.now().toString(36),

  auth: () => O.auth('Sign in to Magnific in your browser. The editor only keeps the sign-in token, outside this project folder.'),
  async check() { try { const b = await O.call('account_balance', {}), c = b && b.credits && b.credits.available; return { ok: true, balance: typeof c === 'number' ? c : null, plan: (b && b.plan && (b.plan.productName || b.plan.tier)) || null }; } catch (e) { return { ok: false, reason: String(e.message || e) }; } },

  async price({ secs, refSecs = 0, frames = false, kind = 'draft', model = SLUG }) {
    if (kind === 'finalize') return { amount: null, unit: 'credits', estimate: true, live: false, source: 'A Magnific draft is not finalized from the editor: Magnific names no price for that step in advance.' };
    const ref = frames ? 0 : Math.round(+refSecs || 0), q = { slug: isHW(model) ? model : SLUG, duration: secs, resolution: isHW(model) ? '480p' : RES, aspectRatio: '16:9', hasReferenceInput: true, hasVideoReference: ref > 0, ...(ref > 0 ? { videoReferenceDuration: ref } : {}) };
    try { const r = await O.call('simulate_cost', { tool: 'video_generate', arguments: q });
      if (r && typeof r.credits === 'number') return { amount: r.credits, unit: 'credits', estimate: r.certainty !== 'exact', live: true, source: 'Magnific simulate_cost, read live for this request' + (r.certainty === 'exact' ? '' : ' (not exact' + (typeof r.reason === 'string' ? ': ' + r.reason.slice(0, 160) : '') + ')') + (ref > 0 ? '. Billed are the output seconds plus the seconds of the blockout video. A reference video counts with its seconds, like the blockout.' : '.') + (r.isUnlimited ? ' Magnific reports unlimited mode for this account.' : '') }; } catch (e) {}
    if (isHW(model)) return { amount: null, unit: 'credits', estimate: true, live: false, source: 'Magnific named no price for ' + HW[model] + '. Sign in to Magnific; without a live price nothing is sent.' };   // D158
    return { amount: ref > 0 ? SAVED.video * (secs + ref) : SAVED.plain * secs, unit: 'credits', estimate: true, live: false, source: 'Not read live: ' + SAVED.note + '. Sign in to Magnific for the live price.' };
  },

  buildRequest(job) {
    const ph = (x) => `<identifier of the upload of ${x.ph}>`;
    return { uploads: [...videosOf(job), ...job.images, ...job.audios].map((x) => ({ file: x.label, type: x.type, mcp: 'creations_request_upload (signed PUT), then creations_finalize_upload' })),
      mcp: { url: ENDPOINT, tool: 'video_generate', arguments: args(job, videosOf(job).map(ph), job.images.map(ph), job.audios.map(ph)) }, auth: 'OAuth sign-in (the credits of your Magnific account). No API key.' };
  },

  async submit(job, on) {
    if (typeof on.paid !== 'function') throw new Error('This send has no guard for its paid request. Nothing was sent.');
    const bad = unsupported(job); if (bad) throw new Error(bad);
    if (isHW(job.model) && !(job.quoted && typeof job.quoted.amount === 'number')) throw new Error('Magnific named no price for ' + HW[job.model] + ' when you confirmed, so it was not sent. Sign in to Magnific and look at the price again. Nothing was charged.');   // D158
    const vids = [], imgs = [], auds = [];
    for (const [i, v] of videosOf(job).entries()) { on.status('upload', i ? 'Uploading ' + v.tag + ' to Magnific' : 'Uploading the blockout to Magnific'); vids.push(await upload(v.file, v.type, v.name)); }
    for (const r of job.images) { on.status('upload', r.sheet ? 'Uploading the frames sheet to Magnific' : 'Uploading ' + r.tag + ' to Magnific'); imgs.push(await upload(r.file, r.type, r.name)); }
    for (const r of job.audios) { on.status('upload', 'Uploading ' + r.tag + ' to Magnific'); auds.push(await upload(r.file, r.type, r.name)); }
    on.status('generate', isHW(job.model) ? 'Starting the ' + HW[job.model] + ' run' : 'Starting the Seedance 2.5 draft');
    const g = await O.call('video_generate', args(job, vids, imgs, auds), { paid: true, guard: on.paid /* fork (D120): guarded, never repeated, typed */, ms: 120000 }), id = identOf(g);
    if (!id) { on.log('Magnific answered video_generate without an identifier the editor can read (fields: ' + Object.keys(g || {}).slice(0, 12).join(', ') + ').'); throw new Error('Magnific did not return a creation identifier. Check Magnific before sending again: a video may be in the making there.'); }
    return accepted(id, 'mcp', { created_at: new Date().toISOString() });
  },

  async poll(rec) {
    const s = await O.call('creation_status', { creationIdentifier: rec.id }), st = String((s && (s.status || s.state)) || dig(s, /^(status|state)$/i) || '');
    if (/fail|error|cancel|reject|block|nsfw|moderat|expire|not_?found|delet/i.test(st)) return { state: 'failed', text: st, error: (s.error && (s.error.message || (typeof s.error === 'string' ? s.error : null))) || (typeof s.message === 'string' && s.message) || 'Magnific stopped the video (' + st + ').' };
    if (/complete|succe|done|finish|ready/i.test(st)) { const g = await O.call('creations_get', { creationIdentifier: rec.id }), url = (g && typeof g.url === 'string' && g.url) || dig(g, /^url$/i);
      // AK10 #1 (Codex 25.11.2026): finished without a usable address is not "failed": the job exists and was paid. "succeeded" without a url
      // makes the core keep it on record (job-no-video), so only "Send anew" can pay again; the core's message names Magnific and where to look
      if (typeof url !== 'string' || !okPut(url)) return { state: 'succeeded', text: st, url: null, info: { status: st, unit: 'credits' } };
      return { state: 'succeeded', text: st, url, info: { status: st, unit: 'credits' } }; }
    return { state: 'running', text: st || 'waiting', quiet: false, wait: 5 };
  },

  async finalize() { throw new Error('A Magnific draft cannot be finalized from the editor yet: Magnific names no price for that step in advance. Finalize it in Magnific. Nothing was charged.'); },
};
