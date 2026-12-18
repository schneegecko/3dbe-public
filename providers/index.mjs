// Provider layer of the local helper (fork addition, 2026-11-19).
//
// One adapter per provider, all with the same interface:
//   id, label, unit ('USD' | 'credits'), mode ('api' | 'export'), plans, credit, hint
//   draft { resolution }, finalizeTo [resolutions], limits { secs, images, videos, audios, audioSecs, promptChars, videoSecs? }
//   (videos counts the blockout; videoSecs: all videos together must stay UNDER it; fork D136, ADR 0020)
//   tags { video(), image(n), audio(n) }       how references are named in the prompt
//   auth()                -> { set, kind, ... }   is a key / sign-in present (never the secret itself)
//   check()               -> { ok, ... }          test the key / sign-in against the provider (free)
//   price(q)              -> { amount, unit, live, source }
//   buildRequest(job)     -> the full request with placeholders for the uploads (dry run, export package)
//   submit(job, on)       -> { id, via }          upload the files and start the draft (costs money)
//   poll(rec)             -> { state, url, info, error }
//   finalize(rec, res)    -> { id, via }          the same take at a higher resolution (costs money)
//   models              -> [{ id, label, family, takesVideoRef, maxSecs, resolutions, tested, limits?, tags?, source }] (D158, Masterprompt 1
//                          AK11 to AK17): the models a provider sends to; the first is its default. An adapter without a list has one model,
//                          Seedance 2.5 (MiniMax H3 for a local one). job.model names the chosen one; the adapter reads it in price, buildRequest, submit.
// Export-only providers have no submit: the editor writes the export package and the user sends it by hand.
import { adapter as tein } from './tein.mjs';
import { exportOnly, exportPackage } from './export.mjs';   // ADR 0021: the provider-neutral export package
import { addTags } from '../cast-core.js';
export { exportOnly };

// Order = the order of the list in the editor. The first one is the default. The core has Tein and the export
// package; a plugin (ADR 0021) adds its providers with an order number (Tein is 30, the export package 90).
const ORDER = new Map([['tein', 30], ['export', 90]]);
export const PROVIDERS = [tein, exportPackage];
export let DEFAULT_PROVIDER = PROVIDERS[0].id;
/** the ids of the core's own providers: a plugin cannot take them */
export const CORE_PROVIDERS = PROVIDERS.map((p) => p.id);
/** the providers and cast tags a plugin registered (plugin-host.mjs loadPlugins); the list is sorted again by order */
export function usePlugins(R) {
  for (const { adapter, order } of (R && R.providers) || []) { if (PROVIDERS.some((p) => p.id === adapter.id)) continue; ORDER.set(adapter.id, order); PROVIDERS.push(adapter); }
  PROVIDERS.sort((x, y) => ORDER.get(x.id) - ORDER.get(y.id)); DEFAULT_PROVIDER = PROVIDERS[0].id;
  addTags((R && R.castTags) || {});
}
// ---- models (D158): the default model keeps the label the manifest always carried ("Seedance 2.5"), so approvals made before
// the model choice keep their hash. An approval names a model by id or by that label.
const fallback = (p) => [{ id: p.mode === 'local' ? 'minimax-h3' : 'seedance-2-5', label: p.mode === 'local' ? 'MiniMax H3' : 'Seedance 2.5', family: p.mode === 'local' ? 'minimax' : 'seedance', takesVideoRef: true, maxSecs: p.limits.secs[1], resolutions: [p.draft.resolution, ...(p.finalizeTo || [])], tested: null, source: 'the adapter has no model list' }];
const FALLBACK = new WeakMap();   // one list per adapter: modelName compares by identity (Codex review, 18.12.2026)
export const modelsOf = (p) => { if (Array.isArray(p.models) && p.models.length) return p.models; if (!FALLBACK.has(p)) FALLBACK.set(p, fallback(p)); return FALLBACK.get(p); };
/** the model an approval or a page names (id or label), the default for none; null for a model the provider does not offer */
export function modelOf(p, want) { const L = modelsOf(p); if (want == null || want === '') return L[0]; return L.find((m) => m.id === want || m.label === want) || null; }
/** what the manifest calls the model: the default keeps its old label, every other model its id */
export const modelName = (p, m) => (m === modelsOf(p)[0] ? m.label : m.id);
/** the provider as one model sees it: its tag spelling and its limits */
export const viewOf = (p, m) => (m && (m.tags || m.limits) ? { ...p, tags: m.tags || p.tags, limits: { ...p.limits, ...(m.limits || {}) } } : p);
/** the list the page shows: no secrets, no functions */
export const listModels = (p) => modelsOf(p).map((m, i) => ({ id: m.id, label: m.label, family: m.family, takesVideoRef: !!m.takesVideoRef, maxSecs: m.maxSecs, resolutions: m.resolutions, tested: m.tested || null, source: m.source || null, finalize: m.finalize !== false, default: i === 0 }));

export const providerOf = (id) => PROVIDERS.find((p) => p.id === id) || null;
/** The provider of a draft made before the fork (no provider recorded) is Tein: that is what sent it. */
export const providerOfJob = (rec) => providerOf((rec && rec.provider) || 'tein');

// The prompt is written and stored with the editor's own tags (@Video1, @imageN, @audioN). Just before a send,
// a dry run or an export it is rewritten to the provider's spelling. Unknown tags are left alone.
export function translateTags(prompt, p) {
  return String(prompt || '').replace(/@(video|image|audio)(\d+)\b/gi, (m, kind, n) => {
    const k = kind.toLowerCase(), t = k === 'video' ? p.tags.video(+n) : k === 'image' ? p.tags.image(+n) : p.tags.audio(+n);
    return t == null ? m : t;
  });
}

/** Limits of one provider for one job, checked before anything is rendered, uploaded or sent. Returns a list of problems. */
export function checkLimits(p0, job) {
  const m = modelOf(p0, job.model) || modelsOf(p0)[0], p = viewOf(p0, m), out = [], L = p.limits, n = (a) => (a || []).length;   // D158: the limits of the chosen model
  if (!(job.secs >= L.secs[0] && job.secs <= L.secs[1])) out.push(`the take must be ${L.secs[0]} to ${L.secs[1]} s for ${m.label} on ${p.label}; this one is ${job.secs} s`);
  // fork (D136): refSecs is the blockout plus the reference videos; the 30 s are the blockout's own limit
  const rv = job.refVideos || [], vs = rv.reduce((a, v) => a + (+v.seconds || 0), 0), block = job.blockSecs != null ? +job.blockSecs : +job.refSecs - vs, s = rv.length > 1 ? 's' : '';
  if (block > (L.blockSecs || 30) + 0.05) out.push(`the reference video can be at most ${L.blockSecs || 30} s; this one is ${block.toFixed(1)} s`);
  if (rv.length) {
    if (job.frames || !job.video) out.push(`a reference video needs the blockout video as @Video1, and this draft sends the frames sheet; remove the reference video${s} or switch the reference back to the video`);
    else if (L.videos <= 1) out.push(`${p.label} takes only the blockout as video; remove the reference video${s} or choose another provider`);
    else if (1 + rv.length > L.videos) out.push(`${p.label} takes up to ${L.videos} videos, the blockout included; this draft has ${1 + rv.length}`);
    else if (L.videoSecs != null && block + vs > L.videoSecs - 0.005 /* each length is rounded to a millisecond */) out.push(`all videos together must stay under ${L.videoSecs} s on ${p.label}; the blockout is ${block.toFixed(1)} s and the reference video${s} ${vs.toFixed(1)} s`);
  }
  if ((job.video ? 1 : 0) > L.videos) out.push(`${p.label} takes no reference video`);
  const nImg = typeof p.imageCount === 'function' ? p.imageCount(job) : n(job.images);   // fork (D119): a provider may count what really goes up (the local one: one figure picture per run)
  if (nImg > L.images) out.push(`${p.label} takes up to ${L.images} reference pictures; this draft has ${nImg}`);
  if (n(job.audios) > L.audios) out.push(L.audios === 0 ? `${p.label} takes no sound references through its API; remove them or choose another provider` : `${p.label} takes up to ${L.audios} sound clips; this draft has ${n(job.audios)}`);
  if (L.audioSecs != null && (job.audioSecs || 0) > L.audioSecs + 0.05) out.push(`all sound clips together can be up to ${L.audioSecs} s on ${p.label}`);
  if (L.promptChars != null && String(job.prompt || '').length > L.promptChars) out.push(`the prompt is ${String(job.prompt).length} characters; ${p.label} takes about ${L.promptChars}`);
  return out;
}

export const money = (q) => (q == null || q.amount == null ? null : q.unit === 'USD' ? '$' + (+q.amount).toFixed(2) : (Math.round(q.amount * 100) / 100) + ' credits');
/** What the editor shows for one provider (no secrets). */
export const describe = (p) => ({ id: p.id, label: p.label, unit: p.unit, mode: p.mode, plans: p.plans, credit: p.credit, hint: p.hint, draft: p.draft, finalize: p.finalizeTo, limits: p.limits, models: listModels(p) /* D158 */, ui: p.ui /* ADR 0021: a plugin's local provider names itself here */ });
