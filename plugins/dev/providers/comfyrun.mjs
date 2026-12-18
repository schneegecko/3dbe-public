// Generating through the local ComfyUI with MiniMax H3 (fork file, fork.9, spec docs/specs/spec-comfyui-generate.md D82 to D91).
//
// The workflow MINIMAX_H3_ULTRA_WORKFLOW-V3.json is saved with every node bypassed. planModes() says which nodes a mode turns
// on (from the group boxes, like rgthree's group bypasser counts them); ComfyUI's own frontend, in a headless browser that
// may only GET from the checked address, applies those modes and makes the API prompt (D87). fill() puts the draft into it
// by node ID and class, generate() uploads, queues, waits and fetches the clip. Every call goes to the saved, checked
// loopback address only, pinned and without redirects (ADR 0014, comfyui.mjs pinned()).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { castCore, coreImport, keystore, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { configDir } = keystore;
const { upstream } = runtime;
import * as comfy from './comfyui.mjs';
const { h3Figure, isFigureRef, dropPictureLines } = castCore;   // fork (D119): one figure picture per run

// ---- D88: the groups per mode (outer group first, inner groups after it). SPEEDUP (Spectrum) stays bypassed: on V52 its
// forecast stops the run with "native MiniMax H3 FinalLayer exposes an incomplete PDD projection contract" (measured 21.11.2026).
export const PLAN = {
  ref: [['FASTTFERENCES TO VIDEO', 0], ['FASTF SPEEDUP', 4], ['FASTF PATCH SAGE', 4], ['FASTREF MANUAL RESOLUTION', 2]],
  i2v: [['FASTTIMGE TO VIDEO', 0], ['FASTxIMG SPEEDUP', 4], ['FASTxIMG PATCH SAGE', 4], ['FAST IMAGE SIZE', 2]],
};
// ---- the input nodes of each branch: [node id in the API prompt, class]
export const NODES = {
  ref: { prompt: ['4035', 'PrimitiveStringMultiline'], seconds: ['4036', 'PrimitiveFloat'], seed: ['4030', 'RandomNoise'], base: ['4029', 'ResolutionSelector'], target: ['4072', 'ResolutionSelector'], media: ['4032', 'MiniMaxH3MediaLoader'], save: ['4064', 'VHS_VideoCombine'], preview: ['4041', 'VHS_VideoCombine'] },
  i2v: { prompt: ['4011', 'PrimitiveStringMultiline'], seconds: ['3998', 'PrimitiveFloat'], seed: ['3991', 'RandomNoise'], base: ['3989', 'ResolutionSelector'], target: ['4000', 'ResolutionSelector'], media: ['3993', 'MiniMaxH3MediaLoader'], save: ['3967', 'VHS_VideoCombine'], preview: ['3987', 'VHS_VideoCombine'] },
};
export const MODES = { ref: 'References to Video', i2v: 'Image to Video' };
// ---- D90: megapixels of the base pass and of the upscaler's target
export const SIZES = { '480p': { base: 0.4, target: 0.4, size: '864 × 480', w: 864, h: 480 }, '720p': { base: 0.4, target: 0.9, size: '1280 × 736', w: 1280, h: 736 } };   // w, h: the uploaded blockout and start image (round 11b)
const TEST = process.env.S3DBE_TEST === '1', POLL_MS = TEST && +process.env.COMFY_POLL_MS > 0 ? +process.env.COMFY_POLL_MS : 3000, RUN_MS = 30 * 60e3, CONVERT_V = 1;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const inBox = (n, g) => { const [x, y] = n.pos, [gx, gy, gw, gh] = g.bounding; return x >= gx && y >= gy && x < gx + gw && y < gy + gh; };

/** Which nodes a mode turns on, bypasses or mutes: { [node id]: mode }. A missing group is an error, not a guess. */
export function planModes(wf, mode) {
  const rules = PLAN[mode]; if (!rules) throw new Error('Unknown mode "' + mode + '": the editor knows ref and i2v.');
  const out = {}; for (const [title, m] of rules) { const g = ((wf && wf.groups) || []).find((x) => x.title === title); if (!g || !Array.isArray(g.bounding)) throw new Error('The workflow has changed: the group "' + title + '" is missing. Nothing was started.');
    for (const n of wf.nodes || []) if (n && Array.isArray(n.pos) && inBox(n, g)) out[n.id] = m; }
  return out;
}
/** D91: frames for a length in seconds, by the rule of the workflow's math node (H3's 17k+5 grid). */
export function h3Frames(s) { const f = Math.max(5, Math.round(+s * 24)); return f + (((5 - (f % 17)) % 17) + 17) % 17; }
/** The editor's tags spelled for H3. */
export const toH3Tags = (t) => String(t || '').replace(/@(video|image|audio)(\d+)\b/gi, (m, k, n) => '<' + ({ video: 'Video', image: 'Picture', audio: 'Audio' }[k.toLowerCase()]) + ' ' + n + '>');
// ---- round 11d (D93): the H3 prompt frame per mode, after the notes in the workflow (nodes 4009, 4051, 4083). The draft's prompt is the
// description inside it; user text cannot open a section (a line that starts with a section name loses its colon), control characters
// go, the whole frame stays under 8,000 characters.
export const H3_I2V_LINE = 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.';
const SECTIONS = /^(\s*)(subject_definitions|summary|retention_analysis|detailed_description|integrated_multimodal_description|overall_soundscape|non_diegetic_music)\s*:/gim;
const STRUCT = /^[ \t]*(For the target video, at [^\n]*|How the reference pictures align with the target video[^\n]*)$/gim;   // D112: H3's alignment lines come only from the frame
const clean = (s, cap) => { const x = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(STRUCT, '').replace(SECTIONS, '$1$2 -').replace(/\n{3,}/g, '\n\n').trim(); return x.length > cap ? x.slice(0, cap - 1).trim() + '…' : x; };
const musicOf = (p) => (/\bmusic\b/i.test(p) && !/\bno (background )?music\b|\bwithout music\b|\bmusic:\s*(none|n\/a)\b/i.test(p) ? 'The music described above, heard only by the audience.' : 'N/A');
const SOUND = 'Natural ambience and physical sounds that match the place and every movement on screen, as described above.';
// ---- round 12 (D100 to D103): References with the draft's look still as <Picture 1> (ref_image_0) next to the blockout as <Video 1> (ref_video_0),
// after the note "FULL REFERENCES PROMPTING GUIDE" (node 4051) and the retention words of node 4083. appearance: the still is only the look;
// first-frame: H3's Image-to-Video line in front, so the clip also starts on the still.
export const LOOK_VARIANTS = ['appearance', 'first-frame'];
const LOOK_DEF = { 'appearance': ' is the look still of this shot.', 'first-frame': ' is the look still of this shot and its first frame.' };
function lookFrame(variant, body, music) { const ff = variant === 'first-frame', what = 'the subjects, place, light and style of <Picture 1>';
  return [...(ff ? [H3_I2V_LINE, ''] : []), 'subject_definitions:', '<Picture 1>' + LOOK_DEF[variant] + ' It defines the subjects (figures, vehicles, objects), the place, the light and the style of the target video.',
    '<Video 1> is the coarse 3D blockout of this shot. It provides the camera movement, the blocking (where each subject is and moves) and the timing.', '',
    'summary:', (ff ? '[reference generation + keyframe completion] The target video starts at 0.00 seconds on <Picture 1> and is' : '[reference generation] The target video is') + ' a realistic, finished shot with ' + what + ', following the camera movement, blocking and timing of <Video 1>.', '',
    'retention_analysis:', ff ? '<Picture 1> (first frame; subjects, place, light, style): fully_preserved - The target video begins on <Picture 1>, and the look of its subjects, place, light and style is taken over completely.'
      : '<Picture 1> (subjects, place, light, style): fully_preserved - The look of its subjects, place, light and style is taken over completely.',
    '<Video 1> (camera, movement, composition): reference - Only its camera path, subject movement, composition and timing guide the target video. Its grey, untextured blockout geometry and its placeholder shapes are never taken over.', '',
    'detailed_description:', body, '', 'overall_soundscape:', SOUND, '', 'non_diegetic_music:', music].join('\n'); }
/** o.keyframes = number of keyframe pictures in front of the draft's own pictures (References without the video); round 12: o.look = a variant of
 * LOOK_VARIANTS when the look still goes in as <Picture 1>, o.pictures = { old tag number: new number } for the draft's pictures (one pass) */
export function h3Frame(mode, prompt, o = {}) {
  let p = String(prompt == null ? '' : prompt); const k = Math.max(0, Math.min(9, Math.floor(+o.keyframes || 0))), look = mode === 'ref' && !k && o.look ? o.look : null;
  if (look && !LOOK_VARIANTS.includes(look)) throw new Error('Unknown look variant "' + look + '": the editor knows ' + LOOK_VARIANTS.join(' and ') + '.');
  if (mode === 'i2v' || k) p = p.replace(/^\s*<Video 1> is a (coarse|fine)-blockout[^\n]*(\n(?!\n)[^\n]*)*/i, '').trim();   // the blockout lead line is about the video
  if (k) p = p.replace(/<Picture (\d+)>/g, (m, n) => '<Picture ' + (+n + k) + '>').replace(/<Video 1>/g, '<Picture 1> to <Picture ' + k + '>');
  const bad = []; if (mode === 'ref' && !k && o.pictures) p = p.replace(/<Picture (\d+)>/g, (m, n) => (o.pictures[n] ? '<Picture ' + o.pictures[n] + '>' : (bad.push(m), m)));   // round 12: the still is picture 1, the draft's pictures follow
  // D112 (round 12 review F6): with o.count (the pictures that go up) every tag must name something that goes to ComfyUI: <Video 1> (not with keyframes), <Picture 1..count>, no <Audio>
  if (mode === 'ref' && o.count != null) { for (const m of p.matchAll(/<(Video|Audio|Picture) (\d+)>/g)) { const n = +m[2]; if (m[1] === 'Audio' || (m[1] === 'Video' && n !== 1) || (m[1] === 'Picture' && (n < 1 || n > o.count))) bad.push(m[0]); }
    if (bad.length) throw new Error('The prompt names ' + [...new Set(bad)].slice(0, 4).join(', ') + ', which does not go to ComfyUI (References takes ' + (k ? '' : '<Video 1> and ') + (o.count ? '<Picture 1> to <Picture ' + o.count + '>' : 'no picture') + '). Change the prompt. Nothing was started.'); }
  const body = clean(p, 6000) || 'Describe the shot.', music = musicOf(p);
  if (mode === 'i2v') return [H3_I2V_LINE, '', 'integrated_multimodal_description: [Shot 1] ' + body, '', 'overall_soundscape: ' + SOUND, '', 'non_diegetic_music: ' + music].join('\n');
  if (look) return lookFrame(look, body, music);
  const src = k ? '<Picture 1> to <Picture ' + k + '>' : '<Video 1>';
  const def = k ? src + ' are ' + (k === 5 ? 'five' : k) + ' frames of the coarse 3D blockout of this shot, evenly spaced from its first to its last moment and in this order. Together they provide the camera movement, the blocking (where each subject is and moves) and the timing.'
    : '<Video 1> is the coarse 3D blockout of this shot. It provides the camera movement, the blocking (where each subject is and moves) and the timing.';
  return ['subject_definitions:', def, '', 'summary:', '[reference generation] The target video is a realistic, finished shot that follows the camera movement, blocking and timing of ' + src + ', with the subjects, place and look described below.', '',
    'retention_analysis:', src + ' (camera, movement, composition): reference - Its camera path, subject movement, composition and timing guide the target video. Its grey, untextured blockout look and its placeholder shapes are not taken over.', '',
    'detailed_description:', body, '', 'overall_soundscape:', SOUND, '', 'non_diegetic_music:', music].join('\n');
}
// ---- round 11d (D95): the length on H3's 17k+5 grid, at least 124 frames (5.17 s, the note's "fastest / safest"), at most 362 (15.08 s)
// D114's run lengths (RUN_LENGTHS, runSeconds) went with D116: the take window (takewin.mjs) is the length of every run, for every provider.
export function h3Length(s) { const f = Math.round(Math.max(0, +s || 0) * 24), k = Math.round((f - 5) / 17); let frames = 17 * k + 5; const raised = frames < 124, cut = frames > 362;
  frames = Math.min(362, Math.max(124, frames)); return { frames, seconds: frames / 24, raised, cut }; }
// ---- round 11d (D96, D97): how References feeds H3. Set in the code; S3DBE_H3_REF=keyframes switches the input for a measurement.
// video: the blockout at half the target size (the Media Loader resamples every reference video to 24 fps, so fewer fps would not
// shorten the sequence); keyframes: five stills instead of the video; lora: the ref2v turbo LoRA instead of turbo_v4 (sigmas kept: the
// first stage runs 4 steps, which is what a 4-step LoRA is made for; the second stage is the workflow's own refinement).
// round 12 (D103): look = how the look still goes in next to the blockout video (LOOK_VARIANTS); S3DBE_H3_LOOK switches it for a measurement.
export const REF_SETTINGS = { input: process.env.S3DBE_H3_REF === 'keyframes' ? 'keyframes' : 'video', scale: 0.5, keyframes: 5, lora: 'minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors',
  look: LOOK_VARIANTS.includes(process.env.S3DBE_H3_LOOK) ? process.env.S3DBE_H3_LOOK : 'appearance' };
export const LORA_NODE = { ref: ['4044', 'Power Lora Loader (rgthree)'] };
// round 12 (D101): the path of the look still and the blockout inside the reference branch, by node id: the Media Loader 4032 sorts its list into
// pictures and videos, the Reference Splitter 4082:4076 hands picture 1 out on slot 0 and video 1 on slot 9, the reference node 4082:4075 reads them
// as ref_image_0 and ref_video_0 (checked against the V52 conversion, 21.11.2026). Checked before a run with a look still; a change is an error.
export const REF_ROUTE = { node: ['4082:4075', 'MiniMaxH3ReferenceToVideo'], split: ['4082:4076', 'MiniMaxH3ReferenceSplitter'], image: ['ref_images.ref_image_0', 0], video: ['ref_videos.ref_video_0', 9] };
// D111 (round 12 review F5): also the prompt edge (4035 → the reference node) and that the saved clip (4064) is made from the reference node
// (upstream through any link); checked before anything is uploaded, and again in fill().
const isLink = (v) => Array.isArray(v) && v.length === 2 && (typeof v[0] === 'string' || typeof v[0] === 'number') && Number.isInteger(v[1]);
function reaches(a, from, to) { const seen = new Set(), todo = [String(from)]; while (todo.length) { const k = todo.pop(); if (k === to) return true; if (seen.has(k) || !a[k]) continue; seen.add(k); for (const v of Object.values(a[k].inputs || {})) if (isLink(v)) todo.push(String(v[0])); } return false; }
export function checkRoute(a) { const R = REF_ROUTE, n = a[R.node[0]], s = a[R.split[0]], is = (l, id, slot) => Array.isArray(l) && String(l[0]) === id && l[1] === slot;
  if (!(n && n.class_type === R.node[1] && n.inputs && s && s.class_type === R.split[1] && s.inputs && is(s.inputs.references, NODES.ref.media[0], 0) && is(n.inputs[R.image[0]], R.split[0], R.image[1]) && is(n.inputs[R.video[0]], R.split[0], R.video[1])))
    throw new Error('The workflow has changed: the look still would not reach ref_image_0 and the blockout ref_video_0 of node ' + R.node[0] + '. Nothing was started.');
  if (!is(n.inputs.prompt, NODES.ref.prompt[0], 0)) throw new Error('The workflow has changed: node ' + R.node[0] + ' does not take its prompt from node ' + NODES.ref.prompt[0] + '. Nothing was started.');
  if (!reaches(a, NODES.ref.save[0], R.node[0])) throw new Error('The workflow has changed: the saved clip (node ' + NODES.ref.save[0] + ') is not made from node ' + R.node[0] + '. Nothing was started.'); return a; }
/** D111: every node id at most once on each level of the workflow (top level and each subgraph); else node modes and links would be ambiguous */
export function checkIds(wf) { const levels = [['the workflow', (wf && wf.nodes) || []], ...(((wf && wf.definitions && wf.definitions.subgraphs) || []).map((s) => ['subgraph ' + String(s.name || s.id).slice(0, 40), s.nodes || []]))];
  for (const [where, nodes] of levels) { const seen = new Set(); for (const x of nodes) { const id = x && x.id; if (seen.has(id)) throw new Error('The workflow has changed: node ' + id + ' appears twice in ' + where + '. Nothing was started.'); seen.add(id); } } return wf; }

/** fork (D119, criterion 8) with D100 and D112: which of the job's pictures go up, under which number, and the prompt for them. H3 takes one
 * figure picture per run (graphics memory, peak 23.5 of 24.5 GB): the first person's (cast-core.js h3Figure); Image to Video takes none.
 * The picture lines of the figures that stay behind leave the prompt. o.look = { ref } (the look still's file in the draft), o.keys = keyframes. */
export function h3Pick(mode, job, o = {}) {
  const tagOf = (im, i) => +((/(\d+)\s*$/.exec(String((im.ref && im.ref.tag) || im.tag || '')) || [])[1] || i + 1), imgs = job.images || [], k = Math.max(0, Math.floor(+o.keys || 0)), look = mode === 'ref' && !k && o.look ? o.look : null;
  const all = imgs.map((im, i) => ({ im, tag: tagOf(im, i) })), fig = h3Figure(imgs.map((im) => im.ref).filter(Boolean)), left = all.filter((x) => isFigureRef(x.im.ref) && (mode !== 'ref' || x.im.ref !== fig));
  const rest = mode === 'ref' ? all.filter((x) => !(look && x.im.ref && x.im.ref.file === look.ref) && !left.includes(x)).slice(0, 9 - k - (look ? 1 : 0)) : [];
  let pictures = null; if (mode === 'ref' && !k) { pictures = {}; const lk = look ? imgs.findIndex((im) => im.ref && im.ref.file === look.ref) : -1; if (lk >= 0) pictures[tagOf(imgs[lk], lk)] = 1; rest.forEach((x, i) => { pictures[x.tag] = i + 1 + (look ? 1 : 0); }); }
  return { prompt: dropPictureLines(job.prompt, left.map((x) => '<Picture ' + x.tag + '>')), rest, pictures, count: mode === 'ref' ? k + (look ? 1 : 0) + rest.length : null, figure: mode === 'ref' && fig ? fig.character : null, left: left.map((x) => x.im.ref.character) };
}

/** D82 to D91: the draft into a copy of the API prompt. o = { prompt, seconds, seed, res, aspect, media, prefix, lora, look }. */
export function fill(api, mode, o) {
  const N = NODES[mode]; if (!N) throw new Error('Unknown mode "' + mode + '".'); const S = SIZES[o.res]; if (!S) throw new Error('The size must be 480p or 720p.');
  const a = JSON.parse(JSON.stringify(api || {}));
  if (Object.values(a).some((n) => n && n.class_type === 'PathchSageAttentionKJ')) throw new Error('The workflow would patch Sage attention a second time (PATCH SAGE is on, and ComfyUI already runs with --use-sage-attention). Nothing was started.');
  for (const [what, [id, cls]] of Object.entries(N)) { const n = a[id]; if (!n || n.class_type !== cls || !n.inputs || typeof n.inputs !== 'object') throw new Error('The workflow has changed: node ' + id + ' (' + what + ') is missing or is not a ' + cls + '. Nothing was started.'); }
  if (o.look && mode === 'ref') checkRoute(a);   // round 12 (D101)
  const I = (w) => a[N[w][0]].inputs, aspect = o.aspect || '16:9 (Widescreen)';
  I('prompt').value = String(o.prompt || ''); I('seconds').value = +o.seconds; I('seed').noise_seed = Math.floor(+o.seed);
  Object.assign(I('base'), { aspect_ratio: aspect, megapixels: S.base }); Object.assign(I('target'), { aspect_ratio: aspect, megapixels: S.target });
  const m = I('media'); for (const k of Object.keys(m)) if (m[k] === null) delete m[k]; m.media_state = JSON.stringify(o.media || []);   // the loader's button fields are not inputs
  I('save').filename_prefix = o.prefix; I('preview').filename_prefix = o.prefix + '-preview';
  if (o.lora) { const [id, cls] = LORA_NODE[mode] || []; const n = id && a[id]; if (!n || n.class_type !== cls || !n.inputs || !n.inputs.lora_1) throw new Error('The workflow has changed: node ' + id + ' (lora) is missing or is not a ' + cls + '. Nothing was started.'); n.inputs.lora_1 = { ...n.inputs.lora_1, on: true, lora: o.lora }; }   // round 11d (D97)
  return a;
}
/** The clip of a finished run, from the save node's entry: a plain .mp4 name in output/3dbe only (AK106). */
export function pickOutput(h, saveId) {
  const list = (((h && h.outputs) || {})[saveId] || {}), all = [...(list.gifs || []), ...(list.videos || [])].filter((x) => x && (/\.mp4$/i.test(String(x.filename || '')) || /^video\//.test(String(x.format || ''))));
  if (!all.length) throw new Error('ComfyUI finished, but its save node has no video. Nothing was saved.');
  for (const x of all) { const f = String(x.filename || ''); if (!/^[A-Za-z0-9][\w.-]{0,150}\.mp4$/i.test(f) || f.includes('..') || x.subfolder !== '3dbe' || x.type !== 'output') throw new Error('ComfyUI named an output file the editor does not accept (' + upstream(JSON.stringify({ filename: f, subfolder: x.subfolder, type: x.type })).slice(0, 160) + '). Nothing was saved.'); }
  const x = all.find((e) => /-audio\.mp4$/i.test(e.filename)) || all[all.length - 1]; return { filename: x.filename, subfolder: x.subfolder, type: x.type };
}

// ---- the API prompt of a mode: cached per computer, workflow and mode (D87)
// review F6: the browser goes to the checked IP itself (no name to resolve; Chrome's resolver maps every name to nothing), may only GET
// or HEAD that origin, and may open a WebSocket only to that origin (ComfyUI's frontend opens /ws while it starts; it carries the
// server's status and the client's feature flags, no write path). Service workers are bypassed.
async function convert(address, pin, wf, modes) {
  const { launchBrowser } = await coreImport('browser.mjs'), port = new URL(address).port, ip = String(pin.address), origin = 'http://' + (ip.includes(':') ? '[' + ip + ']' : ip) + ':' + port;
  if (!comfy.isLoopIp(ip)) throw new Error('The conversion runs only against this computer.');
  const b = await launchBrowser(['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ' + (ip.includes(':') ? '[' + ip + ']' : ip)]);
  try {
    const pg = await b.newPage(); await pg.setBypassServiceWorker(true).catch(() => {}); await pg.setRequestInterception(true);
    await pg.evaluateOnNewDocument((o) => { const W = window.WebSocket, host = new URL(o).host;
      function Guard(url, p) { const u = new URL(url, location.href); if (u.host !== host || !/^wss?:$/.test(u.protocol)) throw new DOMException('blocked by 3DBE: ' + u.host, 'SecurityError'); return p === undefined ? new W(url) : new W(url, p); }
      Guard.prototype = W.prototype; Object.assign(Guard, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = Guard; }, origin);
    pg.on('request', (r) => { let ok = false; try { const u = new URL(r.url()); ok = (u.origin === origin && (r.method() === 'GET' || r.method() === 'HEAD')) || u.protocol === 'data:' || u.protocol === 'blob:'; } catch (e) {} (ok ? r.continue() : r.abort('blockedbyclient')).catch(() => {}); });
    await pg.goto(origin + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await pg.waitForFunction(() => window.app && window.app.graph && typeof window.app.graphToPrompt === 'function' && typeof window.app.loadGraphData === 'function', { timeout: 120000 });
    const r = await pg.evaluate(async (w, modes) => {
      await window.app.loadGraphData(w, true, true, '3DBE');
      const g = window.app.graph, miss = [];
      const deep = (n, m) => { n.mode = m; const sg = n.subgraph; if (sg && Array.isArray(sg.nodes)) for (const c of sg.nodes) deep(c, m); };
      for (const [id, m] of Object.entries(modes)) { const n = g.getNodeById(+id); if (n) deep(n, m); else miss.push(id); }
      const p = await window.app.graphToPrompt(); return { output: p && p.output, miss };
    }, wf, modes);
    if (r.miss.length) throw new Error('ComfyUI did not load these nodes of the workflow: ' + r.miss.slice(0, 8).join(', ') + '.');
    if (!r.output || typeof r.output !== 'object' || !Object.keys(r.output).length) throw new Error('ComfyUI made an empty prompt from the workflow.');
    return r.output;
  } finally { await b.close().catch(() => {}); }
}
/** review F8: every node of the API prompt belongs to a group this mode turns on, or is one of the always-on nodes outside every
 * group (the loaders); anything else (another branch, a bypassed group, a stray save node) is an error, also for a cached prompt. */
export function checkScope(api, wf, mode) { const modes = planModes(wf, mode), groups = (wf && wf.groups) || [], ok = new Set(Object.entries(modes).filter(([, m]) => m === 0).map(([id]) => String(id)));
  for (const n of wf.nodes || []) if (n && n.mode === 0 && Array.isArray(n.pos) && !groups.some((g) => Array.isArray(g.bounding) && inBox(n, g))) ok.add(String(n.id));
  const bad = Object.keys(api || {}).filter((k) => !ok.has(String(k).split(':')[0])); if (bad.length) throw new Error('The API prompt has nodes outside the chosen branch (' + bad.slice(0, 8).join(', ') + '). Nothing was started.'); return api; }
export function cacheFileOf(raw, wf, mode) { const key = crypto.createHash('sha256').update(raw).update(JSON.stringify([CONVERT_V, comfy.hostName(), mode, planModes(wf, mode)])).digest('hex').slice(0, 16);
  return path.join(configDir(), 'comfyui-api', mode + '-' + key + '.json'); }
export async function apiPrompt(run, mode, wfFile) {
  const raw = fs.readFileSync(wfFile); if (raw.length > 8 * 1024 * 1024) throw new Error('The workflow file is larger than 8 MB.');   // review F7
  const wf = checkIds(JSON.parse(raw.toString('utf8'))) /* D111 */, modes = planModes(wf, mode), f = cacheFileOf(raw, wf, mode), dir = path.dirname(f);
  let j = null; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {} if (j && j.output) return checkScope(j.output, wf, mode);
  const output = checkScope(await convert(run.cfg.address, run.pin, wf, modes), wf, mode);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); for (const x of fs.readdirSync(dir)) if (x.startsWith(mode + '-') && x !== path.basename(f)) try { fs.unlinkSync(path.join(dir, x)); } catch (e) {}
  fs.writeFileSync(f, JSON.stringify({ host: comfy.hostName(), mode, workflow: path.basename(wfFile), made: new Date().toISOString(), output }, null, 1)); return output;
}

// ---- calls to the checked address
const call = (run, method, p, o = {}) => comfy.pinned(run.cfg.address, run.pin, { method, p, signal: AbortSignal.timeout(o.ms || 30000), ...o });
const js = (r) => { try { return JSON.parse(r.buf.toString('utf8')); } catch (e) { return null; } };
async function postJson(run, p, body) { const b = Buffer.from(JSON.stringify(body)); return call(run, 'POST', p, { body: b, headers: { 'content-type': 'application/json' } }); }
async function upload(run, file, name, sub) {
  if (!/^[\w.-]{1,120}$/.test(name) || !/^3dbe\/[0-9a-f]{12}$/.test(sub)) throw new Error('bad upload name'); const data = fs.readFileSync(file), bd = '----3dbe' + crypto.randomBytes(12).toString('hex');
  const type = /\.png$/i.test(name) ? 'image/png' : /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'video/mp4', part = (k, v) => `--${bd}\r\ncontent-disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`;
  const body = Buffer.concat([Buffer.from(`--${bd}\r\ncontent-disposition: form-data; name="image"; filename="${name}"\r\ncontent-type: ${type}\r\n\r\n`), data, Buffer.from('\r\n' + part('subfolder', sub) + part('type', 'input') + part('overwrite', 'false') + `--${bd}--\r\n`)]);
  const r = await call(run, 'POST', '/upload/image', { body, headers: { 'content-type': 'multipart/form-data; boundary=' + bd }, ms: 120000 }), j = js(r);
  if (r.status !== 200 || !j || j.name !== name || j.subfolder !== sub) throw new Error('ComfyUI did not take the upload of ' + name + ' (' + r.status + ').');   // D109: exactly the name and folder sent (a renamed copy would be another file)
  return sub + '/' + j.name + ' [input]';
}
const errOf = (h) => { const m = ((h.status && h.status.messages) || []).find((x) => Array.isArray(x) && x[0] === 'execution_error'), e = m && m[1] || {};
  return String(e.exception_message || e.exception_type || 'no reason given').replace(/[A-Za-z]:\\Users\\[^\\\s"']+/gi, '~').trim(); };

// ---- runs this helper queued, by draft: only these can be cancelled. job.json keeps address, prompt id and fingerprint, so after a
// helper restart a run is found again (review F11): Cancel reaches it, a second Generate follows it instead of queuing a second one.
const RUNS = new Map();
const fpOf = (mode, res, seconds, prompt) => crypto.createHash('sha1').update(JSON.stringify([mode, res, +seconds, String(prompt || '')])).digest('hex').slice(0, 16);
async function queueOf(run) { const qr = await call(run, 'GET', '/queue'); if (qr.status !== 200) throw new Error('ComfyUI did not show its queue (' + qr.status + ').'); const qq = js(qr) || {}, ids = (l) => (Array.isArray(l) ? l : []).map((x) => (Array.isArray(x) ? x[1] : null));
  return { running: ids(qq.queue_running), pending: ids(qq.queue_pending) }; }
async function historyOf(run, pid) { const hr = await call(run, 'GET', '/history/' + encodeURIComponent(pid)).catch(() => null), hj = hr && hr.status === 200 ? js(hr) : null; return (hj && hj[pid]) || null; }
/** D82 to D91: start if needed, convert, upload, queue, wait, fetch. o = { draftId, job, local, startImage, self, on, out, prev }. */
export async function generate(o) {
  if (RUNS.has(o.draftId)) throw new Error('A local run of this draft is already going on.');
  const on = o.on || {}, run = await comfy.ensureRunning(o.self || [], on);
  try { return await generate1(o, run); }
  finally {   // round 11c: after every own run (done, error, cancel) our own ComfyUI gives the graphics memory back; a ComfyUI you started is never told to
    if (run.who === 'ours') { const pm = /:(\d{1,5})$/.exec(run.cfg.address || ''), port = pm ? Number(pm[1]) : 0;   // Nachreview N1: only after a fresh check that the process behind the endpoint is still the one 3DBE started
      if (await comfy.ownListenerConfirmed(port).catch(() => false)) { const r = await postJson(run, '/free', { unload_models: true, free_memory: true }).catch((e) => ({ status: String(e.message || e) })); if (on.log) on.log('Asked ComfyUI to free its memory (' + r.status + ').'); }
      else if (on.log) on.log('Did not ask ComfyUI to free its memory: the process at ' + run.cfg.address + ' is not confirmed as the one 3DBE started.'); } }
}
async function generate1(o, run) {
  const mode = o.local && o.local.mode === 'ref' ? 'ref' : 'i2v', res = o.local && o.local.res === '720p' ? '720p' : '480p', id = o.draftId, on = o.on || {}, st = (s, t) => on.status && on.status(s, t);
  const len = h3Length(+o.job.seconds || 5), t0 = Date.now(), seconds = len.seconds, frames = len.frames, keys = mode === 'ref' && Array.isArray(o.keyframes) ? o.keyframes : null;
  const look = mode === 'ref' && !keys && o.look && o.look.file ? { ...o.look, variant: REF_SETTINGS.look } : null;   // round 12 (D100)
  // D111, D112 (round 12 review F5, F6): what goes up and the frame are worked out first, so an unresolvable tag stops the run before any upload
  const imgs = o.job.images || [], pk = h3Pick(mode, o.job, { look, keys: keys ? keys.length : 0 }), rest = pk.rest;   // fork (D119, criterion 8): one figure picture per run, the lines of the others leave the prompt
  if (pk.left.length && on.log) on.log('H3 takes one figure picture per run: ' + (pk.figure ? 'the picture of ' + pk.figure + ' goes up' : 'no figure picture goes up') + ', not sent: ' + pk.left.join(', ') + '.');
  const frame = h3Frame(mode, pk.prompt, { keyframes: keys ? keys.length : 0, look: look && look.variant, pictures: pk.pictures, count: pk.count }) /* D93, D100, D112 */;
  // D110 (round 12 review F4): the fingerprint also covers the content of the draft's pictures (the look still among them), so a changed picture is a new request
  const dig = crypto.createHash('sha1'); for (const im of imgs) { const rf = im.ref && im.ref.file; if (rf) { dig.update(rf + '\0'); try { dig.update(fs.readFileSync(path.join(o.job.dir || '', rf))); } catch (e) { dig.update('missing'); } } }
  const fp = fpOf(mode, res, seconds, o.job.prompt) + (keys ? '-k' : '') + (look ? '-l' + look.variant[0] : '') + (o.window ? '-w' + Math.round(o.window.start * 24) : '') /* D116: another window is another run, also with the same prompt */ + (o.manifestHash ? '-m' + o.manifestHash.slice(0, 12) : '') /* fork (D120, ADR 0018): the manifest of the send (blockout, references, prompt, window); was the blockout key of D116 */ + '-' + dig.digest('hex').slice(0, 12);
  // review F11: the same request is already in this ComfyUI (queued, running or finished): follow it, no second /prompt
  const pv = o.prev; if (pv && pv.provider === 'comfyui' && typeof pv.id === 'string' && /^[\w-]{1,80}$/.test(pv.id) && pv.fp === fp && pv.address === run.cfg.address) {
    const q = await queueOf(run).catch(() => null), h = await historyOf(run, pv.id);
    if ((q && (q.running.includes(pv.id) || q.pending.includes(pv.id))) || (h && h.status && h.status.status_str !== 'error')) { const me = { promptId: pv.id, run, cancelled: false }; RUNS.set(id, me);
      const info = { id: pv.id, mode, resolution: res, seed: pv.seed, seconds, frames, take: o.take != null ? +o.take : +o.job.seconds || null, runSeconds: o.runSec != null ? o.runSec : null /* D114 */, window: o.window || null /* D116 */, look: look ? look.variant : null, comfy: run.who, workflow: run.cfg.workflow, client: pv.client, address: run.cfg.address, fp, followed: true }; if (on.queued) on.queued(info);
      if (on.log) on.log('This exact request is already in ComfyUI (' + pv.id + '). Following it, not queuing it again.'); return follow(me, mode, res, info, t0, o, st, id); } }
  st('generate', 'Preparing the H3 workflow (' + MODES[mode] + ')'); const api = await apiPrompt(run, mode, comfy.workflowFile(run.cfg)); if (look) checkRoute(api);   // D111: before any upload
  // D109 (round 12 review F3): every run uploads into a folder of its own (3dbe/<12 hex>) and never overwrites; two helpers at one ComfyUI cannot swap inputs
  st('upload', 'Uploading to ComfyUI'); const media = [], sub = '3dbe/' + crypto.randomBytes(6).toString('hex'), up = (f, name) => upload(run, f, name, sub);
  if (mode === 'ref') { if (keys) { let k = 0; for (const f of keys) media.push({ kind: 'picture', file: await up(f, '3dbe-' + id + '-key' + ++k + '.png'), enabled: true }); }   // D96: five stills instead of the video
    else media.push({ kind: 'video', file: await up(o.job.video.file, '3dbe-' + id + '-blockout.mp4'), has_audio: false, audio_mode: 'paired', enabled: true });
    if (look) media.push({ kind: 'picture', file: await up(look.file, '3dbe-' + id + '-look.png'), enabled: true });   // round 12 (D101): the look still is picture 1 (ref_image_0)
    let n = 0; for (const { im } of rest) media.push({ kind: 'picture', file: await up(im.file, '3dbe-' + id + '-pic' + ++n + (/\.png$/i.test(im.file) ? '.png' : '.jpg')), enabled: true }); }
  else { if (!o.startImage) throw new Error('There is no start image for Image to Video.'); media.push({ kind: 'picture', file: await up(o.startImage, '3dbe-' + id + '-start' + (/\.png$/i.test(o.startImage) ? '.png' : '.jpg')), enabled: true }); }
  const seed = crypto.randomInt(1, 2 ** 31 - 1);
  const prompt = fill(api, mode, { prompt: frame, lora: mode === 'ref' ? REF_SETTINGS.lora : null, look: !!look, seconds, seed, res, aspect: '16:9 (Widescreen)', media, prefix: '3dbe/' + id + '-' + mode });
  const client_id = crypto.randomBytes(16).toString('hex'), q = await postJson(run, '/prompt', { prompt, client_id }), qj = js(q) || {};
  if (q.status !== 200 || typeof qj.prompt_id !== 'string' || !/^[\w-]{1,80}$/.test(qj.prompt_id)) { const ne = qj.node_errors && Object.entries(qj.node_errors).map(([k, v]) => k + ': ' + ((v.errors || [])[0] || {}).message).join('; ');
    throw new Error('ComfyUI did not take the prompt: ' + upstream((qj.error && qj.error.message) || ('answer ' + q.status)) + (ne ? ' (' + upstream(ne) + ')' : '') + '. Nothing was saved.'); }
  const me = { promptId: qj.prompt_id, run, cancelled: false }; RUNS.set(id, me);
  const info = { id: me.promptId, mode, resolution: res, seed, seconds, frames, take: o.take != null ? +o.take : +o.job.seconds || null, runSeconds: o.runSec != null ? o.runSec : null /* D114 */, window: o.window || null /* D116 */, refInput: mode === 'ref' ? (keys ? 'keyframes' : 'video') : null, look: look ? look.variant : null, lora: mode === 'ref' ? REF_SETTINGS.lora : null, comfy: run.who, workflow: run.cfg.workflow, client: client_id.slice(0, 8), address: run.cfg.address, fp }; if (on.queued) on.queued(info);
  return follow(me, mode, res, info, t0, o, st, id);
}
async function follow(me, mode, res, info, t0, o, st, id) {
  const run = me.run;
  try {
    st('wait', 'MiniMax H3 is making the video (' + MODES[mode] + ', ' + res + ')'); let gone = 0;
    for (let i = 0; ; i++) {
      if (Date.now() - t0 > RUN_MS) { await cancel(id).catch(() => {}); throw new Error('Gave up waiting for ComfyUI after 30 minutes. The run was cancelled.'); }
      await sleep(POLL_MS); if (me.cancelled) throw new Error('The run was cancelled. Nothing was saved.');
      const h = await historyOf(run, me.promptId);
      if (h && h.status && h.status.status_str === 'error') throw new Error('ComfyUI stopped with an error: ' + upstream(errOf(h)));
      if (h && h.status && (h.status.completed || h.status.status_str === 'success')) {
        const out = pickOutput(h, NODES[mode].save[0]); st('download', 'Fetching the video from ComfyUI');
        await comfy.download(run.cfg.address, run.pin, '/view?filename=' + encodeURIComponent(out.filename) + '&subfolder=3dbe&type=output', o.out);   // review F9
        return { ...info, ms: Date.now() - t0, output: out.filename };
      }
      if (!h && i % 5 === 4) { const q = await queueOf(run).catch(() => null);   // still waiting or running?
        if (q && !q.running.includes(me.promptId) && !q.pending.includes(me.promptId)) { if (++gone >= 3) throw new Error('ComfyUI no longer knows this run (it is neither queued nor finished). Nothing was saved.'); } else gone = 0; }
    }
  } finally { RUNS.delete(id); }
}
/** Cancels this draft's run, only when ComfyUI confirms it (review F10): running → /interrupt with its prompt id, waiting → removed from
 * /queue, anything else → "not confirmed", nothing sent. After a helper restart the run comes from job.json (`rec`) at the same address. */
export async function cancel(id, rec = null, self = []) {
  let me = RUNS.get(id);
  if (!me) { if (!rec || rec.provider !== 'comfyui' || typeof rec.id !== 'string' || !/^[\w-]{1,80}$/.test(rec.id)) return { error: 'No local run of this draft is going on.' };
    const t = await comfy.localTarget(self); if (rec.address !== t.cfg.address) return { error: 'This run was queued at another ComfyUI address. Nothing was cancelled.' }; me = { promptId: rec.id, run: { cfg: t.cfg, pin: t.pin }, cancelled: false }; }
  let q; try { q = await queueOf(me.run); } catch (e) { return { error: 'The run is not confirmed (' + e.message + '). Nothing was cancelled.' }; }
  let r; if (q.running.includes(me.promptId)) r = await postJson(me.run, '/interrupt', { prompt_id: me.promptId }); else if (q.pending.includes(me.promptId)) r = await postJson(me.run, '/queue', { delete: [me.promptId] });
  else return { error: 'The run is not confirmed as running or waiting in ComfyUI. Nothing was cancelled.' };
  if (r.status !== 200) return { error: 'ComfyUI did not take the cancel (' + r.status + ').' };
  me.cancelled = true; return { ok: true, prompt: me.promptId };
}
export const runningFor = (id) => RUNS.has(id);

// ---- D82: the provider entry (the run itself goes through bridge.mjs sendLocal and generate() above)
export const adapter = {
  id: 'comfyui', label: 'ComfyUI · H3 · local', unit: null, mode: 'local', plans: null, credit: null,
  hint: 'Local · free · uses this computer\'s GPU. MiniMax H3 through your ComfyUI (workflow ULTRA V3, FAST branch); 3DBE starts ComfyUI when it is not running.',
  draft: { resolution: '480p' }, finalizeTo: [],
  limits: { secs: [3, 30],   /* round 11d (D95): H3 makes 124 to 362 frames; a longer take is cut to 15.08 s and the draft page says so */ images: 9, videos: 1, audios: 0, audioSecs: 0, promptChars: null },
  tags: { video: (n) => '<Video ' + n + '>', image: (n) => '<Picture ' + n + '>', audio: (n) => '<Audio ' + n + '>' },
  idem: (id) => 'comfyui-' + id,
  // fork (D119, criterion 8): of the figures' pictures one goes up per run (h3Pick), so only that one counts against the nine
  imageCount: (job) => { const refs = (job.images || []).map((im) => im.ref).filter(Boolean); return (job.images || []).filter((im) => !isFigureRef(im.ref)).length + (h3Figure(refs) ? 1 : 0); },
  async auth() { return comfy.localAuth(); },
  async check() { return comfy.testComfy([]); },
  async price() { return { amount: 0, unit: null, estimate: false, live: true, source: 'Local · free · uses this computer\'s GPU. Nothing is charged.' }; },
  buildRequest(job) { return { rest: { url: '(the ComfyUI address saved in Settings)/prompt', method: 'POST', body: { workflow: 'MiniMax H3 ULTRA V3', mode: 'References to Video or Image to Video (chosen on Generate)', seconds: job.secs, frames: h3Frames(job.secs), size: '480p (864 × 480) or 720p (1280 × 736)', cost: 'free', prompt: job.prompt } },
    uploads: [...(job.video ? [{ file: job.video.label, type: job.video.type }] : []), ...job.images.map((r) => ({ file: r.label, type: r.type }))] }; },
  async submit() { throw new Error('ComfyUI runs on this computer through the local path, not through submit.'); },
  async poll() { return { state: 'unknown' }; },
  async finalize() { throw new Error('ComfyUI cannot finalize a draft.'); },
};
