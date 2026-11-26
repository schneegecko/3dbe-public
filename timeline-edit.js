// The timeline as an editing program (fork file, D117, spec docs/specs/spec-timeline-resolve.md). One clip behaviour for every
// block track (Speed, Camera pace, Tracking, the two note tracks), the cuts and the take window: click selects, the body
// moves, an edge trims, everything on the 24 fps grid, with snapping, a tooltip, Esc and exactly one undo step per gesture.
// Plus the keys (split, nudge, trim to the playhead, edit points, mark clip, zoom), the ruler in seconds:frames, the large
// time code in the tool row's readout, the take readout (label cell of Shots) and magnet and zoom slider (label cell of
// Time). editor.js loads it after the first frame (not in the start budget) and calls TLE.after() at the end of every
// timeline redraw, TLE.ruler() for the ruler and TLE.tm() for the time readout. The maths at the top is pure and tested
// without a browser (test/d117.test.mjs).
export const FPS = 24, MIN = 3 / FPS, SNAP_PX = 6;
const F = 1 / FPS, EPS = 1e-6, cl = (x, a, b) => Math.min(b, Math.max(a, x)), r3 = (v) => Math.round(v * 1000) / 1000;

/** The module's keys as rows of the help overlay, in the shape of shortcuts.js. They are not in shortcuts.js because that file
 * loads at the start (budget D27); mount() adds them to the overlay under "Timeline". A test compares them with KEY below. */
export const ROWS = [
  { group: 'Timeline', keys: ['Ctrl+B', 'Ctrl+\\'], codes: ['Ctrl+KeyB', 'Ctrl+Backslash'], what: 'Split the selected block at the playhead; nothing selected: add a cut' },
  { group: 'Timeline', keys: [',', '.'], codes: ['Comma', 'Period'], what: 'Nudge the selected block or cut one frame left or right' },
  { group: 'Timeline', keys: ['Shift+,', 'Shift+.'], codes: ['Shift+Comma', 'Shift+Period'], what: 'Nudge it five frames' },
  { group: 'Timeline', keys: ['Shift+[', 'Shift+]'], codes: ['Shift+BracketLeft', 'Shift+BracketRight'], what: 'Trim the start or the end of the selected block to the playhead' },
  { group: 'Timeline', keys: ['↑', '↓'], codes: ['ArrowUp', 'ArrowDown'], what: 'Previous or next edit point: cuts, take window, edges of the selected track' },
  { group: 'Timeline', keys: ['X'], codes: ['KeyX'], what: 'Take window = the shot under the playhead' },
  { group: 'Timeline', keys: ['Alt+X'], codes: ['Alt+KeyX'], what: 'Whole take again, no window' },
  { group: 'Timeline', keys: ['Shift+I', 'Shift+O'], codes: ['Shift+KeyI', 'Shift+KeyO'], what: 'Take window in or out at the playhead' },
  { group: 'Timeline', keys: ['Shift+Z'], codes: ['Shift+KeyZ'], what: 'Fit the whole take into the timeline; again: the zoom before' },
  { group: 'Timeline', keys: ['Ctrl+=', 'Ctrl+-'], codes: ['Ctrl+Equal', 'Ctrl+Minus'], what: 'Zoom the timeline in or out' },
];
/** every key the module reacts to */
export const KEYS = ROWS.flatMap((r) => r.codes);
/** the list of shortcuts.js with the module's rows where the overlay shows them: after the last Timeline row */
export const withRows = (list) => { const i = list.map((s) => s.group).lastIndexOf('Timeline'); return [...list.slice(0, i + 1), ...ROWS, ...list.slice(i + 1)]; };

/** the nearest whole frame */
export const fr = (t) => Math.round(t * FPS) / FPS;
/** seconds:frames, e.g. 12:08; `sign` for a difference (+1:03, -0:05, ±0:00) */
export function tc(t, sign) { const n = Math.round(Math.abs(t) * FPS), txt = Math.floor(n / FPS) + ':' + String(n % FPS).padStart(2, '0');
  return (sign ? (n === 0 ? '±' : t < 0 ? '-' : '+') : t < 0 && n ? '-' : '') + txt; }

/** the target to snap `t` to: the nearest inside `tol` seconds, a weak one (a whole second) only when no other is near */
export function snapTo(t, targets, tol) { let best = null;
  if (tol > 0) for (const g of targets || []) { const d = Math.abs(g.t - t); if (d > tol) continue;
    if (!best || (!!g.weak === !!best.g.weak ? d < best.d : !g.weak)) best = { g, d }; }
  return best ? { t: best.g.t, hit: best.g } : { t, hit: null }; }

const better = (x, y) => !y || (!!x.hit.weak === !!y.hit.weak ? x.d < y.d : !x.hit.weak);
/** move a block {a, b} by dt: the length stays, start and end may both snap (the nearer one wins), the result is on whole
 * frames and inside lo … hi. o: { lo, hi, targets, tol, snap } */
export function moveSpan(s, dt, o = {}) { const len = s.b - s.a, lo = o.lo ?? 0, hi = o.hi ?? Infinity; let a = s.a + dt, pick = null;
  if (o.snap !== false && o.tol > 0) { const l = snapTo(a, o.targets, o.tol), r = snapTo(a + len, o.targets, o.tol);
    for (const c of [l.hit && { hit: l.hit, d: Math.abs(l.t - a), a: l.t, edge: 'l' }, r.hit && { hit: r.hit, d: Math.abs(r.t - a - len), a: r.t - len, edge: 'r' }]) if (c && better(c, pick)) pick = c; }
  if (pick) a = pick.a; a = fr(a); const c = cl(a, lo, Math.max(lo, hi - len)); if (pick && Math.abs(c - a) > EPS) pick = null;
  return { a: r3(c), b: r3(c + len), hit: pick ? pick.hit : null, edge: pick ? pick.edge : '' }; }

/** trim one edge ('l' or 'r') of {a, b} to t. o: { lo, hi, min, targets, tol, snap } */
export function trimSpan(s, edge, t, o = {}) { const lo = o.lo ?? 0, hi = o.hi ?? Infinity, min = o.min ?? F, sn = o.snap !== false ? snapTo(t, o.targets, o.tol || 0) : { t, hit: null };
  const v = fr(sn.t), c = edge === 'l' ? cl(v, lo, s.b - min) : cl(v, s.a + min, hi), hit = Math.abs(c - v) > EPS ? null : sn.hit;
  return edge === 'l' ? { a: r3(c), b: s.b, hit } : { a: s.a, b: r3(c), hit }; }

/** a single point (a cut, an edge of the take window) between lo and hi. o: { lo, hi, targets, tol, snap } */
export function movePoint(t, o = {}) { const sn = o.snap !== false ? snapTo(t, o.targets, o.tol || 0) : { t, hit: null }, v = fr(sn.t), c = cl(v, o.lo ?? 0, o.hi ?? Infinity);
  return { t: r3(c), hit: Math.abs(c - v) > EPS ? null : sn.hit }; }

/** the two halves of {a, b} cut at the frame nearest to t, or null when a half would be shorter than `min` */
export function splitSpan(s, t, min = F) { const x = fr(t); if (x - s.a < min - EPS || s.b - x < min - EPS) return null; return [{ a: s.a, b: r3(x) }, { a: r3(x), b: s.b }]; }

/** {a, b} moved by whole frames, the length kept */
export function nudgeSpan(s, frames, o = {}) { const len = s.b - s.a, a = cl(fr(s.a + frames * F), o.lo ?? 0, Math.max(o.lo ?? 0, (o.hi ?? Infinity) - len)); return { a: r3(a), b: r3(a + len) }; }

/** the start ('l') or the end ('r') of {a, b} set to t; null when nothing would be left or nothing changes */
export function trimTo(s, edge, t, o = {}) { const x = cl(fr(t), o.lo ?? 0, o.hi ?? Infinity), min = o.min ?? F;
  if (edge === 'l') return x > s.b - min + EPS || Math.abs(x - s.a) < EPS ? null : { a: r3(x), b: s.b };
  return x < s.a + min - EPS || Math.abs(x - s.b) < EPS ? null : { a: s.a, b: r3(x) }; }

/** edit points: sorted, doubles (closer than a millisecond) dropped */
export function points(list) { const out = []; for (const t of list.slice().sort((x, y) => x - y)) if (!out.length || t - out[out.length - 1] > 1e-3) out.push(t); return out; }
/** the next (dir 1) or the previous (dir -1) edit point seen from t, or null */
export function nextPoint(pts, t, dir) { if (dir > 0) { for (const p of pts) if (p > t + 1e-3) return p; return null; } for (let i = pts.length - 1; i >= 0; i--) if (pts[i] < t - 1e-3) return pts[i]; return null; }

/** which shot of `edges` [0, cut, …, length] holds t */
export function shotAt(edges, t) { let i = 0; while (i < edges.length - 2 && t >= edges[i + 1] - EPS) i++; return i; }
export function winOfShot(edges, t) { const i = shotAt(edges, t); return { start: r3(edges[i]), len: r3(edges[i + 1] - edges[i]) }; }
/** the take window with its start ('l') or its end ('r') at t; an in behind the out (or an out before the in) starts a new
 * window to the end (from the start) of the take; at least `min` seconds */
export function winEdge(w, L, edge, t, min = 1) { const a0 = w ? w.start : 0, e0 = w ? w.start + w.len : L, x = cl(fr(t), 0, L);
  if (edge === 'l') { const e = x > e0 - min + EPS ? L : e0, a = Math.min(x, e - min); return { start: r3(a), len: r3(e - a) }; }
  const a = x < a0 + min - EPS ? 0 : a0, e = Math.max(x, a + min); return { start: r3(a), len: r3(e - a) }; }
export const takeText = (w, L) => 'Take ' + tc(w ? w.len : L) + ' of ' + tc(L);

/** label step and tick step of the ruler in frames for a zoom of `pps` pixels per second: labels at least 56 px apart */
export function rulerSteps(pps) { const S = [1, 2, 6, 12, 24, 48, 120, 240, 480, 720, 1440], px = (n) => n * F * pps, major = S.find((n) => px(n) >= 56) || S[S.length - 1];
  return { major, minor: S.find((n) => major % n === 0 && px(n) >= 5) || major }; }

/** zoom slider: 0 … 100 is 1x … 20x on a logarithmic scale */
export const v2z = (v) => Math.pow(20, cl(v, 0, 100) / 100), z2v = (z) => (Math.log(cl(z, 1, 20)) / Math.log(20)) * 100;

// ------------------------------------------------------------------------------------------------ the page
const SNAP_KEY = 's3dbe-tl-snap', CSS = 'timeline-edit.css?v=1', clone = (o) => JSON.parse(JSON.stringify(o));
const MAGNET = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2.5v5.5a5 5 0 0 0 10 0V2.5h-3V8a2 2 0 0 1-4 0V2.5z"/><path d="M3 5h3M10 5h3"/></svg>';

/** ED: window.ED. H: what editor.js hands over besides: { refreshTL, rebuildPath, fitShot, kPlay, insp, zoom, busy, ruler } */
export function mount(ED, H) {
  const { S, P, PJ } = ED, lu = ED.lu, SK = window.speedKeys, TK = window.trackKeys, NT = () => window.NT, TWIN = () => window.TWIN;
  const $ = (s) => document.querySelector(s), tracks = $('#tracks'), ruler = H.ruler || $('#ruler');
  const trk = { speed: $('#strk'), pace: $('#ptrk'), track: $('#ttrk'), ncam: $('#ntrk'), nprm: $('#qtrk'), cut: $('#ctrk'), ruler };   // the ruler too: the band of the take window on it (take-window.js, D116) is a clip like the others
  const LEN = () => lu.LEN(), LB = () => (S.clean ? 128 : 96), t2x = (t) => ED.t2x(t), pps = () => ruler.clientWidth / (LEN() || 1);
  const tOf = (e) => { const r = ruler.getBoundingClientRect(); return cl(((e.clientX - r.left) / (r.width || 1)) * LEN(), 0, LEN()); };
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  let snapOn = true; try { snapOn = localStorage.getItem(SNAP_KEY) !== '0'; } catch (e) {}
  let selNote = null, last = '', seen = {}, seenKey = null, G = null, zPrev = 0;

  // ---- undo for what the editor's snapshot does not hold (notes, the take window): one entry of its own, through the
  // group the editor already has for Lucia's answers (ADR 0013). Not while one of her answers is running.
  const extStep = (apply, pre, post) => { if (JSON.stringify(pre) === JSON.stringify(post) || H.busy()) return; lu.group({ apply: (at) => apply(clone(at === 'pre' ? pre : post)) }); lu.mark(); lu.group(null); };
  const setWin = (w) => { const T = TWIN(); if (T) T.set(w); };
  const winStep = (pre) => extStep(setWin, pre, TWIN() ? TWIN().get() : null);
  const patchNotes = (snap, ids) => { const N = NT(); N.setList(N.list().filter((n) => !ids.includes(n.id)).concat(snap.filter((n) => ids.includes(n.id)))); };
  const noteStep = (pre, ids) => { const post = clone(NT().list()); extStep((s) => patchNotes(s, ids), pre.filter((n) => ids.includes(n.id)), post.filter((n) => ids.includes(n.id))); };

  // ---- selection: one clip at a time
  const clearSel = () => { S.selBlock = -1; S.selPace = -1; S.selTrack = -1; S.selCut = -1; S.selJoin = null; selNote = null; };
  const redraw = () => { H.refreshTL(); H.insp(); };

  // ---- one adapter per kind of clip. Times are playback seconds; pace and tracking keep story seconds (P.playOf / P.storyOf).
  const story = (k, s, mode, st0) => { if (mode === 'l') k.a = Math.min(P.storyOf(s.a), k.b - 0.1); else if (mode === 'r') k.b = Math.max(P.storyOf(s.b), k.a + 0.1); else { k.a = P.storyOf(s.a); k.b = Math.min(P.STORY_END, k.a + (st0.b - st0.a)); } k.a = +k.a.toFixed(3); k.b = +k.b.toFixed(3); };
  const playSpan = (k) => ({ a: P.playOf(k.a), b: P.playOf(k.b) });
  const A = {
    speed: { name: 'speed', list: () => SK.get().blocks, get: (i) => A.speed.list()[i], span: (i) => { const b = A.speed.get(i); return { a: b.t, b: b.t + b.dur }; },
      sel: (i) => { clearSel(); S.selBlock = i; S.selKey = null; }, cur: () => S.selBlock,
      write: (i, s) => { const b = A.speed.get(i); b.t = r3(s.a); b.dur = r3(s.b - s.a); if (!b.prof) { b.in = cl(b.in || 0, 0, b.dur); b.out = cl(b.out || 0, 0, b.dur - b.in); } },
      live: () => lu.setSpeed(false), done: () => lu.setSpeed(true), snap: (i) => clone(A.speed.get(i)), back: (i, o) => { A.speed.list()[i] = o; },
      dup: (i) => A.speed.list().push({ ...clone(A.speed.get(i)), builtin: undefined }) - 1, drop: (i) => { A.speed.list().splice(i, 1); },
      split: (i, t) => { const b = A.speed.get(i); if (b.prof) return 'A speed ramp cannot be split, only slow-motion, fast and freeze blocks'; const p = splitSpan(A.speed.span(i), t, MIN); if (!p) return 0;
        const d1 = r3(p[0].b - p[0].a), d2 = r3(p[1].b - p[1].a); A.speed.list().splice(i, 1, { ...b, dur: d1, in: Math.min(b.in || 0, d1), out: 0, eo: 'snap' }, { ...b, t: p[1].a, dur: d2, in: 0, ei: 'snap', out: Math.min(b.out || 0, d2) }); S.selBlock = i + 1; return 1; } },
    pace: { name: 'pace', list: () => PJ.get().pace, get: (i) => A.pace.list()[i], span: (i) => playSpan(A.pace.get(i)), sel: (i) => { clearSel(); S.selPace = i; }, cur: () => S.selPace,
      // a camera pace block never reaches across a cut (fitShot) and keeps its eases and its pace while it moves, as upstream's drag did
      write: (i, s, mode, st0) => { const k = A.pace.get(i); story(k, s, mode, st0); if (!k.cs) { if (st0.in != null) k.in = st0.in; if (st0.out != null) k.out = st0.out; k.r = st0.r; } H.fitShot(k); },
      live: () => { PJ.touch(); H.rebuildPath(); H.refreshTL(); },
      done: (i) => { const k = A.pace.get(i); S.selPace = -1; PJ.load(PJ.get(), true); S.selPace = k ? A.pace.list().findIndex((x) => x.a === k.a && x.b === k.b) : -1; ED.setPace(true); },
      snap: (i) => clone(A.pace.get(i)), back: (i, o) => { A.pace.list()[i] = o; }, dup: (i) => A.pace.list().push(clone(A.pace.get(i))) - 1, drop: (i) => { A.pace.list().splice(i, 1); },
      split: () => 'A camera pace block cannot be split: each half would ease in and catch up on its own' },
    track: { name: 'track', list: () => TK.get(), get: (i) => TK.get()[i], span: (i) => playSpan(TK.get()[i]), sel: (i) => { clearSel(); S.selTrack = i; }, cur: () => S.selTrack,
      write: (i, s, mode, st0) => story(TK.get()[i], s, mode, st0), live: () => ED.setTracks(false), done: () => ED.setTracks(true),
      snap: (i) => clone(TK.get()[i]), back: (i, o) => { TK.get()[i] = o; }, dup: (i) => TK.get().push(clone(TK.get()[i])) - 1, drop: (i) => { TK.get().splice(i, 1); },
      // the two halves meet without a blend, so the camera aims as before the split
      split: (i, t) => { const k = TK.get()[i], p = splitSpan(playSpan(k), t, MIN); if (!p) return 0; const st = +P.storyOf(p[0].b).toFixed(3); if (st - k.a < 0.1 || k.b - st < 0.1) return 0;
        TK.get().splice(i, 1, { ...k, b: st, out: 0 }, { ...k, a: st, in: 0 }); S.selTrack = i + 1; return 1; } },
    note: { name: 'note', list: () => NT().list(), get: (id) => NT().list().find((n) => n.id === id), span: (id) => { const n = A.note.get(id); return { a: n.a, b: n.b }; },
      sel: (id) => { clearSel(); selNote = id; seenKey = S.selKey; }, cur: () => (selNote && A.note.get(selNote) ? selNote : -1),
      write: (id, s) => { const n = A.note.get(id); n.a = r3(s.a); n.b = r3(s.b); n.mod = Date.now(); }, live: () => NT().render(),
      pre: () => clone(NT().list()), done: (id, pre, ids) => { NT().setList(NT().list()); noteStep(pre, ids || [id]); },
      snap: (id) => clone(A.note.get(id)), back: (id, o) => { const L = NT().list(), i = L.findIndex((n) => n.id === id); if (i >= 0) L[i] = o; },
      newId: () => 'n' + Date.now().toString(36) + Math.floor(Math.random() * 36).toString(36),
      dup: (id) => { const n = { ...clone(A.note.get(id)), id: A.note.newId(), created: new Date().toISOString() }; delete n.done; NT().list().push(n); return n.id; },
      drop: (id) => { const L = NT().list(), i = L.findIndex((n) => n.id === id); if (i >= 0) L.splice(i, 1); },
      split: (id, t) => { const n = A.note.get(id), p = splitSpan({ a: n.a, b: n.b }, t, MIN); if (!p) return 0; const m = { ...clone(n), id: A.note.newId(), a: p[1].a, created: new Date().toISOString(), mod: Date.now() };
        n.b = p[0].b; n.mod = Date.now(); NT().list().push(m); selNote = m.id; return [id, m.id]; },
      click: (id) => { const n = A.note.get(id); if (n) { ED.seek(n.a); seenKey = S.selKey; NT().open(n, false); } } },
  };
  const blockLimits = () => ({ lo: 0, hi: LEN(), min: MIN });
  // the cuts: a point between its neighbours, two frames apart (upstream's rule)
  const cutsSorted = () => lu.cutArr().sort((a, b) => a.t - b.t);
  const cutLimits = (L, i) => { const f2 = 2 / lu.FR(); return { lo: i > 0 ? P.playOf(L[i - 1].t) + f2 : f2, hi: i < L.length - 1 ? P.playOf(L[i + 1].t) - f2 : LEN() - f2 }; };
  const selCut = (i, c) => { clearSel(); S.selCut = i; S.playing = false; ED.seek(P.playOf(c.t) + 1 / lu.FR()); if (S.clean) ED.showTab('speed'); };   // the playhead on the first frame of the shot the cut starts

  // ---- what an edge can snap to
  function targets(skip) { const T = [], L = LEN(), add = (t, kind) => { if (t > -EPS && t < L + EPS) T.push({ t, kind }); }, on = (e) => e && !e.classList.contains('gone') && e.offsetParent;
    if (skip.kind !== 'cut') add(S.pt, 'playhead');   // picking a cut puts the playhead one frame behind it: no target for that cut
    add(0, 'take'); add(L, 'take');
    lu.cutsShown().forEach((c, i) => { if (!(skip.kind === 'cut' && skip.it === i)) add(P.playOf(c.t), 'cut'); });
    const w = TWIN() && TWIN().get(); if (w && skip.kind !== 'win') { add(w.start, 'window'); add(w.start + w.len, 'window'); }
    // your own camera keys always; the keys of the original camera (often fifty and more, one every half second) only while that layer is the one being edited
    for (const [list, el, use] of [[window.camKeys.list(), $('#ktrk'), true], [PJ.get().base || [], $('#btrk'), S.layer === 'base']]) if (use && on(el)) for (const k of list) add(H.kPlay(k), 'key');
    for (const k of ['speed', 'pace', 'track']) if (on(trk[k])) A[k].list().forEach((x, i) => { if (skip.kind === k && skip.it === i) return; const s = A[k].span(i); add(s.a, 'block'); add(s.b, 'block'); });
    if (NT()) for (const n of NT().list()) { if ((skip.kind === 'note' && skip.it === n.id) || !on(trk[n.type === 'prompt' ? 'nprm' : 'ncam']) || (n.type !== 'camera' && n.type !== 'prompt')) continue; add(n.a, 'block'); add(n.b, 'block'); }
    for (let s = 1; s < L; s++) T.push({ t: s, kind: 'second', weak: true });
    return T; }

  // ---- tooltip and snap line
  const tip = mk('div'); tip.id = 'tleTip'; tip.setAttribute('role', 'status'); document.body.append(tip);
  const line = mk('div'); line.id = 'tleLine'; tracks.append(line);
  const showTip = (e, html) => { tip.innerHTML = html; tip.style.display = 'block'; const w = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(innerWidth - w - 4, e.clientX + 14)) + 'px'; tip.style.top = Math.max(4, e.clientY - 34) + 'px'; };
  const showLine = (hit) => { if (!hit) { line.style.display = 'none'; return; } line.style.display = 'block'; line.style.left = LB() + t2x(hit.t) + 'px'; line.dataset.kind = hit.kind; };
  const hideAids = () => { tip.style.display = 'none'; line.style.display = 'none'; tracks.classList.remove('tle-drag'); };
  const row = (k, v) => `<span><i>${k}</i>${v}</span>`;

  // ---- the gesture: down on a clip, move, up (or Esc). G.kind: an adapter name, 'cut' or 'win'
  const edgeOf = (el, e) => { const r = el.getBoundingClientRect(), z = Math.min(SNAP_PX, r.width / 3); return e.clientX - r.left <= z ? 'l' : r.right - e.clientX <= z ? 'r' : ''; };
  function hitOf(e, t) {   // -> { kind, it, mode } or null
    const el = e.target.closest ? e.target : null; if (!el) return null;
    // the band on the ruler: its ends and its bar (take-window.js keeps its own, simpler drag for the case that this module did not load)
    if (t === trk.ruler) { const h = el.closest('#twin .h, #twin .b'); return h ? { kind: 'win', it: 0, band: true, mode: h.classList.contains('b') ? 'move' : h.classList.contains('l') ? 'l' : 'r' } : null; }
    if (t === trk.cut) { const wh = el.closest('.tle-wh'); if (wh) return { kind: 'win', it: 0, mode: wh.classList.contains('l') ? 'l' : 'r' };
      const ct = el.closest('.ct'); if (ct) return el.tagName === 'B' ? null : { kind: 'cut', it: ct._i, mode: 'pt' };
      const sh = el.closest('.shb'); if (!sh) return null; const ed = edgeOf(sh, e), n = lu.cutsShown().length; if (!ed) return null;
      if (ed === 'l') return sh._i === 0 ? { kind: 'win', it: 0, mode: 'l' } : { kind: 'cut', it: sh._i - 1, mode: 'pt' };
      return sh._i >= n ? { kind: 'win', it: 0, mode: 'r' } : { kind: 'cut', it: sh._i, mode: 'pt' }; }
    if (t === trk.ncam || t === trk.nprm) { const d = el.closest('.nb[data-id]'); return d && NT() && A.note.get(d.dataset.id) ? { kind: 'note', it: d.dataset.id, mode: edgeOf(d, e) || 'move' } : null; }
    const d = el.closest('.sb'), k = t === trk.speed ? 'speed' : t === trk.pace ? 'pace' : 'track'; return d && A[k].get(d._i) ? { kind: k, it: d._i, mode: edgeOf(d, e) || 'move' } : null; }

  function down(e, t) { if (e.button || G) return; const h = hitOf(e, t); if (!h || (h.kind === 'win' && !TWIN())) return; e.stopPropagation(); S.playing = false;   // no preventDefault: a focused text field must lose the focus, or the keys stay text
    const g = { ...h, t, x0: e.clientX, tp0: tOf(e), moved: false, alt: e.altKey, pid: e.pointerId };
    if (h.kind === 'win') { g.w0 = TWIN().get(); const w = g.w0 || { start: 0, len: LEN() }; g.s0 = { a: w.start, b: w.start + w.len }; }
    else if (h.kind === 'cut') { const L = cutsSorted(); g.c = L[h.it]; if (!g.c) return; g.L = L; g.s0 = { a: P.playOf(g.c.t), b: P.playOf(g.c.t) }; g.c0 = g.c.t; selCut(h.it, g.c); redraw(); }
    else { const a = A[h.kind]; g.s0 = a.span(h.it); a.sel(h.it); last = h.kind; redraw(); }
    G = g; tracks.classList.add('tle-drag'); try { t.setPointerCapture(e.pointerId); } catch (er) {} }

  function start(g) {   // the first real movement: what Esc restores, and the copy for Alt+drag
    g.moved = true; if (g.kind === 'win' || g.kind === 'cut') return; const a = A[g.kind]; g.pre = a.pre ? a.pre() : null; g.ids = [g.it];
    if (g.alt && g.mode === 'move') { g.it = a.dup(g.it); g.dup = true; a.sel(g.it); if (g.kind === 'note') g.ids = [g.it]; }
    g.st0 = a.snap(g.it); }

  function move(e, t) { if (!G || G.t !== t) return; e.stopPropagation(); const g = G; if (!g.moved) { if (Math.abs(e.clientX - g.x0) <= 2) return; start(g); }
    const tp = tOf(e), tol = SNAP_PX / (pps() || 1), snap = snapOn && !(e.altKey && !g.dup), T = snap ? targets(g) : [], L = LEN(); let r, html;
    if (g.kind === 'win' && g.mode === 'move') { r = moveSpan(g.s0, tp - g.tp0, { lo: 0, hi: L, targets: T, tol, snap }); setWin({ start: r.a, len: r.b - r.a });   // the bar of the band: the whole window, its length kept
      html = row('In', tc(r.a)) + row('Δ', tc(r.a - g.s0.a, true)) + row('Take', tc(r.b - r.a)); }
    else if (g.kind === 'win') { const lo = g.mode === 'l' ? 0 : g.s0.a + 1, hi = g.mode === 'l' ? g.s0.b - 1 : L, e0 = g.mode === 'l' ? g.s0.a : g.s0.b;
      r = movePoint(g.band ? e0 + (tp - g.tp0) : tp, { lo, hi, targets: T, tol, snap });   // a handle of the band keeps its distance to the pointer; the end of the Shots track comes to the pointer
      const w = g.mode === 'l' ? { start: r.t, len: g.s0.b - r.t } : { start: g.s0.a, len: r.t - g.s0.a }; setWin(w); const now = TWIN().get() || { start: 0, len: L };
      html = row(g.mode === 'l' ? 'In' : 'Out', tc(r.t)) + row('Δ', tc(r.t - e0, true)) + row('Take', tc(now.len)); }
    else if (g.kind === 'cut') { const lim = cutLimits(g.L, g.L.indexOf(g.c)); r = movePoint(g.s0.a + (tp - g.tp0), { ...lim, targets: T, tol, snap });
      g.c.t = +P.storyOf(r.t).toFixed(4); PJ.touch(); H.rebuildPath(); H.refreshTL(); ED.hint('Cut at ' + r.t.toFixed(2) + ' s', 800); html = row('Cut', tc(r.t)) + row('Δ', tc(r.t - g.s0.a, true)); }
    else { const a = A[g.kind], o = { ...blockLimits(), targets: T, tol, snap }; o.hi = Math.max(o.hi, g.s0.b);
      r = g.mode === 'move' ? moveSpan(g.s0, tp - g.tp0, o) : trimSpan(g.s0, g.mode, g.mode === 'l' ? g.s0.a + (tp - g.tp0) : g.s0.b + (tp - g.tp0), o);
      a.write(g.it, r, g.mode, g.st0); a.live(); const s = a.span(g.it);
      html = (g.mode === 'r' ? row('End', tc(s.b)) + row('Δ', tc(s.b - g.s0.b, true)) : row('Start', tc(s.a)) + row('Δ', tc(s.a - g.s0.a, true))) + row('Dur', tc(s.b - s.a)) + (g.dup ? row('', 'copy') : ''); }
    showTip(e, html); showLine(r.hit); }

  function finish(cancel) { const g = G; if (!g) return; G = null; hideAids(); try { g.t.releasePointerCapture(g.pid); } catch (er) {}
    if (!g.moved) { if (!cancel && g.kind === 'note') A.note.click(g.it); return; }
    if (g.kind === 'win') { if (cancel) setWin(g.w0); else winStep(g.w0); return; }
    if (g.kind === 'cut') { if (cancel) { g.c.t = g.c0; PJ.touch(); H.rebuildPath(); redraw(); return; } const c = g.c; lu.setCuts(true); S.selCut = lu.cutsShown().findIndex((x) => x.t === c.t); redraw(); return; }
    const a = A[g.kind];
    if (cancel) { if (g.dup) { a.drop(g.it); clearSel(); } else a.back(g.it, g.st0); a.live(); H.insp(); return; }
    a.done(g.it, g.pre, g.ids); H.insp(); }

  for (const t of Object.values(trk)) { if (!t) continue;
    t.addEventListener('pointerdown', (e) => down(e, t), true); t.addEventListener('pointermove', (e) => (G ? move(e, t) : hover(e, t)), true);
    t.addEventListener('pointerup', (e) => { if (G && G.t === t) { e.stopPropagation(); finish(false); } }, true); t.addEventListener('pointercancel', () => { if (G && G.t === t) finish(true); }, true);
    t.addEventListener('lostpointercapture', () => { if (G && G.t === t) finish(false); }); }   // the pointer went without an "up": what is shown stays
  // a double-click on the band is the whole take, as take-window.js has it, here with its undo step. By the place of the
  // pointer, not by the target: while the ruler holds the pointer, the browser sends the click and the double-click to the ruler
  ruler.addEventListener('dblclick', (e) => { if (!TWIN()) return; const on = [...ruler.querySelectorAll('#twin .h, #twin .b')].some((h) => { const r = h.getBoundingClientRect(); return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!on) return; e.stopPropagation(); if (TWIN().get()) wholeTake(); }, true);
  // the edge under the pointer: the cursor and the grip (notes and shots have no handle elements of their own)
  function hover(e, t) { const el = e.target.closest && e.target.closest('.sb, .nb[data-id], .shb'); for (const x of t.querySelectorAll('.tle-el, .tle-er')) if (x !== el) x.classList.remove('tle-el', 'tle-er');
    if (!el) return; const ed = edgeOf(el, e); el.classList.toggle('tle-el', ed === 'l'); el.classList.toggle('tle-er', ed === 'r'); }

  // ---- the keys
  const toast = (t) => ED.toast(t), cur = () => { const order = [last, 'note', 'speed', 'pace', 'track'].filter(Boolean); for (const k of order) { const it = A[k].cur(); if (it !== -1 && it != null && A[k].get(it)) return { a: A[k], it }; } return null; };
  const edit = (c, fn) => { const pre = c.a.pre ? c.a.pre() : null, st0 = c.a.snap(c.it), ids = fn(st0); if (ids === false) return; c.a.done(c.it, pre, Array.isArray(ids) ? ids : [c.it]); H.insp(); };
  function split() { const c = cur(); if (!c) return lu.addCutHere(); const s = c.a.span(c.it), t = fr(S.pt);
    if (t <= s.a + EPS || t >= s.b - EPS) return toast('The playhead is not inside the selected block');
    edit(c, () => { const r = c.a.split(c.it, t); if (typeof r === 'string') { toast(r); return false; } if (!r) { toast('Too close to the edge of the block to split it'); return false; } toast('Block split at ' + tc(t)); return r; }); }
  function nudge(n) { if (S.selCut >= 0) { const L = cutsSorted(), c = L[S.selCut]; if (!c) return; const r = movePoint(P.playOf(c.t) + n * F, cutLimits(L, S.selCut)); c.t = +P.storyOf(r.t).toFixed(4); lu.setCuts(true); S.selCut = lu.cutsShown().findIndex((x) => x.t === c.t); redraw(); return; }
    const c = cur(); if (!c) return toast('Select a block or a cut first'); const s = c.a.span(c.it); edit(c, (st0) => { c.a.write(c.it, nudgeSpan(s, n, blockLimits()), 'move', st0); }); }
  function trimHere(edge) { const c = cur(); if (!c) return toast('Select a block first'); const r = trimTo(c.a.span(c.it), edge, S.pt, blockLimits());
    if (!r) return toast(edge === 'l' ? 'The playhead is not before the end of the block' : 'The playhead is not behind the start of the block'); edit(c, (st0) => { c.a.write(c.it, r, edge, st0); }); }
  const shotEdges = () => [0, ...lu.cutsShown().map((c) => P.playOf(c.t)), LEN()];
  function jump(dir) { const w = TWIN() && TWIN().get(), c = cur(), pts = shotEdges().concat(w ? [w.start, w.start + w.len] : []);
    if (c) { const k = c.a.name === 'note' ? (c.a.get(c.it) || {}).type : null; for (const x of c.a.list()) { if (k && x.type !== k) continue; const s = c.a.name === 'speed' ? { a: x.t, b: x.t + x.dur } : c.a.name === 'note' ? x : playSpan(x); pts.push(s.a, s.b); } }
    const t = nextPoint(points(pts.map((x) => cl(x, 0, LEN()))), S.pt, dir); if (t == null) return; S.playing = false; ED.seek(t); seenKey = S.selKey; if (S.tlFollow) S.tlFollow(); }   // a key under the new playhead does not take the selection from a note
  const winKey = (fn, say) => { if (!TWIN()) return; const pre = TWIN().get(); setWin(fn(pre)); winStep(pre); const w = TWIN().get(); toast(say(w)); };
  const markClip = () => winKey(() => winOfShot(shotEdges(), S.pt), (w) => (w ? 'Take window: shot ' + (shotAt(shotEdges(), S.pt) + 1) + ', ' + tc(w.len) : 'The shot is the whole take'));
  const wholeTake = () => winKey(() => null, () => 'Whole take');
  const winAt = (edge) => winKey((w) => winEdge(w, LEN(), edge, S.pt), (w) => (w ? 'Take window ' + tc(w.start) + ' to ' + tc(w.start + w.len) : 'Whole take'));
  const zoomBy = (f) => { const x = LB() + t2x(S.pt) - tracks.scrollLeft; H.zoom((S.tz || 1) * f, x > LB() && x < tracks.clientWidth ? x : null); };
  const fit = () => { if ((S.tz || 1) > 1.001) { zPrev = S.tz; H.zoom(1); } else if (zPrev) H.zoom(zPrev); };
  const delNote = () => { const id = selNote, pre = A.note.pre(); A.note.drop(id); selNote = null; NT().setList(NT().list()); noteStep(pre, [id]); toast('Note deleted · Ctrl+Z undoes'); };
  const typing = (e) => { const a = document.activeElement, tag = (a && a.tagName) || ''; if (a && a.isContentEditable) return true; if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false; if (a.type === 'checkbox' || a.type === 'radio' || a.type === 'button') return false; return a.type !== 'range' || /^Arrow/.test(e.code); };
  const KEY = { 'Ctrl+KeyB': split, 'Ctrl+Backslash': split, Comma: () => nudge(-1), Period: () => nudge(1), 'Shift+Comma': () => nudge(-5), 'Shift+Period': () => nudge(5),
    'Shift+BracketLeft': () => trimHere('l'), 'Shift+BracketRight': () => trimHere('r'), ArrowUp: () => jump(-1), ArrowDown: () => jump(1), KeyX: markClip, 'Alt+KeyX': wholeTake,
    'Shift+KeyI': () => winAt('l'), 'Shift+KeyO': () => winAt('r'), 'Shift+KeyZ': fit, 'Ctrl+Equal': () => zoomBy(1.6), 'Ctrl+Minus': () => zoomBy(1 / 1.6) };
  // Where the keys listen: on the document, in the bubble phase. That is one step before the editor's own key map (on the
  // window), so Shift+I is not read as I and Shift+[ not as [, and it is behind every element that keeps its keys to itself:
  // Lucia's window and card, the note window, the help filter, the menus and the split grips stop the key or mark it as
  // used before it gets here, exactly as they do for the editor's map. A key somebody used (defaultPrevented) or pressed
  // inside a dialog, a menu or another widget with keys of its own is never ours.
  const OWN = 'dialog, [role="dialog"], [role="menu"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="slider"], [role="separator"], #luWin, #npop, #menu, #help';
  const theirs = (e) => { const a = document.activeElement, t = e.target && e.target.closest ? e.target : null; return e.defaultPrevented || !!(a && a.closest && a.closest(OWN)) || !!(t && t.closest(OWN)); };
  // Esc while dragging is the one exception: it must end the drag wherever the focus is
  addEventListener('keydown', (e) => { if (G && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(true); } }, true);
  document.addEventListener('keydown', (e) => {
    if (theirs(e) || typing(e)) return; const mod = e.ctrlKey || e.metaKey;
    if (!mod && !e.altKey && selNote && (e.code === 'Delete' || e.code === 'Backspace') && A.note.get(selNote)) { e.preventDefault(); e.stopPropagation(); return delNote(); }
    // the zoom keys by their character (on a German keyboard + and - sit on other keys than on a US one)
    const code = mod && (e.key === '=' || e.key === '+') ? 'Equal' : mod && (e.key === '-' || e.key === '_') ? 'Minus' : (window.keyCodeOf ? window.keyCodeOf(e) : e.code) /* fork (D125): letters by their key cap */, sh = e.shiftKey && !(mod && (code === 'Equal' || code === 'Minus'));
    const fn = KEY[(mod ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (sh ? 'Shift+' : '') + code]; if (!fn) return;
    e.preventDefault(); e.stopPropagation(); fn(); });

  // ---- wheel: Alt zooms at the pointer (Ctrl does already, upstream), Shift scrolls sideways
  tracks.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) return; const d = e.deltaY || e.deltaX; if (!d) return;
    if (e.altKey) { e.preventDefault(); H.zoom((S.tz || 1) * Math.exp(-d * 0.01), e.clientX - tracks.getBoundingClientRect().left); } else if (e.shiftKey) { e.preventDefault(); tracks.scrollLeft += d; } }, { passive: false });

  // ---- the controls. No row of their own (a bar above the tracks took 26 px from the views and broke AK45 of round 4):
  // the magnet and the zoom slider sit in the label cell of the ruler ("Time"), the take readout in the label cell of
  // Shots (two lines high anyway), the large time code leads the time readout of the tool row (#tm stays information, B5).
  const take = mk('button'), mag = mk('button', '', MAGNET), zr = mk('input'), tv = mk('span', 'tle-tv');
  { take.id = 'tleTake'; take.type = 'button'; mag.id = 'tleSnap'; mag.type = 'button';
    zr.id = 'tleZoom'; zr.type = 'range'; zr.min = 0; zr.max = 100; zr.step = 1; zr.title = 'Zoom the timeline (Ctrl+= and Ctrl+-, Alt + mouse wheel over the tracks; Shift+Z fits the whole take)'; zr.setAttribute('aria-label', 'Timeline zoom');
    tv.append(mag, zr); const lab = ruler.previousElementSibling, shots = $('#lCut'); if (lab) lab.append(tv); if (shots) shots.append(take);
    const magSay = () => { mag.setAttribute('aria-pressed', String(snapOn)); mag.classList.toggle('on', snapOn); mag.title = (snapOn ? 'Snapping is on' : 'Snapping is off') + ': blocks, cuts and the take window snap to the playhead, cuts, keys, block edges and whole seconds. Alt while dragging switches it off for that drag'; mag.setAttribute('aria-label', 'Snapping ' + (snapOn ? 'on' : 'off')); };
    mag.onclick = (e) => { e.stopPropagation(); snapOn = !snapOn; try { localStorage.setItem(SNAP_KEY, snapOn ? '1' : '0'); } catch (er) {} magSay(); mag.blur(); }; magSay();
    take.onclick = (e) => { e.stopPropagation(); take.blur(); if (TWIN() && TWIN().get()) wholeTake(); };
    zr.oninput = () => H.zoom(v2z(+zr.value)); zr.onchange = () => zr.blur(); zr.onclick = (e) => e.stopPropagation();
    for (const b of [take, mag, zr]) b.addEventListener('pointerdown', (e) => e.stopPropagation()); }
  // the time readout of the tool row, written by the editor every frame: "10:12 / 30:00 · frame 252 · 1.21x". Only the text
  // nodes change (the tool row watches its children and must not refit while playing).
  let tmB = null, tmT = null;
  function tm(el) { if (!el) return false; if (!tmB || tmB.parentNode !== el) { el.textContent = ''; tmB = mk('b'); tmB.id = 'tleTc'; tmB.append(document.createTextNode('')); tmT = document.createTextNode(''); el.append(tmB, tmT); el.title = 'Playhead in seconds:frames (24 fps) / length of the take · frame · speed here'; }
    const x = tc(S.pt), y = ' / ' + tc(LEN()) + ' · frame ' + Math.round(S.pt * FPS) + ' · ' + SK.speedAt(S.pt).toFixed(2) + 'x'; if (tmB.firstChild.data !== x) tmB.firstChild.data = x; if (tmT.data !== y) tmT.data = y; return true; }

  // ---- the ruler: seconds:frames, steps that follow the zoom. Only the visible stretch is drawn (a canvas as wide as a
  // timeline zoomed 20x is more than a browser draws). Dark colours as upstream's: theme.css turns them for Light and Sepia.
  function drawRuler() { const cv = ruler.querySelector('canvas'); if (!cv) return false; const W = ruler.clientWidth, Hh = ruler.clientHeight, L = LEN() || 1, pr = Math.min(devicePixelRatio || 1, 2);
    const x0 = Math.max(0, Math.min(W, tracks.scrollLeft - 40)), vw = Math.max(1, Math.min(W - x0, tracks.clientWidth + 80));
    cv.style.left = x0 + 'px'; cv.style.width = vw + 'px'; cv.style.right = 'auto'; cv.width = Math.round(vw * pr); cv.height = Math.round(Hh * pr);
    const g = cv.getContext('2d'), X = (t) => (t / L) * W - x0; g.setTransform(pr, 0, 0, pr, 0, 0); g.fillStyle = '#181a20'; g.fillRect(0, 0, vw, Hh);
    const { major, minor } = rulerSteps(W / L), n0 = Math.max(0, Math.floor(((x0 / W) * L * FPS) / minor) * minor), n1 = Math.min(Math.round(L * FPS), Math.ceil((((x0 + vw) / W) * L * FPS) / minor) * minor);
    g.font = '10.5px ui-monospace, "IBM Plex Mono", Menlo, Consolas, monospace'; g.textBaseline = 'alphabetic';
    for (let n = n0; n <= n1; n += minor) { const x = Math.round(X(n * F)) + 0.5, big = n % major === 0, mid = !big && (n * 2) % major === 0; g.strokeStyle = big ? '#8a8d96' : '#555'; g.beginPath(); g.moveTo(x, Hh); g.lineTo(x, big ? Hh - 9 : mid ? Hh - 6 : Hh - 4); g.stroke();
      if (big) { g.fillStyle = '#b4b6be'; g.fillText(tc(n * F), x + 3, 10); } }
    g.fillStyle = '#ff5fd2'; for (const t of (window.DRAFT_NOTES || [])) g.fillRect(Math.round(X(t)) - 1, 0, 3, Hh);
    g.fillStyle = '#ff9d3c'; for (const t of (window.CUTS || [])) g.fillRect(Math.round(X(t)) - 1, Hh - 13, 2, 13);
    if (W !== rw) { rw = W; if (!aq) aq = requestAnimationFrame(() => { aq = 0; after(); }); }   // a panel was resized: the take window follows
    return true; }
  let sq = 0, rw = 0, aq = 0; tracks.addEventListener('scroll', () => { if (!sq) sq = requestAnimationFrame(() => { sq = 0; drawRuler(); names(); }); }, { passive: true });
  // zoomed in, a clip often starts left of the view: its name moves to the visible edge (and a shot's length to the right one)
  function names() { const x0 = tracks.scrollLeft, x1 = x0 + tracks.clientWidth - LB(), zoomed = (S.tz || 1) > 1.001;
    for (const el of tracks.querySelectorAll('.shb, .sb, .nb[data-id]')) { const l = el.offsetLeft, w = el.offsetWidth, cut = zoomed ? x0 - l : 0, over = zoomed && el.classList.contains('shb') ? l + w - x1 : 0;
      const pl = cut > 0 && cut < w - 40 ? Math.round(cut) + 6 + 'px' : '', pr = over > 0 && over < w - 40 ? Math.round(over) + 6 + 'px' : ''; if (el.style.paddingLeft !== pl) el.style.paddingLeft = pl; if (el.style.paddingRight !== pr) el.style.paddingRight = pr; } }

  // ---- after every redraw of the timeline: shots as clips, the take window on the Shots track, the dimmed outside
  const dimL = mk('div', 'tle-dim'), dimR = mk('div', 'tle-dim'), whL = mk('i', 'tle-wh l'), whR = mk('i', 'tle-wh r'); tracks.append(dimL, dimR);
  whL.title = 'Start of the take window: drag (the head of the first shot). Shift+I sets it at the playhead'; whR.title = 'End of the take window: drag (the tail of the last shot). Shift+O sets it at the playhead';
  function after() { const L = LEN() || 1, W = ruler.clientWidth, now = { speed: S.selBlock, pace: S.selPace, track: S.selTrack, cut: S.selCut };
    for (const k in now) if (now[k] >= 0 && now[k] !== seen[k]) { if (!G) { if (k !== 'cut') last = k; if (selNote && last !== 'note') selNote = null; } } seen = now;
    if (S.selKey !== seenKey) { if (S.selKey != null && !G) selNote = null; seenKey = S.selKey; }   // a camera key was picked: the note is no longer the selection
    // shots as clips: a name and a length, where they fit
    const E = shotEdges(); for (const d of trk.cut.querySelectorAll('.shb')) { if (d.dataset.tle) continue; d.dataset.tle = '1'; const i = d._i, w = parseFloat(d.style.width) || 0, own = d.textContent.replace(/^\s*(\d+|\+)\s*·\s*/, '').trim(), dur = (E[i + 1] ?? L) - E[i];
      d.textContent = ''; if (w >= 26) d.append(mk('span', 'tle-n', '')); if (d.firstChild) d.firstChild.textContent = 'Shot ' + (i + 1) + (own && own !== 'new shot' && w >= 110 ? ' · ' + own : ''); if (w >= 74) { const t = mk('span', 'tle-d'); t.textContent = tc(dur); d.append(t); } }
    // the take window: grips on the Shots track, everything outside dimmed, the readout
    const w = TWIN() ? TWIN().get() : null, a = w ? w.start : 0, b = w ? w.start + w.len : L, top = ruler.offsetTop + ruler.offsetHeight;
    if (trk.cut && TWIN()) { whL.style.left = t2x(a) + 'px'; whR.style.left = Math.max(0, t2x(b) - 7) + 'px'; whL.classList.toggle('none', !w); whR.classList.toggle('none', !w); trk.cut.append(whL, whR); }
    for (const [d, x, wd] of [[dimL, 0, t2x(a)], [dimR, t2x(b), W - t2x(b)]]) { d.style.display = w && wd > 0.5 ? 'block' : 'none'; d.style.left = LB() + x + 'px'; d.style.width = Math.max(0, wd) + 'px'; d.style.top = top + 'px'; }
    tracks.classList.toggle('tle-win', !!w); take.textContent = takeText(w, L); take.classList.toggle('on', !!w);
    take.title = w ? 'The take window: ' + tc(a) + ' to ' + tc(b) + ' goes out with a new draft. Click: the whole take again (Alt+X)' : 'The whole take goes out. X: only the shot under the playhead; Shift+I and Shift+O: in and out at the playhead; or drag the ends of the Shots track';
    const v = String(Math.round(z2v(S.tz || 1))); if (zr.value !== v && document.activeElement !== zr) zr.value = v;
    markNotes(); names(); }
  const markNotes = () => { for (const t of [trk.ncam, trk.nprm]) if (t) for (const d of t.querySelectorAll('.nb[data-id]')) d.classList.toggle('sel', d.dataset.id === selNote); };
  for (const t of [trk.ncam, trk.nprm]) if (t) new MutationObserver(markNotes).observe(t, { childList: true });   // the note tracks redraw on their own (save, close)
  addEventListener('twin-change', () => { if (!G || G.kind === 'win') after(); });
  addEventListener('resize', () => requestAnimationFrame(() => { drawRuler(); after(); }));

  // ---- the keys in the help overlay (built once by editor.js): under "Timeline", after its last row
  { const tab = $('#help .sc-tab'); if (tab && !tab.querySelector('[data-tle]')) { let at = null, inTl = false; for (const e of tab.children) { if (e.classList.contains('sc-g')) inTl = e.textContent === 'Timeline'; else if (inTl) at = e; }
      for (const r of ROWS) { const d = mk('div', 'sc-row'), k = mk('span', 'sc-k'), w = mk('span', 'sc-what'); d.dataset.tle = '1'; r.keys.forEach((x, i) => { if (i) k.append(' '); const b = mk('kbd'); b.textContent = x; k.append(b); }); w.textContent = r.what; d.append(k, w);
        if (at) at.after(d); else tab.append(d); at = d; } } }

  // ---- go: the stylesheet first (its own file, loaded now, not at the start), then the first draw
  const api = { after, ruler: drawRuler, tm, get snap() { return snapOn; }, sel: () => { const c = cur(); return c ? { kind: c.a.name, it: c.it } : null; }, dragging: () => !!G, cancel: () => finish(true) };
  const wait = (n) => { if (TWIN()) after(); else if (n) setTimeout(() => wait(n - 1), 200); };   // the take window band loads on its own
  const go = () => { window.TLE = api; tracks.classList.add('tle'); H.refreshTL(); if (ED.onResize) ED.onResize(); wait(25); };
  const href = new URL(CSS, import.meta.url).href; let link = document.querySelector('link[data-tle]'), went = false; const once = () => { if (!went) { went = true; go(); } };
  if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.dataset.tle = '1'; link.href = href; link.onload = once; link.onerror = once; document.head.append(link); setTimeout(once, 1500); } else once();
  return api;
}
