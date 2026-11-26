// Character library (fork file, D132, docs/specs/spec-character-library.md): a figure that is made once and brought into the cast of any
// scene. It lives outside projects/ and drafts/, in characters/<slug>/ (never in git, never in the Windows package):
//   character.json                  { v, slug, name, kind, look, clothing, note, main, media: [...], created, updated }
//   media/<name>-<8 hex>.<ext>      pictures (jpg, png, webp), sound (mp3, wav, m4a) and videos (mp4, mov)
// A scene never reads this folder when it sends: bringing a figure into a cast COPIES its files into the project (bridge.mjs,
// castFromLibrary), so a draft's manifest keeps pointing at files that do not change (ADR 0018).
// A video with sound whose role is "voicesheet" gets two files derived from it on this computer with ffmpeg: its sound as an MP3
// of at most 30 s (role voice) and one still (role face), unless the frame is black. So every provider can carry the figure's
// voice and face, also the ones that take no second video.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/, FILE = /^[a-z0-9][a-z0-9-]{0,80}\.(jpg|png|webp|mp3|wav|m4a|mp4|mov)$/;
export const LIM = { characters: 200, files: 60, imgBytes: 10e6, imgMin: 300, imgMax: 8192, aspMin: 0.4, aspMax: 2.5, audBytes: 15e6, audSecs: 30, vidBytes: 200e6, vidMin: 2, vidMax: 30, fpsMin: 23.9, fpsMax: 60.5, vidPxMin: 300, vidPxMax: 6000, extras: 8 };
export const ROLES = { image: ['sheet', 'face', 'outfit', 'extra'], audio: ['voice'], video: ['voicesheet', 'motion'] };
// fork (D137, docs/specs/spec-assets.md): three sorts of assets in one library. kind person or animal = a character, place = a location, object = a prop.
// A location and a prop hold pictures only (a sheet and more); voice and videos belong to a character.
export const KINDS = ['person', 'animal', 'object', 'place'], sortOf = (kind) => (kind === 'place' ? 'location' : kind === 'object' ? 'prop' : 'character'), isThing = (kind) => kind === 'place' || kind === 'object', THING_ROLES = ['sheet', 'extra'];
const TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', mov: 'video/quicktime' };
const one = (s, cap) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, cap);
const slugOf = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const sha256File = (f) => new Promise((ok, bad) => { const h = crypto.createHash('sha256'), s = fs.createReadStream(f); s.on('data', (d) => h.update(d)); s.on('error', bad); s.on('end', () => ok(h.digest('hex'))); });
const err = (msg, code = 400) => Object.assign(new Error(msg), { status: code });

/** The library over one folder. deps: run(cmd, args) -> { code, out, err }, imgSize(buf), imgKind(buf) (the helper's own). */
export function library({ root, run, imgSize, imgKind }) {
  const dirOf = (slug) => path.join(root, slug), jsonOf = (slug) => path.join(dirOf(slug), 'character.json'), mediaOf = (slug) => path.join(dirOf(slug), 'media');
  // only a real folder of the library: no link or junction on the library, on the character or on its media folder
  const real = (p) => fs.realpathSync.native(p);
  function safe(slug) { if (!SLUG.test(String(slug || '')) || slug === '_trash') throw err('No such character.', 404); const d = dirOf(slug); let st; try { st = fs.lstatSync(d); } catch (e) { throw err('No such character.', 404); }
    if (st.isSymbolicLink() || !st.isDirectory() || real(d).toLowerCase() !== path.join(real(root), slug).toLowerCase()) throw err('This character folder is a link to another place. The library only uses real folders.');
    const m = mediaOf(slug); if (fs.existsSync(m)) { const ms = fs.lstatSync(m); if (ms.isSymbolicLink() || !ms.isDirectory() || real(m).toLowerCase() !== path.join(real(d), 'media').toLowerCase()) throw err('The media folder of this character is a link to another place.'); } return d; }
  function fileOf(slug, file) { safe(slug); if (!FILE.test(String(file || ''))) throw err('No such file.', 404); const f = path.join(mediaOf(slug), file); let st; try { st = fs.lstatSync(f); } catch (e) { throw err('No such file.', 404); } if (st.isSymbolicLink() || !st.isFile()) throw err('This file is a link. The library only uses real files.'); return f; }
  const revOf = (c) => crypto.createHash('sha256').update(JSON.stringify([c.name, c.kind, c.look, c.clothing, c.main, (c.media || []).map((m) => [m.file, m.role, m.sha256])])).digest('hex').slice(0, 16);
  const norm = (j, slug) => { const o = j && typeof j === 'object' ? j : {}, media = (Array.isArray(o.media) ? o.media : []).filter((m) => m && FILE.test(String(m.file || '')) && ROLES[m.kind]).map((m) => ({ ...m, role: ROLES[m.kind].includes(m.role) ? m.role : ROLES[m.kind][ROLES[m.kind].length - 1] }));
    const c = { v: 1, slug, name: one(o.name, 60) || slug, kind: KINDS.includes(o.kind) ? o.kind : 'person', look: one(o.look, 300), clothing: one(o.clothing, 300), note: one(o.note, 400), main: media.some((m) => m.kind === 'image' && m.file === o.main) ? o.main : (media.find((m) => m.kind === 'image') || {}).file || '', media, created: o.created || new Date().toISOString(), updated: o.updated || o.created || new Date().toISOString() };
    return c; };
  const read = (slug) => { safe(slug); let j = null; try { j = JSON.parse(fs.readFileSync(jsonOf(slug), 'utf8')); } catch (e) { throw err('The character file of "' + slug + '" could not be read.'); } return norm(j, slug); };
  const write = (c) => { c.updated = new Date().toISOString(); const f = jsonOf(c.slug), t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(c, null, 1)); fs.renameSync(t, f); return view(c); };
  const view = (c) => ({ ...c, sort: sortOf(c.kind), rev: revOf(c), counts: { images: c.media.filter((m) => m.kind === 'image').length, audio: c.media.filter((m) => m.kind === 'audio').length, videos: c.media.filter((m) => m.kind === 'video').length } });

  function list() { if (!fs.existsSync(root)) return []; const out = [];
    for (const e of fs.readdirSync(root, { withFileTypes: true })) { if (!e.isDirectory() || !SLUG.test(e.name) || e.name === '_trash') continue; try { const c = view(read(e.name)); out.push({ slug: c.slug, name: c.name, kind: c.kind, sort: sortOf(c.kind), look: c.look, clothing: c.clothing, main: c.main, rev: c.rev, counts: c.counts, updated: c.updated }); } catch (x) {} }
    return out.sort((a, b) => a.name.localeCompare(b.name)); }
  const get = (slug) => view(read(slug));
  function create(b) { const name = one(b && b.name, 60); if (!name) throw err('A character needs a name.'); fs.mkdirSync(root, { recursive: true }); if (fs.lstatSync(root).isSymbolicLink()) throw err('The characters folder is a link to another place.');
    if (list().length >= LIM.characters) throw err('The library holds up to ' + LIM.characters + ' characters.'); { const dup = list().find((c) => c.name.toLowerCase() === name.toLowerCase()); if (dup) throw err('A ' + sortOf(dup.kind) + ' called "' + name + '" is in the library already.'); }
    const base = slugOf(name) || 'character'; let slug = base, n = 2; while (fs.existsSync(dirOf(slug)) || slug === '_trash') slug = (base.slice(0, 36) + '-' + n++);
    fs.mkdirSync(mediaOf(slug), { recursive: true }); return write(norm({ name, kind: b.kind, look: b.look, clothing: isThing(b.kind) ? '' : b.clothing, note: b.note }, slug)); }
  function patch(slug, b) { const c = read(slug), o = b && typeof b === 'object' ? b : {};
    if ('name' in o) { const name = one(o.name, 60); if (!name) throw err('A character needs a name.'); const dup = list().find((x) => x.slug !== slug && x.name.toLowerCase() === name.toLowerCase()); if (dup) throw err('A ' + sortOf(dup.kind) + ' called "' + name + '" is in the library already.'); c.name = name; }
    if ('kind' in o && KINDS.includes(o.kind) && o.kind !== c.kind) { if (isThing(o.kind) && c.media.some((m) => m.kind !== 'image')) throw err('A ' + sortOf(o.kind) + ' holds pictures only. Remove the voice and the videos first.'); c.kind = o.kind; if (isThing(c.kind)) { c.clothing = ''; for (const m of c.media) if (!THING_ROLES.includes(m.role)) m.role = 'extra'; } } for (const k of ['look', 'clothing']) if (k in o) c[k] = one(o[k], 300); if ('note' in o) c.note = one(o.note, 400);
    if ('main' in o) { if (!c.media.some((m) => m.kind === 'image' && m.file === o.main)) throw err('The main picture has to be one of this character\'s pictures.'); c.main = o.main; }
    return write(c); }

  // ---- files ---------------------------------------------------------------------------------------------------------------
  async function probe(f) { const r = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=format_name,duration:stream=codec_type,codec_name,width,height,avg_frame_rate:stream_disposition=attached_pic', '-of', 'json', f]); let j = null; try { j = JSON.parse(r.out); } catch (e) {} if (r.code !== 0 || !j || !j.format) return null;
    const st = j.streams || [], v = st.find((s) => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic)), a = st.find((s) => s.codec_type === 'audio'), fr = v ? String(v.avg_frame_rate || '').split('/') : [], fps = fr.length === 2 && +fr[1] ? +fr[0] / +fr[1] : +fr[0] || 0;
    return { format: String(j.format.format_name || ''), seconds: parseFloat(j.format.duration), video: v ? { codec: v.codec_name, w: +v.width, h: +v.height, fps } : null, audio: a ? { codec: a.codec_name } : null }; }
  /** what a file is and whether the library takes it: { kind, ext, type, w, h, seconds, fps, codec, audio } or throws with the measure and the limit */
  async function inspect(f, origName) { const st = fs.statSync(f); if (!st.size) throw err('The file is empty.');
    const head = Buffer.alloc(Math.min(st.size, 32)); { const fd = fs.openSync(f, 'r'); fs.readSync(fd, head, 0, head.length, 0); fs.closeSync(fd); }
    const ik = imgKind(head);
    if (ik) { if (st.size > LIM.imgBytes) throw err('A picture can be up to 10 MB; this one is ' + (st.size / 1e6).toFixed(1) + ' MB.'); const buf = fs.readFileSync(f), sz = imgSize(buf); if (!sz || !sz.w || !sz.h) throw err('This picture could not be read.');
      if (Math.min(sz.w, sz.h) < LIM.imgMin) throw err(`The picture is ${sz.w}x${sz.h}; it needs at least ${LIM.imgMin} px on each side.`); if (Math.max(sz.w, sz.h) > LIM.imgMax) throw err(`The picture is ${sz.w}x${sz.h}; it can be at most ${LIM.imgMax} px on each side.`);
      const ext = ik === 'jpeg' ? 'jpg' : ik, asp = sz.w / sz.h; return { kind: 'image', ext, type: TYPE[ext], w: sz.w, h: sz.h, fit: asp < LIM.aspMin || asp > LIM.aspMax }; }
    const p = await probe(f); if (!p || !isFinite(p.seconds)) throw err('This file is not a picture (JPG, PNG, WebP), a sound (MP3, WAV, M4A) or a video (MP4, MOV) that could be read.');
    const iso = /mp4|mov|m4a/.test(p.format);
    if (p.video) { if (!iso) throw err('A video can be MP4 or MOV; this one is ' + p.format.split(',')[0] + '.'); if (!['h264', 'hevc'].includes(p.video.codec)) throw err('A video has to be H.264 or HEVC; this one is ' + p.video.codec + '.');
      if (st.size > LIM.vidBytes) throw err('A video can be up to 200 MB; this one is ' + (st.size / 1e6).toFixed(0) + ' MB.'); if (p.seconds < LIM.vidMin || p.seconds > LIM.vidMax + 0.05) throw err(`A video can be ${LIM.vidMin} to ${LIM.vidMax} s long; this one is ${p.seconds.toFixed(1)} s.`);
      if (p.video.fps < LIM.fpsMin || p.video.fps > LIM.fpsMax) throw err(`A video needs 24 to 60 frames per second; this one has ${p.video.fps.toFixed(1)}.`);
      if (Math.min(p.video.w, p.video.h) < LIM.vidPxMin || Math.max(p.video.w, p.video.h) > LIM.vidPxMax) throw err(`The video is ${p.video.w}x${p.video.h}; each side has to be ${LIM.vidPxMin} to ${LIM.vidPxMax} px.`);
      const ext = /\.mov$/i.test(String(origName || '')) ? 'mov' : 'mp4'; return { kind: 'video', ext, type: TYPE[ext], w: p.video.w, h: p.video.h, seconds: +p.seconds.toFixed(2), fps: +p.video.fps.toFixed(2), codec: p.video.codec, audio: !!p.audio }; }
    if (p.audio) { const ext = /mp3/.test(p.format) ? 'mp3' : /wav/.test(p.format) ? 'wav' : iso ? 'm4a' : ''; if (!ext) throw err('Sound can be MP3, WAV or M4A; this one is ' + p.format.split(',')[0] + '.');
      if (st.size > LIM.audBytes) throw err('A sound clip can be up to 15 MB; this one is ' + (st.size / 1e6).toFixed(1) + ' MB.'); if (p.seconds > LIM.audSecs + 0.05) throw err(`A voice clip can be up to ${LIM.audSecs} s; this one is ${p.seconds.toFixed(1)} s.`);
      return { kind: 'audio', ext, type: TYPE[ext], seconds: +p.seconds.toFixed(2) }; }
    throw err('This file holds no picture, sound or video.'); }
  /** moves a checked temporary file of the media folder to its name and returns its entry (or the entry that has the same content) */
  async function place(c, tmp, info, origName, more = {}) { const sha = await sha256File(tmp), same = c.media.find((m) => m.sha256 === sha && m.kind === info.kind); if (same) { fs.rmSync(tmp, { force: true }); return { entry: same, fresh: false }; }
    const base = slugOf(String(origName || '').replace(/\.[^.]+$/, '')) || info.kind, file = base + '-' + sha.slice(0, 8) + '.' + info.ext; fs.renameSync(tmp, path.join(mediaOf(c.slug), file));
    const { ext, ...rest } = info, entry = { file, ...rest, role: ROLES[info.kind][ROLES[info.kind].length - 1], bytes: fs.statSync(path.join(mediaOf(c.slug), file)).size, sha256: sha, name: one(origName, 120), added: new Date().toISOString(), ...more }; c.media.push(entry); return { entry, fresh: true }; }
  const tmpIn = (slug, ext = 'part') => { fs.mkdirSync(mediaOf(slug), { recursive: true }); return path.join(mediaOf(slug), '.up-' + crypto.randomBytes(6).toString('hex') + '.' + ext); };
  const dropDerived = (c, src) => { for (const m of c.media.filter((x) => x.derived === src)) { try { fs.rmSync(path.join(mediaOf(c.slug), m.file), { force: true }); } catch (e) {} } c.media = c.media.filter((x) => x.derived !== src); if (c.main && !c.media.some((m) => m.file === c.main)) c.main = (c.media.find((m) => m.kind === 'image') || {}).file || ''; };
  /** the sound and one still of a voicesheet video, made here with ffmpeg; what did not work is said on the video's entry */
  async function derive(c, v) { dropDerived(c, v.file); const src = path.join(mediaOf(c.slug), v.file), notes = [], stem = v.file.replace(/-[0-9a-f]{8}\.[a-z0-9]+$/, '').slice(0, 32);   // room for "-voice" and "-still" in the 40 characters of a name
    if (v.audio) { let t = tmpIn(c.slug, 'mp3'), r = await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vn', '-t', String(LIM.audSecs), '-c:a', 'libmp3lame', '-b:a', '192k', t]);
      if (r.code !== 0 || !fs.existsSync(t)) { fs.rmSync(t, { force: true }); t = tmpIn(c.slug, 'm4a'); r = await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vn', '-t', String(LIM.audSecs), '-c:a', 'aac', '-b:a', '192k', t]); }
      if (r.code === 0 && fs.existsSync(t)) { try { const info = await inspect(t, 'voice'); await place(c, t, info, stem + '-voice', { role: 'voice', derived: v.file }); } catch (e) { fs.rmSync(t, { force: true }); notes.push('The voice could not be taken from the video: ' + e.message); } }
      else { fs.rmSync(t, { force: true }); notes.push('The voice could not be taken from the video (ffmpeg).'); } }
    else notes.push('The video has no sound, so there is no voice to take.');
    { const t = tmpIn(c.slug, 'jpg'), at = Math.min(1, (v.seconds || 2) / 2).toFixed(2), r = await run('ffmpeg', ['-v', 'error', '-y', '-ss', at, '-i', src, '-frames:v', '1', '-vf', "scale='min(1920,iw)':-2", '-q:v', '2', t]);
      if (r.code === 0 && fs.existsSync(t)) { const y = await run('ffmpeg', ['-v', 'error', '-i', t, '-vf', 'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-']), m = /YAVG=([\d.]+)/.exec(y.out || ''), avg = m ? +m[1] : 255;
        if (avg < 16) { fs.rmSync(t, { force: true }); notes.push('The video shows a black frame, so no still was taken.'); }
        else { try { const info = await inspect(t, 'still'); await place(c, t, info, stem + '-still', { role: 'face', derived: v.file }); } catch (e) { fs.rmSync(t, { force: true }); notes.push('No still was taken from the video: ' + e.message); } } }
      else { fs.rmSync(t, { force: true }); notes.push('No still could be taken from the video (ffmpeg).'); } }
    if (notes.length) v.deriveNote = notes.join(' '); else delete v.deriveNote; if (!c.main) c.main = (c.media.find((m) => m.kind === 'image') || {}).file || ''; }
  /** a file that was streamed into the media folder (tmp) becomes a file of the character */
  async function add(slug, tmp, origName) { let c; try { c = read(slug); if (c.media.length >= LIM.files) throw err('A character holds up to ' + LIM.files + ' files.'); const info = await inspect(tmp, origName); if (isThing(c.kind) && info.kind !== 'image') throw err('A ' + sortOf(c.kind) + ' takes pictures only (JPG, PNG, WebP). Voices and videos belong to a character.'); /* fork (D137) */ const { entry, fresh } = await place(c, tmp, info, origName);
      if (fresh) { if (info.kind === 'image') { if (!c.media.some((m) => m.kind === 'image' && m !== entry && !m.derived)) entry.role = 'sheet'; if (!c.main || (c.media.find((m) => m.file === c.main) || {}).derived) c.main = entry.file; }
        if (info.kind === 'video' && info.audio && !c.media.some((m) => m.role === 'voicesheet')) { entry.role = 'voicesheet'; await derive(c, entry); } }
      return { character: write(c), file: entry.file, added: fresh }; }
    catch (e) { fs.rmSync(tmp, { force: true }); throw e; } }
  async function meta(slug, file, b) { fileOf(slug, file); const c = read(slug), m = c.media.find((x) => x.file === file); if (!m) throw err('No such file.', 404); const o = b && typeof b === 'object' ? b : {};
    if ('note' in o) m.note = one(o.note, 200); if ('role' in o && o.role !== m.role) { if (m.derived) throw err('This file was taken from a video. Change the video\'s role instead.'); if (isThing(c.kind) && !THING_ROLES.includes(o.role)) throw err('A picture of a ' + sortOf(c.kind) + ' can be: sheet, extra.'); if (!ROLES[m.kind].includes(o.role)) throw err('A ' + (m.kind === 'image' ? 'picture' : m.kind === 'audio' ? 'sound' : 'video') + ' can be: ' + ROLES[m.kind].join(', ') + '.');
      m.role = o.role; if (m.kind === 'video') { if (m.role === 'voicesheet') await derive(c, m); else { dropDerived(c, m.file); delete m.deriveNote; } } }
    return write(c); }
  function remove(slug, file) { const f = fileOf(slug, file), c = read(slug), m = c.media.find((x) => x.file === file); if (!m) throw err('No such file.', 404); dropDerived(c, file); fs.rmSync(f, { force: true }); c.media = c.media.filter((x) => x.file !== file); if (c.main === file) c.main = (c.media.find((x) => x.kind === 'image') || {}).file || ''; return write(c); }
  function trash(slug) { const d = safe(slug), t = path.join(root, '_trash'); fs.mkdirSync(t, { recursive: true }); const name = slug + '-' + new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14); fs.renameSync(d, path.join(t, name)); return { ok: true, trash: name }; }
  function restore(name) { if (!/^[a-z0-9][a-z0-9-]{0,40}-\d{14}$/.test(String(name || ''))) throw err('No such deleted character.', 404); const src = path.join(root, '_trash', name), slug = name.replace(/-\d{14}$/, ''); let st; try { st = fs.lstatSync(src); } catch (e) { throw err('No such deleted character.', 404); } if (st.isSymbolicLink() || !st.isDirectory()) throw err('No such deleted character.', 404);
    if (fs.existsSync(dirOf(slug))) throw err('A character with this folder name exists again. Rename it first.'); fs.renameSync(src, dirOf(slug)); return get(slug); }

  /** What a scene takes when it brings this character into its cast: the main picture, more pictures and one voice, as files of the library. */
  function pick(slug) { const c = get(slug), f = (m) => ({ ...m, path: fileOf(slug, m.file) }), img = c.media.filter((m) => m.kind === 'image'), order = ['sheet', 'face', 'outfit', 'extra'];
    const main = img.find((m) => m.file === c.main) || null, extras = img.filter((m) => m !== main).sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).slice(0, LIM.extras), au = c.media.filter((m) => m.kind === 'audio' && m.role === 'voice'), voice = au.find((m) => !m.derived) || au[0] || null;
    return { character: c, main: main ? f(main) : null, extras: extras.map(f), voice: voice ? f(voice) : null, videos: c.media.filter((m) => m.kind === 'video' && ROLES.video.includes(m.role) && m.seconds > 0).slice(0, 9).map(f) /* fork (D136): the files, they are copied into the project too */ }; }

  // ---- routes: /api/characters ... (p = ['api', 'characters', ...]) -----------------------------------------------------------
  const upload = (req, slug, cap) => new Promise((ok, bad) => { if (typeof req.bodyText === 'string') return bad(err('The upload could not be read.')); const t = tmpIn(slug), w = fs.createWriteStream(t); let n = 0, over = false;
    req.on('data', (d) => { n += d.length; if (n > cap && !over) { over = true; req.unpipe(w); w.destroy(); fs.rmSync(t, { force: true }); req.resume(); bad(err('A file can be up to 200 MB.', 413)); } }); req.pipe(w);
    w.on('finish', () => { if (!over) ok(t); }); w.on('error', (e) => { if (!over) { fs.rmSync(t, { force: true }); bad(e); } }); req.on('error', (e) => { fs.rmSync(t, { force: true }); bad(e); }); });
  async function route(req, res, p, { needPage, send, body, serveFile, u }) {
    const json = async () => { let b; try { b = JSON.parse((await body(req)) || '{}'); } catch (e) { throw err('The request could not be read.'); } return b; };
    try {
      if (p.length === 2) { if (req.method === 'GET') return send(res, 200, { characters: list(), limits: { files: LIM.files, videoSeconds: [LIM.vidMin, LIM.vidMax], voiceSeconds: LIM.audSecs } }); if (req.method === 'POST') { if (needPage()) return; return send(res, 200, create(await json())); } }
      if (p.length === 3 && p[2] === 'restore' && req.method === 'POST') { if (needPage()) return; return send(res, 200, restore((await json()).trash)); }
      const slug = p[2] || '';
      if (p.length === 3) { if (req.method === 'GET') return send(res, 200, get(slug)); if (req.method === 'POST') { if (needPage()) return; return send(res, 200, patch(slug, await json())); } }
      if (p.length === 4 && p[3] === 'trash' && req.method === 'POST') { if (needPage()) return; await body(req).catch(() => ''); return send(res, 200, trash(slug)); }
      if (p[3] === 'media') {
        if (p.length === 4 && req.method === 'POST') { if (needPage()) return; safe(slug); const t = await upload(req, slug, LIM.vidBytes); return send(res, 200, await add(slug, t, u.searchParams.get('name') || '')); }
        const file = p[4] || '';
        if (p.length === 5 && req.method === 'GET') return serveFile(req, res, fileOf(slug, file), TYPE[file.split('.').pop()] || 'application/octet-stream');
        if (p.length === 5 && req.method === 'DELETE') { if (needPage()) return; return send(res, 200, remove(slug, file)); }
        if (p.length === 6 && p[5] === 'meta' && req.method === 'POST') { if (needPage()) return; return send(res, 200, await meta(slug, file, await json())); }
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) { req.resume(); return send(res, e.status || 500, { error: String(e.message || e) }); }
  }
  return { root, list, get, create, patch, add, meta, remove, trash, restore, pick, route, tmpIn, safe };
}
