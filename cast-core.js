// Cast (fork file, D119, spec docs/specs/spec-cast.md): who the capsules and grey shapes of a blockout are. Pure functions only (no files,
// no network, no DOM): the helper (bridge.mjs and the providers) and the Cast window (cast-ui.js) use the same ones, so
// what the window previews is what the prompt writer writes. projects/<id>/cast.json is a list of
//   { name, kind: person | animal | object | place, look, pose?, poseBy?, clothing?, cue?, picture?, pill?, pillHex? }
// poseBy: "you" marks a pose that was typed or edited by hand in the Cast window. Only such a pose reaches a prompt: a pose from
// "describe characters" is a studio pose for pictures of the figure and stays out (no silent change of existing projects' prompts).
// pill and pillHex are the editor's label for a capsule. They never reach a prompt (criteria 6 and 6b): the prompt finds a figure
// by its place, facing or prop (cue) and says who it is, what it wears and, when the pose is filled, how it starts (sitting,
// standing, kneeling: the capsule cannot show that). It never describes a marking of the placeholder.

/** the pill colours of the card, in the order they are handed out */
export const PILLS = { red: '#ff2d20', yellow: '#ffcc00', green: '#3ccf6e', blue: '#2fb4ff', magenta: '#ff2dd4', orange: '#ff8a1f', cyan: '#00d5ff', 'lime green': '#7dff3a' };
export const KINDS = ['person', 'animal', 'object', 'place'];
export const PICTURE = /^cast-pictures\/[a-z0-9][a-z0-9-]{0,80}\.(jpg|png|webp)$/;
// fork (D132, docs/specs/spec-character-library.md): what a figure brought along from the character library, as copies in this project.
// extras: more pictures of the figure (cast-pictures/), voice: one sound file (cast-media/) with its length, library: where it came from.
export const VOICE = /^cast-media\/[a-z0-9][a-z0-9-]{0,80}\.(mp3|wav|m4a)$/, EXTRAS_MAX = 8;
// fork (D136, ADR 0020): the figure's videos, as copies in this project (cast-media/). They go out only when a draft adds one.
export const VIDEO = /^cast-media\/[a-z0-9][a-z0-9-]{0,80}\.(mp4|mov)$/, VIDEO_ROLES = ['motion', 'voicesheet'], VIDEOS_MAX = 9;
const videosOf = (o) => { const seen = new Set(), out = []; for (const v of Array.isArray(o.videos) ? o.videos : []) { const file = String((v && v.file) || ''), secs = +(v && v.seconds);
    if (!VIDEO.test(file) || seen.has(file) || !VIDEO_ROLES.includes(v.role) || !(secs > 0) || secs > 30.05) continue; seen.add(file); out.push({ file, role: v.role, seconds: +secs.toFixed(2) }); } return out.slice(0, VIDEOS_MAX); };
const extrasOf = (o) => [...new Set((Array.isArray(o.extras) ? o.extras : []).map(String).filter((x) => PICTURE.test(x) && x !== String(o.picture || '')))].slice(0, EXTRAS_MAX);
const libraryOf = (o) => { const l = o.library; return l && typeof l === 'object' && /^[a-z0-9][a-z0-9-]{0,40}$/.test(String(l.slug || '')) && /^[0-9a-f]{8,64}$/.test(String(l.rev || '')) ? { slug: String(l.slug), rev: String(l.rev) } : null; };
const one = (s, cap) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, cap);
const plain = (s) => one(s, 2000).replace(/[.\s]+$/, '');
const rx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const isFigure = (c) => !!c && c.kind !== 'place';
export const isLiving = (c) => !!c && (c.kind === 'person' || c.kind === 'animal');
/** the pose of a figure as it goes into a prompt: only a person's or animal's, only when it was set by hand (poseBy "you"); else '' */
export const startingPose = (c) => (isLiving(c) && c.poseBy === 'you' ? plain(c.pose) : '');

/** one entry as the editor uses it; missing fields are empty (a file from before D119 opens without an error) */
export function normFigure(c) {
  const o = c && typeof c === 'object' ? c : {};
  return { name: one(o.name, 60), kind: KINDS.includes(o.kind) ? o.kind : 'person', look: one(o.look, 300), pose: one(o.pose, 200), poseBy: o.poseBy === 'you' && one(o.pose, 200) ? 'you' : '', clothing: one(o.clothing, 300), cue: one(o.cue, 200),
    picture: PICTURE.test(String(o.picture || '')) ? String(o.picture) : '', pill: one(o.pill, 24).toLowerCase(), pillHex: /^#[0-9a-f]{6}$/i.test(String(o.pillHex || '')) ? String(o.pillHex).toLowerCase() : '',
    ...(() => { const ex = extrasOf(o), v = VOICE.test(String(o.voice || '')) ? String(o.voice) : '', secs = +o.voiceSecs, lib = libraryOf(o), vd = videosOf(o);   /* fork (D132): only when filled, so a figure without them is what it was */
      return { ...(ex.length ? { extras: ex } : {}), ...(v ? { voice: v, voiceSecs: isFinite(secs) && secs > 0 && secs <= 30.05 ? +secs.toFixed(2) : 0 } : {}), ...(lib ? { library: lib } : {}), ...(vd.length ? { videos: vd } : {}) /* fork (D136) */ }; })() };
}
export const normCast = (list) => (Array.isArray(list) ? list.filter((c) => c && typeof c === 'object' && one(c.name, 60)).map(normFigure) : []);

// ---- the file ------------------------------------------------------------------------------------------------------------
const FIELDS = ['look', 'pose', 'poseBy', 'clothing', 'cue', 'picture', 'pill', 'pillHex', 'extras', 'voice', 'voiceSecs', 'library' /* fork (D132) */, 'videos' /* fork (D136) */];   // poseBy: set when the window says the pose was edited by hand, gone with the pose
/** "describe characters" (the helper's Claude run) only ADDS the names the file lacks: every entry that is there stays as it is in
 * the file, with every field (clothing, cue, picture, pill and fields this editor does not know). The trap of ENTWICKLUNG_de.md. */
export function mergeCast(raw, described) {
  const old = Array.isArray(raw) ? raw.filter((c) => c && typeof c === 'object' && one(c.name, 60)) : [], have = new Set(old.map((c) => one(c.name, 60))), out = [...old];
  for (const x of Array.isArray(described) ? described : []) { const n = normFigure(x); if (!n.name || !n.look || have.has(n.name)) continue; have.add(n.name);
    out.push({ name: n.name, kind: n.kind, look: n.look, ...(n.pose ? { pose: n.pose } : {}), source: 'claude' }); }
  return out;
}
/** Save from the Cast window: `edited` are the figures of the window, each with `was` (its name in the file, '' for a new one).
 * An entry keeps the fields the window does not know (source and so on); places and whatever the window does not show stay. */
export function saveCast(raw, edited, opt = {}) {   // fork (D137): opt.places = the window shows the places too (a location of the asset library), so it saves and removes them
  const old = Array.isArray(raw) ? raw.filter((c) => c && typeof c === 'object') : [], byName = new Map(old.map((c) => [one(c.name, 60), c])), used = new Set(), names = new Set(), out = [];
  if (!Array.isArray(edited) || edited.length > 60) throw new Error('The cast is a list of up to 60 figures.');
  for (const e of edited) { const n = normFigure(e); if (!n.name) throw new Error('Every figure needs a name.'); if (!isFigure(n) && !opt.places) throw new Error('The Cast window saves people and objects, not places.');
    if (names.has(n.name.toLowerCase())) throw new Error('Two figures are called "' + n.name + '". Give each its own name.'); names.add(n.name.toLowerCase());
    const was = one(e && e.was, 60), src = byName.get(was) || {}; if (was) used.add(was);
    const o = { ...src, name: n.name, kind: n.kind }; for (const k of FIELDS) { if (n[k]) o[k] = n[k]; else delete o[k]; }
    if (!isLiving(n)) { delete o.clothing; delete o.pose; delete o.poseBy; delete o.pill; delete o.pillHex; delete o.voice; delete o.voiceSecs; delete o.videos; }   // an object has no clothing and no capsule
    if (!isFigure(n)) delete o.cue;   // fork (D137): a place is not found in the blockout, it is the blockout's set
    if (o.pill && !o.pillHex && PILLS[o.pill]) o.pillHex = PILLS[o.pill];
    out.push(o); }
  const shown = new Set((Array.isArray(edited) ? edited : []).map((e) => one(e && e.was, 60)).filter(Boolean));
  for (const c of old) { const nm = one(c.name, 60); if (!opt.places && !isFigure(normFigure(c)) && !shown.has(nm) && !names.has(nm.toLowerCase())) out.push(c); }   // places stay; a figure the window removed goes
  return out;
}

// ---- warnings (criterion 3) ----------------------------------------------------------------------------------------------
/** the words of the pill colours in use: "lime green" counts as itself and as its words */
export function pillWords(cast) {
  const out = new Set(); for (const c of normCast(cast)) { if (!c.pill || !isLiving(c)) continue; out.add(c.pill); for (const w of c.pill.split(/[^a-z]+/)) if (w.length >= 3) out.add(w); }
  return [...out].sort((a, b) => b.length - a.length);
}
/** the first of `words` that `text` names, on a word boundary, upper or lower case; '' when none */
export function colourIn(text, words) { const t = String(text || ''); for (const w of words || []) if (new RegExp('(?<!\\w)' + rx(w).replace(/ /g, '[\\s-]+') + '(?!\\w)', 'i').test(t)) return w; return ''; }
/** what is missing or risky on one figure: [{ code: 'clothing' | 'cue' | 'colour', word? }] */
export function warningsOf(fig, cast) {
  const f = normFigure(fig), all = normCast(cast), out = [];
  if (f.kind === 'person' && !f.clothing) out.push({ code: 'clothing' });
  if (f.kind === 'person' && !f.cue && all.filter((c) => c.kind === 'person').length > 1) out.push({ code: 'cue' });
  if (isFigure(f)) { const w = colourIn(f.cue + ' . ' + f.look + (startingPose(f) ? ' . ' + f.pose : ''), pillWords(all)); /* cue, look and a pose set by hand: what reaches the prompt beside the clothing */ if (w) out.push({ code: 'colour', word: w }); }
  return out;
}
export const WARN_TEXT = {
  clothing: (f) => ['Clothing missing.', `Without it the model dresses ${f.name} like the pill (round 12: the pilot came out in a red suit).`],
  cue: (f) => [`How does the model find ${f.name}?`, 'With more than one person, say where the capsule stands, where it faces or what it carries.'],
  colour: (f, w) => [`"${w.word}" names a pill colour.`, 'Colour words dye the figure, even when the prompt forbids them (test 22.11.: striped trousers). Describe place, facing or prop instead.'],
};

// ---- the prompt lines (criteria 5, 6, 6b, 7) -----------------------------------------------------------------------------
const SHE = /\b(woman|girl|female|lady|she|her|actress|mother|waitress|queen|wife|daughter|sister|grandmother)\b/i, HE = /\b(man|boy|male|he|his|guy|actor|father|waiter|king|husband|son|brother|grandfather)\b/i;
/** "She" or "He" when the look says so, else the name (never a guess) */
export function subjectOf(fig) { const f = normFigure(fig), s = SHE.test(f.look), h = HE.test(f.look); return f.kind === 'person' && s !== h ? (s ? 'She' : 'He') : f.name; }
/** the line of a figure's picture; `tag` in the spelling of the prompt (@image2, <Picture 2>, <<<Image2>>>) */
export function pictureLine(tag, name, kind) {
  return kind === 'object' ? `${tag} is the look of ${name}: shape, colour and materials only; ignore its background and lighting.` : `${tag} is the look of ${name}: face, hair and clothing only; ignore its background and lighting.`;
}
// fork (D136, ADR 0020): a reference video of a figure. One function writes its line, for the helper's two prompt writers and for the
// draft page's "Add": whose it is, what to take from it, and that camera, place and timing come only from the blockout.
export function videoLine(tag, name, role) {
  return role === 'voicesheet' ? `${tag} is a speaking reference of ${name}: take only the face, the mouth movement and the voice from it. Camera, place, framing and timing come only from @Video1; ignore its background and lighting.`
    : `${tag} is a motion reference of ${name}: take only the way ${name} moves from it. Camera, place, framing and timing come only from @Video1; ignore its background and lighting.`;
}
const namesTag = (text, tag) => new RegExp('(?<![\\w@])' + rx(tag) + '(?!\\d)', 'i').test(String(text || ''));
/** `text` with the line of every video whose tag it does not name yet, at the end of its first paragraph. lines = [{ tag, line }] */
export function withVideoLines(text, lines) {
  const t = String(text || ''), add = (lines || []).filter((l) => l && l.tag && l.line && !namesTag(t, l.tag)).map((l) => l.line); if (!add.length) return t;
  const i = t.indexOf('\n\n'); return i < 0 ? t.replace(/\n+$/, '') + '\n' + add.join('\n') + (/\n$/.test(t) ? '\n' : '') : t.slice(0, i) + '\n' + add.join('\n') + t.slice(i);
}
/** `text` without exactly this line (a line the user edited stays) */
export function dropVideoLine(text, line) { const t = String(text || ''), i = ('\n' + t).indexOf('\n' + line + '\n'); return i < 0 ? (t.endsWith('\n' + line) ? t.slice(0, -line.length - 1) : t) : t.slice(0, i) + t.slice(i + line.length + 1); }
/** The lines of one figure. o.ref = the tag of the blockout (@Video1, or the frames sheet), o.picture = the tag of its picture or ''. */
export function figureLines(fig, o = {}) {
  const f = normFigure(fig), ref = o.ref || '@Video1', cue = plain(f.cue), look = plain(f.look), out = [];
  if (!f.name || !isFigure(f)) return out;
  if (isLiving(f)) {
    out.push(`The capsule${cue ? ' ' + cue : ''} in ${ref} is ${f.name}. It is only a placeholder and never shows.`);
    if (o.picture) out.push(pictureLine(o.picture, f.name, f.kind));
    if (look) out.push(`${f.name}: ${look}.`);
    if (plain(f.clothing)) out.push(`${subjectOf(f)} wears ${plain(f.clothing)}.`);
    if (startingPose(f)) out.push(`${f.name}, starting pose: ${startingPose(f)}.`);   // a capsule cannot show whether a figure sits, stands or kneels; what happens next comes from the scenes
  } else {
    out.push(`The grey shape${cue ? ' ' + cue : ''} in ${ref} is ${f.name}${look ? ': ' + look : ''}. Rebuild it as a real object of the same size in the same place.`);
    if (o.picture) out.push(pictureLine(o.picture, f.name, 'object'));
  }
  return out;
}
/** The cast block of a prompt: one paragraph per figure, people first. o.pictures = { name: tag }. '' for an empty cast. */
export function castBlock(cast, o = {}) {
  const all = normCast(cast).filter(isFigure), pics = o.pictures || {};
  return [...all.filter(isLiving), ...all.filter((c) => !isLiving(c))].map((f) => figureLines(f, { ref: o.ref, picture: pics[f.name] || '' }).join('\n')).filter(Boolean).join('\n\n');
}
/** the tags of a provider for the window's preview; `default` is the Seedance 2.5 spelling. A plugin adds its own
 * (ADR 0021, addCastTags); `first` is the number of the first figure picture, `max` how many go up. */
export const TAGS = {
  default: { label: 'Seedance 2.5', video: '@Video1', image: (n) => '@Image' + n, first: 1, max: 30 },
};
/** the tags as data, as a plugin registers them and the helper serves them to the Cast window (/api/cast-tags):
 * { label, video, image: '<Picture {n}>', first, max, hints? }; hints of a provider that takes one picture: { place, many, one } */
export const TAG_DATA = { default: { label: 'Seedance 2.5', video: '@Video1', image: '@Image{n}', first: 1, max: 30 } };
const tagOf = (d) => ({ ...d, image: (n) => String(d.image).split('{n}').join(String(n)) });
/** adds the tags of a plugin (data as above); the helper and the Cast window call it with the same data */
export function addTags(map) {
  for (const [id, d] of Object.entries(map || {})) { if (id === 'default' || !d || typeof d.image !== 'string' || typeof d.video !== 'string') continue; TAG_DATA[id] = d; TAGS[id] = tagOf(d); }
}
/** the providers of the preview: a plugin's own, else the Seedance 2.5 spelling */
export const previewIds = () => { const k = Object.keys(TAGS).filter((x) => x !== 'default'); return k.length ? k : ['default']; };
/** the provider that takes one figure picture per run (a local model), if a plugin has one */
export const onePictureId = () => previewIds().find((k) => TAGS[k].max === 1) || null;
/** which figures' pictures go up for a provider of TAGS, with their tags: the paid ones take all, H3 the first person's (else the first) */
export function previewPictures(cast, pid) {
  const T = TAGS[pid] || TAGS.default, all = normCast(cast).filter((c) => isFigure(c) && c.picture), order = [...all.filter(isLiving), ...all.filter((c) => !isLiving(c))];
  const take = T.max === 1 ? order.slice(0, 1) : order.slice(0, T.max), out = {}; take.forEach((c, i) => { out[c.name] = T.image(T.first + i); }); return out;
}
/** H3 takes one figure picture per run (graphics memory): of the figure pictures among `refs` (reference entries with role
 * character) the first person's, else the first. Returns the entry or null. */
export function h3Figure(refs) { const figs = (refs || []).filter(isFigureRef); return figs.find((r) => r.figure !== 'object') || figs[0] || null; }
export const isFigureRef = (r) => !!r && r.kind === 'image' && r.role === 'character' && !!r.character;
/** removes the picture lines of pictures that do not go up (tags as written in `prompt`, e.g. ['<Picture 3>']) */
export function dropPictureLines(prompt, tags) {
  let p = String(prompt || ''); for (const t of tags || []) p = p.replace(new RegExp('^[ \\t]*' + rx(t) + ' is the look of [^\\n]*\\n?', 'gim'), ''); return p;
}

// ---- no marking of the placeholder in a prompt (criterion 6b) -------------------------------------------------------------
const HOLDER = /\b(capsules?|pills?|stand-ins?|placeholders?|blobs?)\b/i, NEG = /\b(no|not|never|nor|neither|without)\b/i;
const MARK = /\bstrip(?:e|es|ed)\b|\b(?:white|face|round)\s+dots?\b|\bdots?\b[^.]{0,40}\beye height\b|\blabel colou?rs?\b/i;
const colourRx = (words) => (words && words.length ? new RegExp('(?<![\\w-])(?:' + words.map((w) => rx(w).replace(/ /g, '[\\s-]+')).join('|') + ')(?![\\w])', 'i') : null);
const sentences = (line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9@<"“【(\[])/);
/** what in `text` still describes a marking of a placeholder: sentences that name a stripe, a dot or a pill colour together with
 * the placeholder or a ban. Text the user typed about real things (a red barn, a side stripe on a van) is not one. */
export function markingsIn(text, words) {
  const cr = colourRx(words), out = [];
  for (const line of String(text || '').split('\n')) for (const s of sentences(line)) { const mark = MARK.test(s) || (cr && cr.test(s)); if (mark && (HOLDER.test(s) || (NEG.test(s) && /\bstrip(?:e|es|ed)\b|colou?rs?\b/i.test(s) && /\b(clothing|clothes|skin|surface|prop)\b/i.test(s)))) out.push(s.trim()); }
  return out;
}
/** A prompt written by a model, without any description of a placeholder's marking. Targeted: the stripes and the dot leave the
 * sentence that says what the capsule is; sentences that map a marked capsule or shape to a figure of `cast` go (the cast block says
 * who is who); sentences that are left with a marking and the placeholder (or a ban on its colours) go. */
export function scrubMarkings(text, cast) {
  const all = normCast(cast), words = pillWords(all), names = all.filter(isFigure).map((c) => rx(c.name)).filter(Boolean);
  const any = [...new Set([...words, ...Object.keys(PILLS), 'black', 'white', 'grey', 'gray'])].map((w) => rx(w).replace(/ /g, '[\\s-]+')).join('|');
  let t = String(text || '').replace(/\r\n?/g, '\n')
    .replace(/\s+with (?:loud |bold |bright )?(?:diagonal |coloured |colored )?stripes\b/gi, '')
    .replace(/,?\s+with a (?:round |small )?(?:white |face )?dot on the side [^,.\n]{1,60}?\b(?:faces?|looks?)(?:,\s*at eye height)?/gi, '')
    .replace(new RegExp('\\b(?:(?:' + any + ')(?:[\\s-]+and[\\s-]+(?:' + any + '))?[\\s-]+)?striped[\\s-]+(?=capsule|pill|stand-in|placeholder|blob)', 'gi'), '');
  const who = names.length ? new RegExp('^(?:The|A|An|Each|Every)\\b[^:\\n]{0,200}\\b(?:is|are|corresponds to|stands for|becomes)\\s+(?:the\\s+)?(?:' + names.join('|') + ')\\s*:', 'i') : null;
  const keep = (s) => !(who && who.test(s.trim()) && (HOLDER.test(s) || /\b(shape|box|block|disc|cylinder|sphere|cone)\b/i.test(s))) && !markingsIn(s, words).length;
  t = t.split('\n').map((line) => { const ss = sentences(line), kept = ss.filter(keep); return kept.length === ss.length ? line : kept.join(' '); }).join('\n');   // a line with nothing to drop stays byte for byte
  return t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** `text` with the cast block after its first paragraph (the lead line about the blockout); '' block: the text as it is */
export function withCastBlock(text, block) {
  const t = String(text || '').trim(); if (!block) return t; const i = t.indexOf('\n\n');
  return i < 0 ? t + '\n\n' + block : t.slice(0, i) + '\n\n' + block + '\n\n' + t.slice(i + 2);
}
