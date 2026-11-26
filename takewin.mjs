// Take window (fork file, D116, ADR 0016, spec docs/specs/spec-take-window.md): one stretch of the take, start and length on the
// 24 fps frame grid, is what goes out. Everything that names seconds is moved onto it, counting from 0 at the window's start:
// the prompt (beats, spoken lines, notes, the take length), the reference pictures' moments, the price, the fingerprint.
// Pure functions only (no files, no network); bridge.mjs and the tests use them.
export const FPS = 24;
const r3 = (v) => Math.round(v * 1000) / 1000;
/** The legacy run lengths of D114 (the local run's "Length"): an approval with local.sec on this list means a window from 0 s. */
export const LEGACY_LENGTHS = [5, 8, 10, 12, 15];
/** The length presets of the draft page. */
export const PRESETS = [5, 8, 10, 12, 15];

/** { start, len } in seconds on the frame grid, or null for the whole take. Throws with a sentence for a window that cannot be. */
export function normWindow(w, take, strict = false) {
  if (w == null || w === false) return null;
  const N = Math.round(+take * FPS); if (!(N > 0)) { if (strict) throw new Error('This draft has no take length, so it cannot have a window.'); return null; }   // round 2 B1
  // review F10: from a request (strict) only an object with two finite numbers, and nothing past the take's end
  if (strict && (typeof w !== 'object' || Array.isArray(w) || typeof w.start !== 'number' || typeof w.len !== 'number')) throw new Error('The window is { "start": seconds, "len": seconds } with two numbers.');
  const start = +w.start, len = +w.len; if (!isFinite(start) || !isFinite(len) || start < 0 || len <= 0) throw new Error('The window needs a start of 0 s or more and a length above 0 s.');
  const a = Math.round(start * FPS); if (a >= N) throw new Error(`The window starts at ${r3(start)} s, after the end of the ${r3(N / FPS)}-s take.`);
  if (strict && Math.round(len * FPS) > N - a) throw new Error(`The window ends at ${r3(start + len)} s, after the end of the ${r3(N / FPS)}-s take.`);
  const n = Math.min(Math.round(len * FPS), N - a); if (n < FPS) throw new Error('The window must be at least 1 s long.');
  if (a === 0 && n >= N) return null;
  return { start: r3(a / FPS), len: r3(n / FPS) };
}
/** frames of a window: first frame index and number of frames */
export const framesOf = (w) => ({ a: Math.round(w.start * FPS), n: Math.round(w.len * FPS) });
/** The window of a request (request.json), null when none or when it does not fit the take. */
export function winOfRequest(req) { try { return normWindow(req && req.window, req && req.take && req.take.seconds); } catch (e) { return null; } }
/** The window of an approval. An approval without the field is older than D116: a local Length (local.sec, D114) becomes a window from 0 s (A11). */
export function winOfApproval(ap, req) {
  const take = (ap && ap.take) || (req && req.take && req.take.seconds);
  if (ap && Object.prototype.hasOwnProperty.call(ap, 'window')) { try { return normWindow(ap.window, take); } catch (e) { return null; } }
  const sec = ap && ap.local && ap.local.sec; if (LEGACY_LENGTHS.includes(sec)) { try { return normWindow({ start: 0, len: Math.min(sec, +take) }, take); } catch (e) { return null; } }
  return null;
}
/** ffmpeg filter that keeps exactly the window's frames of a 24 fps clip (half a frame of slack on each side, so a rounded
 * decimal never drops the first frame), starting at 0 again. `frames` overrides the number of frames (the local model's grid). */
export function trimFilter(w, frames) { const { a, n } = framesOf(w), k = frames || n; return `fps=${FPS},trim=start=${Math.max(0, (a - 0.5) / FPS).toFixed(6)}:end=${((a + k - 0.5) / FPS).toFixed(6)},setpts=PTS-STARTPTS`; }   // round 2 B4: the cadence is forced before the cut
/** round 2 B5: the frame count out of an ffprobe run ({ code, out, err }); a missing ffprobe or a failed probe is said as such, never read as a short clip */
export function parseFrameCount(r) { if (!r || r.code === -1) throw new Error('ffprobe was not found, so the cut could not be measured. Install ffmpeg (it brings ffprobe), then try again. Nothing was sent.');
  const t = String(r.out || '').trim().replace(/,+$/, ''); if (r.code !== 0 || !/^\d+$/.test(t)) throw new Error('The cut could not be measured (ffprobe: ' + (String(r.err || '').trim().split('\n').pop() || (r.code !== 0 ? 'exit ' + r.code : 'no frame count')).slice(0, 160) + '). Nothing was sent.'); return +t; }
/** a reference's moment in the window: at - start (seconds), or null when it has none */
export const atIn = (r, w) => (r && r.at != null && r.at !== '' && isFinite(+r.at) ? r3(+r.at - (w ? w.start : 0)) : null);
/** the look still rule (D94) on the window: a scene picture for the window's first half second */
export const isLookStill = (r, w) => { const t = atIn(r, w); return !!(r && r.kind === 'image' && r.role === 'scene' && t != null && t >= -1 / FPS && t <= 0.5); };

// ---- the prompt for the window ------------------------------------------------------------------------------------------
const NUM = '(\\d+(?:\\.\\d+)?)', UNIT = '(?:seconds?|secs?|sek(?:unden?)?|s)(?![\\w-])';
// a range: "0 to 3 s", "4.0–8.0 s", "0-3s", "0 s to 3 s", "from 2 to 5 seconds", "between 2 and 5 s"
const RANGE = new RegExp(`(?<![\\w.])(between\\s+|from\\s+)?${NUM}(\\s*${UNIT})?(\\s*(?:–|—|-|to|bis|and)\\s*)${NUM}(\\s*${UNIT})`, 'gi');
// a single number of seconds: "3 s", "2.5 seconds", "5s", "30-second"
const ONE = new RegExp(`(?<![\\w.])${NUM}(\\s?)(-second|${UNIT})`, 'gi');
const POINT_CUE = /\b(at|@)\s*(about\s+|around\s+)?$/i;
// D120 (round 3 B3): words that make the number after them a time of the take. Checked before the decade exception and for clock times.
const TIME_CUE = /(?:\b(?:at|by|from|until|till|to|after|before|past|second|sec|sek(?:unde)?)|@)\s*(?:about\s+|around\s+)?$/i;
// review F7: "the last 5 seconds", "the first 3 s" name a stretch of the take, not a length: a problem, never kept as written
const RELATIVE_CUE = /\b(first|last|final|opening|closing|remaining|next|previous|past|initial)\s+$/i;
const DURATION_CUE = /\b(for|over|lasting|lasts|of|a|an|within|in|takes?|holds?|another|about|around|some|roughly|nearly|almost|whole|every|each|per)\s+$/i;
// review F7: a clock time "0:12" (up to the take's length) and "second 20" are moments 3DBE does not move: problems
// round 2 B3: a decimal comma ("7,5 s") is not read as a number: a problem; text in double quotes is literal (what a sign or a person says) and is not checked
const COMMA = new RegExp(`(?<![\\w.,])\\d+,\\d+\\s?(?:-second|${UNIT})`, 'gi'), QUOTED = /"[^"\n]*"|\u201c[^\u201d\n]*\u201d/g;
const CLOCK = /(?<![\d:.])(\d{1,2}):([0-5]\d)(?:\.\d+)?(?![\d:])/g, PREFIX = /\b(?:second|sec|sek(?:unde)?)\s+(\d+(?:\.\d+)?)\b/gi;
const MIN_KEEP = 0.25;
const dec = (s) => (String(s).split('.')[1] || '').length;
function fmt(v, d0) { const v2 = Math.round(v * 100) / 100, need = Number.isInteger(v2) ? 0 : Number.isInteger(v2 * 10) ? 1 : 2; return v2.toFixed(Math.max(d0, need)); }

/**
 * The take's prompt cut to the window. Returns { text, problems, kept, dropped }.
 * Rules (spec docs/specs/spec-take-window.md): lines and list items that start with a time ("0 to 3 s:", "4.0–8.0 s:", "at 3.5 s Rider: …")
 * are beats: kept when they overlap the window by at least 0.25 s (clipped), dropped otherwise, and counted from 0 again.
 * "30-second" or "30 seconds" for the take's own length become the window's length. "at N s" inside a kept part is moved, or
 * is a problem when it lies outside. Any other number of seconds that could be a moment of the take ("by 12 s", "12 s") is a
 * problem too: the send is refused rather than sent with a wrong time. ctx.shots = [{ a, b }] (shot sheet) corrects
 * "cut into N shots".
 */
export function rebasePrompt(text, w, take, ctx = {}) {
  const src = String(text == null ? '' : text); if (!w) return { text: src, problems: [], kept: 0, dropped: 0 };
  const s = w.start, e = w.start + w.len, T = +take, problems = [], strict = !!ctx.strict, tol = strict ? 0.005 : 0.5 / FPS, clamp = (v) => Math.min(w.len, Math.max(0, v)); let kept = 0, dropped = 0;   // review F7: strict = the final check
  const say = (m, ctxText) => problems.push(`"${m.trim()}"${ctxText ? ' in "' + ctxText.trim().slice(0, 70) + (ctxText.trim().length > 70 ? '…' : '') + '"' : ''}`);
  const tokens = (line) => { const out = [], used = [], quoted = [...line.matchAll(QUOTED)].map((m) => [m.index, m.index + m[0].length]), lit = (i, j) => quoted.some(([x, y]) => i >= x && j <= y), taken = (i, j) => used.some(([x, y]) => i < y && j > x);
    for (const m of line.matchAll(COMMA)) { const i = m.index, j = i + m[0].length; if (lit(i, j)) continue; out.push({ kind: 'bad', i, j, m }); used.push([i, j]); }
    for (const m of line.matchAll(RANGE)) { const A = +m[2], B = +m[5]; if (m[4].trim().toLowerCase() === 'and' && !m[1]) continue; if (!(B >= A)) continue; if (lit(m.index, m.index + m[0].length) || taken(m.index, m.index + m[0].length)) continue; /* a beat after the take's end lies outside every window: it goes like any other */ out.push({ kind: 'range', i: m.index, j: m.index + m[0].length, A, B, m }); used.push([m.index, m.index + m[0].length]); }
    for (const m of line.matchAll(ONE)) { const i = m.index, j = i + m[0].length; if (taken(i, j) || lit(i, j)) continue; const N = +m[1], tight = m[2] === '' && !/^-second$/i.test(m[3]) && /^s$/i.test(m[3]);
      if (tight && dec(m[1]) === 0 && (N > T + 0.05 || m[1].length > 2) && !TIME_CUE.test(line.slice(Math.max(0, i - 24), i))) continue;   // a decade ("1990s", "80s"): not a time, unless a timing cue stands before it ("at 35s", D120 round 3 B3). round 2 B3: any other number past the take stays a token and is a problem below
      out.push({ kind: 'one', i, j, N, m, before: line.slice(Math.max(0, i - 24), i) }); }
    // D120 (round 3 B3): a clock time after a timing cue ("at 0:35") and every "second N" are times of the take, also beyond its end; a clock time without a cue only up to the take's length ("the clock reads 11:59" is what a clock shows)
    for (const m of line.matchAll(CLOCK)) { const v = +m[1] * 60 + +m[2]; if ((v <= T + 0.05 || TIME_CUE.test(line.slice(Math.max(0, m.index - 24), m.index))) && !lit(m.index, m.index + m[0].length)) out.push({ kind: 'bad', i: m.index, j: m.index + m[0].length, m }); }
    for (const m of line.matchAll(PREFIX)) { if (!taken(m.index, m.index + m[0].length) && !lit(m.index, m.index + m[0].length)) out.push({ kind: 'bad', i: m.index, j: m.index + m[0].length, m }); }
    return out.sort((x, y) => x.i - y.i); };
  // an item starts at a beat ("0 to 3 s:") or at a spoken line's "at N s" right at the start, after ": " or after "; "
  const startOf = (t, line) => { if (t.kind === 'bad') return -1; if (t.kind === 'range') return /^\s*:/.test(line.slice(t.j)) ? t.i : -1;
    const m = /(^|[:;]\s*)((?:at|@)\s*(?:about\s+|around\s+)?)$/i.exec(line.slice(0, t.i)); if (!m) return -1; return t.i - m[2].length; };
  // a token outside an item's own time: its new spelling, or null after noting a problem
  const moved = (t, line) => {
    if (t.kind === 'bad') { say(t.m[0], line); return null; }
    if (t.kind === 'range') { const a = Math.max(t.A, s), b = Math.min(t.B, e); if (b - a <= 0 || (strict && (t.A < s - tol || t.B > e + tol))) { say(t.m[0], line); return null; } return respell(t, a - s, b - s); }
    const m = t.m, N = t.N, unit = m[3], isTake = Math.abs(N - T) < 0.005 || (Math.round(N) === N && Math.abs(N - Math.round(T)) < 0.05);   // round 2 B3: 5 ms, not 50
    if (RELATIVE_CUE.test(t.before)) { say(m[0], line); return null; }   // round 2 B3: also "the first 2-second pause"
    if (/^-second$/i.test(unit)) { if (isTake) return fmt(w.len, dec(m[1])) + unit; if (N > w.len + 0.005) { say(m[0], line); return null; } return m[0]; }
    if (POINT_CUE.test(t.before)) { if (N < s - tol || N > e + tol) { say(m[0], line); return null; } return fmt(clamp(N - s), dec(m[1])) + m[2] + unit; }
    if (RELATIVE_CUE.test(t.before)) { say(m[0], line); return null; }
    if (isTake) return fmt(w.len, dec(m[1])) + m[2] + unit;   // the take's own length
    if (DURATION_CUE.test(t.before)) { if (N > w.len + 0.005) { say(m[0], line); return null; } return m[0]; }
    say(m[0], line); return null; };
  const respell = (t, a, b) => { const m = t.m, d = Math.max(dec(m[2]), dec(m[5])); return (m[1] || '') + fmt(a, d) + (m[3] || '') + m[4] + fmt(b, d) + m[6]; };
  // part = line.slice(off, …); toks lie inside it
  const rewrite = (part, toks, off, line) => { let out = '', k = 0; for (const t of toks) { const r = moved(t, line); out += part.slice(k, t.i - off) + (r == null ? t.m[0] : r); k = t.j - off; } return out + part.slice(k); };
  const outLines = [];
  for (const line of src.split('\n')) {
    const toks = tokens(line); if (!toks.length) { outLines.push(line); continue; }
    const anchors = toks.map((t) => ({ t, si: startOf(t, line) })).filter((x) => x.si >= 0);
    if (!anchors.length) { outLines.push(rewrite(line, toks, 0, line)); continue; }
    const h = anchors[0].si, headOut = rewrite(line.slice(0, h), toks.filter((x) => x.j <= h), 0, line), keptItems = [];
    anchors.forEach(({ t, si }, k) => { const end = k < anchors.length - 1 ? anchors[k + 1].si : line.length; let a, b;
      if (strict && (t.kind === 'range' ? t.A < s - tol || t.B > e + tol : t.N < s - tol || t.N > e + tol)) { say(t.m[0], line); dropped++; return; }   // the final check moves nothing
      if (t.kind === 'range') { a = Math.max(t.A, s); b = Math.min(t.B, e); const ov = b - a; if (!(ov > 0 && (ov >= MIN_KEEP - 1e-9 || ov >= t.B - t.A - 1e-9))) { dropped++; return; } }
      else if (t.N < s - tol || t.N > e + tol) { dropped++; return; }
      kept++; const own = t.kind === 'range' ? respell(t, clamp(a - s), clamp(b - s)) : fmt(clamp(t.N - s), dec(t.m[1])) + t.m[2] + t.m[3];
      keptItems.push(line.slice(si, t.i) + own + rewrite(line.slice(t.j, end), toks.filter((x) => x.i >= t.j && x.j <= end), t.j, line)); });
    if (!keptItems.length) { if (/:\s*$/.test(headOut) || !headOut.trim()) continue; outLines.push(headOut.replace(/[\s;,]+$/, '').replace(/([^.!?"])$/, '$1.')); continue; }
    let body = keptItems.join('').replace(/\s+$/, ''); if (/[.!?]["']?\s*$/.test(line) && !/[.!?]["']?$/.test(body)) body = body.replace(/[;,]$/, '') + '.';
    outLines.push(headOut + body);
  }
  let out = outLines.join('\n').replace(/\n{3,}/g, '\n\n');
  if (Array.isArray(ctx.shots)) { const n = ctx.shots.filter((x) => Math.min(+x.b, e) - Math.max(+x.a, s) > MIN_KEEP).length;
    out = out.replace(/cut into (\d+) shots with hard cuts at the same moments as the blockout \(no dissolves, no extra cuts\)/, () => (n > 1 ? `cut into ${n} shots with hard cuts at the same moments as the blockout (no dissolves, no extra cuts)` : 'in one take, no cuts')); }
  return { text: out, problems, kept, dropped };
}
/** review F7: the final check of a prompt for a window of `len` seconds, with the same parser as the cut: every moment and beat in
 * 0 … len (5 ms for the rounding of the written numbers), no clock time, no "second N", no relative or unplaceable time. [] = fine. */
export function checkWindowText(text, len) { const r = rebasePrompt(text, { start: 0, len: +len }, +len, { strict: true }); return r.problems; }
/** every number of seconds the text still names as a moment (ranges and "at N s"), for the check that they lie in 0 … len */
export function momentsOf(text) { const out = []; for (const m of String(text || '').matchAll(RANGE)) { if (m[4].trim().toLowerCase() === 'and' && !m[1]) continue; out.push(+m[2], +m[5]); }
  for (const m of String(text || '').matchAll(new RegExp(`\\bat\\s+(?:about\\s+|around\\s+)?${NUM}\\s?${UNIT}`, 'gi'))) out.push(+m[1]); return out; }
/** words for a window: "7.0–17.0 s of the 30.0-s take" */
export const windowWords = (w, take) => (w ? `${w.start.toFixed(1)}–${(w.start + w.len).toFixed(1)} s of the ${(+take).toFixed(1)}-s take` : 'the whole take');
