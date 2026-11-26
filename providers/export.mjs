// The export package (ADR 0021): a provider the editor never sends to. The editor writes the package (blockout,
// references, prompt and a sheet of manual settings) and the user sends it by hand on any Seedance 2.5 service.
// exportOnly() is the provider-neutral format; a plugin can build its own export-only provider from it.
import { videosOf } from './runtime.mjs';   // fork (D136, ADR 0020): the blockout first, then the reference videos

export const exportOnly = (id, label, hint, limits = {}) => ({
  id, label, unit: null, mode: 'export', plans: null, credit: null, hint,
  draft: { resolution: '480p' }, finalizeTo: [],
  limits: { secs: [4, 30], images: 30, videos: 10, audios: 10, audioSecs: 30, promptChars: null, ...limits },
  tags: { video: (n = 1) => '@Video' + n, image: (n) => '@Image' + n, audio: (n) => '@Audio' + n },
  idem: (id2) => 'export-' + id2,
  async auth() { return { set: false, kind: 'none', how: hint }; },
  async check() { return { ok: false, reason: 'This provider is export only.' }; },
  async price() { return { amount: null, unit: null, estimate: true, live: false, source: 'Not sent from the editor: see the price in ' + label + ' before you generate there.' }; },
  buildRequest(job) {
    return { uploads: [...videosOf(job), ...job.images, ...job.audios].map((x) => ({ file: x.label, type: x.type })),
      manual: { provider: label, model: 'Seedance 2.5', mode: 'reference (omni) with the blockout as the video reference', prompt: job.prompt, duration: job.secs, aspect_ratio: '16:9', resolution: '480p draft', references: { video: job.video ? job.video.label : null, ...((job.refVideos || []).length ? { videos: videosOf(job).map((r) => r.label) } : {}), images: job.images.map((r) => r.label), audios: job.audios.map((r) => r.label) }, order: 'Upload the references in exactly this order: the tags in the prompt are position numbers.' } };
  },
});

/** the core's own export package: for any Seedance 2.5 service the editor does not send to */
export const exportPackage = {
  ...exportOnly('export', 'Export package', 'Not sent from the editor: the package holds the blockout, the references in upload order, the prompt and the settings. Upload it by hand on the Seedance 2.5 service you use.'),
  async price() { return { amount: null, unit: null, estimate: true, live: false, source: 'Not sent from the editor: see the price on the service you upload the package to.' }; },
};
