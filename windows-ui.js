// Floating windows, splits, lane heights (fork file, ADR 0012, D23-D25, D31, D32, D36), Faderline's rules; tests: test/windows.test.mjs.
// Editor only (ADR 0005). Import without a query string: one shared z order.

// --- pure rules
export const WIN = { keep: 60, margin: 24, minW: 280, minH: 200, fitMin: 160, fitGap: 12, step: 16, bigStep: 64 };
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const parse = (raw) => { let o = null; try { o = JSON.parse(raw); } catch (e) {} return o && typeof o === 'object' ? o : {}; };
// stored window: top left (null: never moved), size (null: its own), minimised
export function readWin(raw) { const o = parse(raw); return { x: num(o.x), y: num(o.y), w: num(o.w), h: num(o.h), min: o.min === true }; }
// size in [min, viewport - 24]; the minimum wins
export function clampSize(w, h, vw, vh, min = {}) {
  const mw = min.w ?? WIN.minW, mh = min.h ?? WIN.minH;
  return { w: Math.round(Math.min(Math.max(mw, vw - WIN.margin), Math.max(mw, w))), h: Math.round(Math.min(Math.max(mh, vh - WIN.margin), Math.max(mh, h))) };
}
// top left held so the head and 60 px stay on screen
export const placeWin = (x, y, w, vw, vh) => ({ x: Math.round(Math.min(vw - WIN.keep, Math.max(WIN.keep - w, x))), y: Math.round(Math.min(vh - WIN.keep, Math.max(0, y))) });
export const dragWin = (from, dx, dy, w, vw, vh) => placeWin(from.x + dx, from.y + dy, w, vw, vh);
export const sizeWin = (from, dx, dy, vw, vh, min) => clampSize(from.w + dx, from.h + dy, vw, vh, min);
export const outOfView = (r, vw, vh) => { const p = placeWin(r.x, r.y, r.w, vw, vh); return Math.abs(p.x - r.x) > 0.5 || Math.abs(p.y - r.y) > 0.5; };
// max-height ending 12 px above the bottom (pad: padding and border)
export const fitHeight = (y, vh, pad = 0) => Math.round(Math.max(WIN.fitMin, vh - y - WIN.fitGap - pad));
// a split in [lo, hi]; lo wins, so no pane collapses
export const clampSplit = (v, lo, hi) => Math.round(Math.max(lo, Math.min(Math.max(lo, hi), v)));
// sign +1: right or down makes it bigger
export const dragSplit = (start, delta, sign, lo, hi) => clampSplit(start + sign * delta, lo, hi);
// arrows along the handle (Shift: bigger), Home and End to the bounds; null: not ours
export function keySplit(now, key, shift, { lo, hi, sign = 1, orient = 'vertical', step = WIN.step, bigStep = WIN.bigStep }) {
  if (key === 'Home' || key === 'End') return clampSplit(key === 'Home' ? lo : hi, lo, hi);
  const d = (orient === 'vertical' ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 })[key];
  return d ? clampSplit(now + d * sign * (shift ? bigStep : step), lo, hi) : null;
}
// timeline lanes (D32, AK44): [default, min, max] px; key lanes keep 24 px, their hit target (AK9)
export const LANES = { btrk: [24, 24, 96], ctrk: [48, 32, 144], ktrk: [24, 24, 96], ptrk: [24, 20, 96], strk: [24, 20, 96], ttrk: [24, 20, 96], ntrk: [28, 22, 120], qtrk: [28, 22, 120], vtrk: [28, 22, 120], gtrk: [150, 80, 400] };
// View · All lanes: a share of each default, in bounds
export const LANE_SIZES = { small: 0.75, medium: 1, large: 1.75 };
export const laneSize = (id, f) => clampSplit(LANES[id][0] * f, LANES[id][1], LANES[id][2]);
// stored: px for scene panel, timeline, lanes; a share per preset for the column and small views
export const PRESETS = ['editor', 'focus', 'sbs'];
export function readLayout(raw) {
  const o = parse(raw), px = (v) => (num(v) !== null && v > 0 && v < 10000 ? Math.round(v) : null), share = (v) => (num(v) !== null && v > 0.02 && v < 0.98 ? Math.round(v * 10000) / 10000 : null);
  const per = (m) => Object.fromEntries(PRESETS.map((p) => [p, share(m && typeof m === 'object' ? m[p] : null)]));
  const lanes = {}; for (const [k, v] of Object.entries(o.lanes && typeof o.lanes === 'object' ? o.lanes : {})) if (LANES[k] && px(v) !== null) lanes[k] = clampSplit(v, LANES[k][1], LANES[k][2]);
  return { lib: px(o.lib), tl: px(o.tl), side: per(o.side), slot: per(o.slot), lanes };
}
// dim layer (D31): right under the lowest open window (list lowest first); null: none open
export function dimSpot(list) { const i = list.findIndex((w) => !w.min); return i < 0 ? null : { i, z: Math.max(0, list[i].z - 1) }; }

// --- DOM helpers
export const LAYOUT_KEY = 's3dbe-layout', winKey = (k) => 's3dbe-win-' + k;
const load = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const store = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
// D36: one orange close X on every window (tokens --fw-x, --fw-x-ink, --fw-x-hi in theme.css)
const XS = 'html body :is(.fw-x,#help .hx,#apanel .hx2,#mvP [data-a=close],#luWin .lu-x)';
const CSS = `${XS}{display:inline-grid;place-items:center;flex:none;box-sizing:border-box;width:26px;height:26px;min-width:26px;padding:0;margin-left:auto;border:0;border-radius:6px;background:var(--fw-x,#ff8a3c);color:var(--fw-x-ink,#1a0d02);font:700 19px/1 system-ui,sans-serif;cursor:pointer}
${XS}:hover{background:var(--fw-x-hi,#ffa35f)}${XS}:focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:2px}
.fw-split{flex:none;position:relative;z-index:8;box-sizing:border-box;touch-action:none;outline:none;--fw-m:-4px}
.fw-split[aria-orientation=vertical]{width:8px;margin:0 var(--fw-m);cursor:col-resize;align-self:stretch}.fw-split[aria-orientation=horizontal]{height:8px;margin:var(--fw-m) 0;cursor:row-resize}
.fw-split::after{content:"";position:absolute;border-radius:1px;transition:background .15s}.fw-split[aria-orientation=vertical]::after{left:3px;width:2px;top:0;bottom:0}.fw-split[aria-orientation=horizontal]::after{top:3px;height:2px;left:0;right:0}
.fw-split:hover::after,.fw-split.on::after,.fw-split:focus-visible::after{background:var(--t-focus,#7fb6ff)}.fw-split:focus-visible::after{box-shadow:0 0 0 1px var(--t-bg,#000)}
.fw-split.fw-lane{position:absolute;left:0;right:0;bottom:-2px;height:6px;margin:0;z-index:2}.fw-split.fw-lane::after{top:2px}.lab:has(+.trk.gone)>.fw-lane{display:none}
#tracks .trk>.kd{top:calc(50% - 6px)}#tracks .trk>.kd.base{top:calc(50% - 4.5px)}#tracks .trk>.sb{height:auto;bottom:2px}
#fwLanes{display:flex}#fwLanes button{flex:1}
body.fw-resizing,body.fw-resizing *{cursor:col-resize!important;user-select:none}body.fw-row,body.fw-row *{cursor:row-resize!important;user-select:none}
body.fw-moving,body.fw-moving *{cursor:move!important;user-select:none}body.fw-sizing,body.fw-sizing *{cursor:nwse-resize!important;user-select:none}
.fw-head{cursor:move;user-select:none;touch-action:none}.fw.fw-min{display:none!important}
html .fw.fw.fw:not(.fw-min){box-shadow:var(--fw-sh,0 0 0 1px #fff3,0 0 80px 20px #cdd2de40)!important}
.fw-dim{position:fixed;inset:0;pointer-events:none;background:var(--fw-dim,rgb(0 0 0/.3));opacity:0;visibility:hidden;transition:opacity .18s,visibility 0s .18s}.fw-dim.on{opacity:1;visibility:visible;transition:opacity .18s}
@media (prefers-reduced-motion:reduce){.fw-dim,.fw-dim.on{transition:none}}
.fw-grip{position:absolute;right:0;bottom:0;z-index:3;width:18px;height:18px;cursor:nwse-resize;touch-action:none}
.fw-grip::after{content:"";position:absolute;right:4px;bottom:4px;width:8px;height:8px;border:solid var(--t-line-strong,#888);border-width:0 2px 2px 0;border-bottom-right-radius:3px}.fw-grip:hover::after{border-color:var(--t-focus,#7fb6ff)}
.fw-bubble{position:fixed;right:22px;bottom:22px;z-index:79;display:grid;place-items:center;width:52px;height:52px;padding:0;overflow:hidden;border:2px solid var(--t-focus,#7fb6ff);border-radius:50%;background:var(--t-panel,#222);color:var(--t-ink,#fff);box-shadow:0 10px 30px #0007;cursor:pointer}
.fw-bubble[hidden]{display:none}.fw-bubble:focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:3px}
#mid>.fw-split{z-index:9}#views>.fw-split,#side>.fw-split{--fw-m:-5px}#ed>.fw-split{z-index:21}
#shLib[hidden]+.fw-split,#views.player>#fwSplitSide,#mid:has(>#insp[style*="display: none"])>#fwSplitInsp{display:none}
#tl.fw-sized{overflow:hidden auto;box-sizing:border-box}
#help>.fw-head{column-span:all;display:flex;align-items:center;position:sticky;top:-16px;z-index:3;margin:-16px -22px 10px;padding:8px 12px 8px 22px;background:var(--ed-panel,#16161a);border-bottom:1px solid var(--ed-line,#2a2a30);border-radius:10px 10px 0 0;font-size:13px}
#help>.fw-head .hx{position:static;float:none;margin:0 0 0 auto}
.pop>.fw-head{display:flex;align-items:center;margin:-2px -2px 4px;padding:0 0 6px 8px;border-bottom:1px solid var(--ed-line,#2a2a30);font-size:12.5px}.pop>.fw-head b{flex:1}`;
const rules = new Set();
function addCss(rule) {
  let st = document.getElementById('fwCss');
  if (!st) { st = mk('style'); st.id = 'fwCss'; st.textContent = CSS; document.head.appendChild(st); }
  if (rule && !rules.has(rule)) { rules.add(rule); st.textContent += '\n' + rule; }
}
const jobs = new Set(); let raf = 0;
export const stats = { frames: 0 };
function schedule(fn) { jobs.add(fn); if (!raf) raf = requestAnimationFrame(flush); }
function flush() { raf = 0; stats.frames++; const l = [...jobs]; jobs.clear(); for (const f of l) { try { f(); } catch (e) { console.error('windows-ui', e); } } }
const bodyClass = (on, ...c) => { for (const x of c) document.body.classList.toggle(x, on); };

// --- splits
// o: id, label, orient, sign, now(), range() {lo, hi}, set(px), reset(), apply() (once per frame), commit()
export function makeSplit(o) {
  addCss();
  const h = mk('div', 'fw-split'); if (o.id) h.id = o.id; h.tabIndex = 0; h.setAttribute('role', 'separator'); h.setAttribute('aria-label', o.label);
  h.title = o.label + ': drag, or the arrow keys (Shift: bigger steps). Double-click: back to the default';
  const orient = () => (typeof o.orient === 'function' ? o.orient() : o.orient || 'vertical');
  const aria = () => { const r = o.range(); for (const [k, v] of [['orientation', orient()], ['valuemin', Math.round(r.lo)], ['valuemax', Math.round(Math.max(r.lo, r.hi))], ['valuenow', Math.round(o.now())]]) h.setAttribute('aria-' + k, String(v)); };
  const done = () => { schedule(o.apply); schedule(aria); o.commit(); };
  let d = null;
  const up = () => { if (!d) return; d = null; h.classList.remove('on'); bodyClass(false, 'fw-resizing', 'fw-row'); o.commit(); schedule(aria); };
  h.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation();
    const v = orient() === 'vertical'; d = { at: v ? e.clientX : e.clientY, v, start: o.now(), r: o.range() };
    try { h.setPointerCapture(e.pointerId); } catch (err) {}
    h.classList.add('on'); bodyClass(true, v ? 'fw-resizing' : 'fw-row');
  });
  h.addEventListener('pointermove', (e) => { if (!d) return; o.set(dragSplit(d.start, (d.v ? e.clientX : e.clientY) - d.at, o.sign, d.r.lo, d.r.hi)); schedule(o.apply); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) h.addEventListener(ev, up);
  h.addEventListener('click', (e) => e.stopPropagation());   // a lane head's click selects a layer
  h.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); o.reset(); done(); });
  h.addEventListener('keydown', (e) => {   // arrows must not step frames
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const v = keySplit(o.now(), e.key, e.shiftKey, { ...o.range(), sign: o.sign, orient: orient() }); if (v === null) return;
    e.preventDefault(); e.stopPropagation(); o.set(v); done();
  });
  h.addEventListener('focus', () => schedule(aria)); h.addEventListener('pointerenter', () => { if (!d) schedule(aria); });
  h.refresh = () => schedule(aria); schedule(aria);
  return h;
}

// --- floating windows
const wins = [], NO_DRAG = 'button,input,select,textarea,a,label,[contenteditable=""],[contenteditable="true"],.fw-nodrag,.fw-grip';
let order = 0, escGuard = () => false, dim = null;
// while fn() is true (a tour, a dialog) Esc is theirs
export function guardEsc(fn) { escGuard = fn || (() => false); }
const zOf = (w) => parseInt(getComputedStyle(w.el).zIndex, 10) || 0;
// same parent, same stacking context; body's children lie above nested ones
const onPage = (w) => w.el.parentElement === document.body;
export const openWindows = () => wins.filter((w) => w.open).sort((a, b) => onPage(a) - onPage(b) || zOf(a) - zOf(b) || a.last - b.last);
// D31: the page dims a little under the open windows; the layer takes no clicks
function syncDim() {
  const list = openWindows(), s = dimSpot(list.map((w) => ({ z: zOf(w), min: w.el.classList.contains('fw-min') })));
  if (!dim) { dim = mk('div', 'fw-dim'); dim.id = 'fwDim'; dim.setAttribute('aria-hidden', 'true'); }
  if (!s) { dim.classList.remove('on'); return; }
  const w = list[s.i]; if (dim.nextElementSibling !== w.el) { w.el.before(dim); void dim.offsetWidth; }
  dim.style.zIndex = String(s.z); dim.classList.add('on');
}
function front(w) {
  w.last = ++order;
  const others = wins.filter((o) => o !== w && o.open && !o.el.classList.contains('fw-min') && o.el.parentElement === w.el.parentElement);
  const top = others.length ? Math.max(...others.map(zOf)) : null;
  if (top !== null && zOf(w) <= top) { if (w.z0 === undefined) w.z0 = w.el.style.zIndex; w.el.style.zIndex = String(top + 1); }
  schedule(syncDim);
}

// `el` floats; its owner still opens and closes it. opts: head (selector, drag there), close (Esc, a click outside), opener
// (selector: its own click toggles), x (adds the X to the head), fit (ends 12 px above the bottom), pin (fixed where it
// opened), resize {w, h} (grip), minimise {label, html} (bubble). Returns the api below.
export function makeFloating(el, key, opts = {}) {
  if (!el) return null; if (el._fw) return el._fw;
  addCss();
  const head = opts.head || '.fw-head', min = opts.resize ? { w: opts.resize.w ?? WIN.minW, h: opts.resize.h ?? WIN.minH } : null;
  if (head !== '.fw-head') addCss(head + '{cursor:move;user-select:none;touch-action:none}');
  el.classList.add('fw');
  const w = { el, key, opts, place: readWin(load(winKey(key))), open: false, orig: null, drag: null, last: 0, bubble: null, z0: undefined };
  wins.push(w);
  const p = w.place, save = () => store(winKey(key), [p.x, p.y, p.w, p.h].every((v) => v === null) && !p.min ? null : JSON.stringify(p));
  const shown = () => el.isConnected && !el.hidden && (el.classList.contains('fw-min') || getComputedStyle(el).display !== 'none');
  const set = (k, v) => { if (el.style[k] !== v) el.style[k] = v; };
  const KEYS = ['position', 'left', 'top', 'right', 'bottom', 'transform', 'margin', 'maxHeight', 'width', 'height', 'boxSizing'];
  const restoreOrig = () => { if (!w.orig) return; for (const k of KEYS) set(k, w.orig[k]); w.orig = null; };
  const pad = () => { const cs = getComputedStyle(el); return cs.boxSizing === 'border-box' ? 0 : ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((n, k) => n + (parseFloat(cs[k]) || 0), 0); };
  const fit = (y) => { if (opts.fit && !min) set('maxHeight', fitHeight(y, innerHeight, pad()) + 'px'); };
  const put = (x, y) => {
    if (!w.orig) { w.orig = {}; for (const k of KEYS) w.orig[k] = el.style[k]; }
    if (min) { set('boxSizing', 'border-box'); if (p.w !== null && p.h !== null) { const s = clampSize(p.w, p.h, innerWidth, innerHeight, min); set('width', s.w + 'px'); set('height', s.h + 'px'); } }
    const q = placeWin(x, y, el.offsetWidth, innerWidth, innerHeight);
    for (const [k, v] of [['position', 'fixed'], ['left', q.x + 'px'], ['top', q.y + 'px'], ['right', 'auto'], ['bottom', 'auto'], ['transform', 'none'], ['margin', '0px']]) set(k, v);
    fit(q.y);
  };
  // its own place, or (never moved) back in view only when needed
  const hold = () => {
    if (!w.open || w.drag || el.classList.contains('fw-min')) return;
    if (p.x !== null && p.y !== null) return put(p.x, p.y);
    const r = el.getBoundingClientRect();
    if (opts.pin && !w.orig) return put(r.left, Math.max(0, Math.min(r.top, innerHeight - r.height - 8)));
    if (w.orig || outOfView({ x: r.left, y: r.top, w: r.width }, innerWidth, innerHeight)) put(r.left, r.top);
  };
  w.hold = hold;
  const grip = mk('div', 'fw-grip'); grip.title = 'Drag to size the window'; grip.setAttribute('aria-hidden', 'true');
  // D41: the head carries .fw-hd, the style system's head (ui-skin.css); a re-rendered head gets it again
  const addX = () => { const hd = el.querySelector(head); if (hd) hd.classList.add('fw-hd'); if (!hd || !opts.x || hd.querySelector('.fw-x')) return; const b = mk('button', 'fw-x', '×'); b.type = 'button'; b.title = 'Close (Esc)'; b.setAttribute('aria-label', 'Close'); b.onclick = (e) => { e.stopPropagation(); api.close(); }; hd.append(b); };
  new MutationObserver(addX).observe(el, { childList: true });
  const sync = () => {
    const on = shown();
    if (on && !w.open) { w.open = true; if (window.uiSkin) window.uiSkin(); front(w); if (min && !grip.isConnected) el.append(grip); addX(); hold(); }
    else if (!on && w.open) { w.open = false; restoreOrig(); if (w.z0 !== undefined) { el.style.zIndex = w.z0; w.z0 = undefined; } schedule(syncDim); }
    else if (on) hold();
  };
  new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  // drag at the head, size at the corner: one write per frame
  let next = null;
  const draw = () => { if (!next || !w.drag) return; if (w.drag.kind === 'move') { set('left', next.x + 'px'); set('top', next.y + 'px'); fit(next.y); } else { set('width', next.w + 'px'); set('height', next.h + 'px'); } };
  const begin = (kind, e) => {
    e.preventDefault(); const r = el.getBoundingClientRect(); put(r.left, r.top);
    w.drag = { kind, sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, w: r.width, h: r.height };
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    bodyClass(true, kind === 'move' ? 'fw-moving' : 'fw-sizing');
  };
  el.addEventListener('pointerdown', (e) => {
    front(w); if (e.button !== 0 || w.drag) return;
    const t = e.target; if (!t.closest) return;
    if (min && t.closest('.fw-grip')) return begin('size', e);
    const hd = t.closest(head); if (hd && el.contains(hd) && !t.closest(NO_DRAG)) begin('move', e);
  });
  el.addEventListener('pointermove', (e) => {
    const d = w.drag; if (!d) return; const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    next = d.kind === 'move' ? dragWin(d, dx, dy, d.w, innerWidth, innerHeight) : sizeWin(d, dx, dy, innerWidth, innerHeight, min); schedule(draw);
  });
  const end = () => {
    const d = w.drag; if (!d) return; draw(); w.drag = null; next = null; bodyClass(false, 'fw-moving', 'fw-sizing');
    const r = el.getBoundingClientRect(); p.x = Math.round(r.left); p.y = Math.round(r.top);
    if (d.kind === 'size') { p.w = Math.round(r.width); p.h = Math.round(r.height); }
    save();
  };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
  const api = {
    el, key, place: () => ({ ...p }), isOpen: () => w.open, front: () => front(w),
    reset: () => { Object.assign(p, readWin(null)); save(); restoreOrig(); if (w.bubble) api.restore(); if (w.open) { w.open = false; sync(); } },
    minimise: () => { if (!w.bubble) return; el.classList.add('fw-min'); w.bubble.hidden = false; p.min = true; save(); schedule(syncDim); },
    restore: () => { el.classList.remove('fw-min'); if (w.bubble) w.bubble.hidden = true; if (p.min) { p.min = false; save(); } front(w); schedule(hold); },
    close: () => { if (opts.close) opts.close(); else api.minimise(); },
  };
  if (opts.minimise) {
    const b = mk('button', 'fw-bubble', opts.minimise.html || ''), lb = (opts.minimise.label || 'Window') + ': bring back'; b.type = 'button'; b.hidden = true; b.title = lb; b.setAttribute('aria-label', lb);
    b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.onclick = (e) => { e.stopPropagation(); api.restore(); };
    document.body.appendChild(b); w.bubble = b; if (p.min) api.minimise();
  }
  w.api = el._fw = api;
  sync();
  return api;
}

// fn(el) once the element exists (within a minute)
export function whenEl(sel, fn) {
  const el = document.querySelector(sel); if (el) return fn(el);
  const mo = new MutationObserver(() => { const e = document.querySelector(sel); if (e) { mo.disconnect(); fn(e); } });
  mo.observe(document.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 60000);
}

let keepOut = 'dialog';   // pointer-downs in these leave the windows open (a card, a tour, the draft page)
if (typeof window !== 'undefined') {
  addEventListener('resize', () => schedule(() => { for (const w of wins) if (w.open) w.hold(); }));
  // D36: a pointer-down outside a window closes it, also one in another window; a drag that starts inside does not.
  // Only windows with a close (all of the editor's); one that can only minimise stays
  addEventListener('pointerdown', (e) => {
    const t = e.target; if (!t || !t.closest || t.closest(keepOut) || t.closest('.sc-menu') /* D126: a scene card's menu hangs on <body>, it belongs to its window */) return;
    for (const w of openWindows()) if (w.opts.close && !w.el.classList.contains('fw-min') && !w.el.contains(t) && !(w.opts.opener && t.closest(w.opts.opener))) w.api.close();
  }, true);
  // Esc closes the window it was pressed in, else the front one; fields, menus, tours, dialogs keep theirs
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    const t = e.target && e.target.closest ? e.target : null;
    if ((t && t.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[data-esc-own],.pop.open:not(.fw)')) || escGuard() || document.querySelector('[data-esc-own].open')) return;
    const list = openWindows().filter((w) => !w.el.classList.contains('fw-min')), w = (t && list.find((x) => x.el.contains(t))) || list[list.length - 1];
    if (!w || !(w.opts.close || w.bubble)) return;
    e.preventDefault(); e.stopImmediatePropagation(); w.api.close();
  }, true);
}

// --- the editor (D23 to D25, D32)
const MIN = { views: 360, viewsH: 220, main: 320, mainH: 160, side: 260, sideH: 120, slot: 90, lib: 160, libMax: 480, tl: 110, insp: 240, inspMax: 560 };
const INSP_DEF = 320, MODAL = ['#tour', '#draft', '#wl', '#libM', '#keyDlg', '#exMenu'];
const LANE_NAME = { btrk: 'Original camera', ctrk: 'Shots', ktrk: 'Camera keys', ptrk: 'Camera pace', strk: 'Speed', ttrk: 'Tracking', ntrk: 'Camera fixes', qtrk: 'What happens', vtrk: 'Camera description', gtrk: 'Speed graph' };
let selfResize = false;

// The editor's splits, lanes, windows and View menu items; setLib folds the scene panel. Also window.FW (tests).
export function mountLayout({ setLib } = {}) {
  const q = (s) => document.querySelector(s), [ed, mid, views, side, slot1, slot2, insp, tl, lib] = ['#ed', '#mid', '#views', '#side', '#slot1', '#slot2', '#insp', '#tl', '#shLib'].map(q);
  if (!ed || !mid || !views || !side || !slot1 || !slot2 || !tl || q('#fwSplitTl')) return null;
  addCss();
  const E = () => window.ED || {};
  let L = readLayout(load(LAYOUT_KEY)), inspNext = null;
  const save = () => { store(LAYOUT_KEY, JSON.stringify(L)); markLanes(); }, splits = [];
  const preset = () => ['focus', 'player', 'sbs'].find((c) => views.classList.contains(c)) || 'editor';
  const isRow = (b) => getComputedStyle(b).flexDirection.startsWith('row');
  const len = (e, across) => { const r = e.getBoundingClientRect(); return across ? r.width : r.height; };
  const pct = (f) => (f * 100).toFixed(2) + '%', put = (s, k, v) => { if (s[k] !== v) s[k] = v; };
  const takeInsp = () => { if (inspNext !== null && E().setInspW) { E().setInspW(inspNext); inspNext = null; } };
  // every stored size on the page, then upstream's onResize (3D, plan, ruler, graph)
  const apply = () => {
    const pr = preset(), sr = isRow(views), sf = L.side[pr], kf = L.slot[pr], th = L.tl ? Math.round(Math.min(L.tl, Math.max(MIN.tl, innerHeight - 300))) : null;
    if (lib) { put(lib.style, 'width', L.lib ? Math.round(Math.min(L.lib, Math.max(MIN.lib, innerWidth * 0.4))) + 'px' : ''); put(lib.style, 'boxSizing', L.lib ? 'border-box' : ''); }
    put(side.style, 'width', sf && sr ? pct(sf) : ''); put(side.style, 'height', sf && !sr ? pct(sf) : '');
    put(slot1.style, 'flex', kf ? '0 0 ' + pct(kf) : ''); put(slot1.style, 'aspectRatio', kf ? 'auto' : '');
    for (const [k, v] of [['flex', '1 1 0px'], ['height', 'auto'], ['minHeight', '0px'], ['minWidth', '0px']]) put(slot2.style, k, kf ? v : '');
    put(tl.style, 'height', th ? th + 'px' : ''); if (tl.classList.contains('fw-sized') !== !!th) tl.classList.toggle('fw-sized', !!th);
    for (const id in LANES) { const e = document.getElementById(id); if (e) put(e.style, 'height', L.lanes[id] ? L.lanes[id] + 'px' : ''); }
    takeInsp();
    if (E().onResize) E().onResize(); else { selfResize = true; dispatchEvent(new Event('resize')); selfResize = false; }
  };
  const split = (where, o) => { const h = makeSplit({ apply, commit: save, ...o }); where(h); splits.push(h); return h; };
  const share = (k, box, across) => (v) => { const t = len(box, across()); if (t > 0) L[k][preset()] = Math.round(v / t * 10000) / 10000; };
  if (lib) split((h) => lib.after(h), { id: 'fwSplitLib', label: 'Scene panel width', orient: 'vertical', sign: 1, now: () => len(lib, true),
    range: () => ({ lo: MIN.lib, hi: Math.min(MIN.libMax, len(lib, true) + len(views, true) - MIN.views) }), set: (v) => { L.lib = v; }, reset: () => { L.lib = null; } });
  // the inspector width is upstream's S.inspW
  if (insp) split((h) => insp.before(h), { id: 'fwSplitInsp', label: 'Right-hand panel width', orient: 'vertical', sign: -1, now: () => len(insp, true),
    range: () => ({ lo: MIN.insp, hi: Math.min(MIN.inspMax, len(insp, true) + len(views, true) - MIN.views) }),
    set: (v) => { inspNext = v; }, reset: () => { inspNext = INSP_DEF; }, commit: () => { takeInsp(); if (E().saveView) E().saveView(); } });
  // big view | right column (below in Focus)
  split((h) => side.before(h), { id: 'fwSplitSide', label: 'Right view column size', orient: () => (isRow(views) ? 'vertical' : 'horizontal'), sign: -1,
    now: () => len(side, isRow(views)), range: () => { const r = isRow(views); return { lo: r ? MIN.side : MIN.sideH, hi: len(views, r) - (r ? MIN.main : MIN.mainH) }; },
    set: share('side', views, () => isRow(views)), reset: () => { L.side[preset()] = null; } });
  split((h) => slot2.before(h), { id: 'fwSplitSlot', label: 'Split between the small views', orient: () => (isRow(side) ? 'vertical' : 'horizontal'), sign: 1,
    now: () => len(slot1, isRow(side)), range: () => ({ lo: MIN.slot, hi: len(side, isRow(side)) - MIN.slot }),
    set: share('slot', side, () => isRow(side)), reset: () => { L.slot[preset()] = null; } });
  split((h) => mid.after(h), { id: 'fwSplitTl', label: 'Timeline height', orient: 'horizontal', sign: -1, now: () => len(tl, false),
    range: () => ({ lo: MIN.tl, hi: len(tl, false) + len(mid, false) - MIN.viewsH }), set: (v) => { L.tl = v; }, reset: () => { L.tl = null; } });
  // D32: each lane's height at its head's lower edge, as in Resolve
  for (const id in LANES) {
    const lane = document.getElementById(id), headEl = lane && lane.previousElementSibling; if (!headEl) continue;
    const [, lo, hi] = LANES[id], h = split((x) => headEl.append(x), { id: 'fwLane-' + id, label: LANE_NAME[id] + ' lane height', orient: 'horizontal', sign: 1,
      now: () => L.lanes[id] || lane.offsetHeight, range: () => ({ lo, hi }), set: (v) => { L.lanes[id] = v; }, reset: () => { delete L.lanes[id]; } });
    h.classList.add('fw-lane');
  }
  // a layout preset brings its own sizes
  new MutationObserver(() => { apply(); for (const h of splits) h.refresh(); }).observe(views, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', () => { if ((L.lib || L.tl) && !selfResize) schedule(apply); });
  apply();

  // floating windows (D25): they open where they did until moved
  const help = q('#help'), head = (box, html) => { if (!box.querySelector(':scope > .fw-head')) box.prepend(mk('div', 'fw-head', html)); return box.firstElementChild; };
  if (help) {
    if (help.parentElement !== document.body) document.body.appendChild(help);
    const x = help.querySelector(':scope > .hx'), hd = head(help, '<b>Shortcuts</b>'); if (x) hd.append(x);
    makeFloating(help, 'help', { head: '#help > .fw-head', fit: true, opener: '#bHelp', close: () => E().toggleHelp && E().toggleHelp(false) });
  }
  const tein = () => window.TEINUI && window.TEINUI.close();
  whenEl('#npop', (el) => makeFloating(el, 'note', { head: '#npop > .r:first-child', fit: true, x: true, opener: '#bNote', close: () => window.NT && window.NT.close && window.NT.close() }));
  whenEl('#apanel', (el) => makeFloating(el, 'assist', { head: '#apanel .ph', fit: true, close: () => { el.style.display = 'none'; } }));
  whenEl('#tnKeyPanel', (el) => makeFloating(el, 'tein-connect', { head: '#tnKeyPanel .hd', fit: true, opener: '#tnConnect', close: tein }));
  whenEl('#tnSetPanel', (el) => makeFloating(el, 'tein-settings', { head: '#tnSetPanel .hd', fit: true, opener: '#tnGear', close: tein }));
  // D36: Camera moves floats too (moves.js is upstream's; its × closes it)
  whenEl('#mvP', (el) => makeFloating(el, 'moves', { head: '#mvP .hd', fit: true, opener: '#bMoves', close: () => { const x = el.querySelector('[data-a=close]'); if (x) x.click(); } }));
  const popOf = (t) => t.parentElement && t.parentElement.querySelector(':scope > .pop');
  whenEl('#ddSpeed', (t) => {
    const pop = popOf(t); if (!pop) return; pop.id = pop.id || 'spPop';
    head(pop, '<b>Speed / timing</b><button type="button" class="fw-x" title="Close (Esc)" aria-label="Close">×</button>');
    makeFloating(pop, 'speed', { head: '#' + pop.id + ' > .fw-head', pin: true, opener: '#ddSpeed', close: () => E().closePops && E().closePops() });
  });
  const cm = q('#menu'); if (cm) cm.classList.add('w-menu');   // the context menu is a menu of the style system (D41)
  const showing = (s) => { const e = q(s); if (!e || !e.getClientRects().length) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
  guardEsc(() => MODAL.some(showing)); keepOut = 'dialog,' + MODAL.filter((s) => s !== '#exMenu').join(',');

  // View · All lanes (D32) and Reset layout (splits, lanes, panels, window places)
  const setLanes = (f) => { L.lanes = {}; if (f !== 1) for (const id in LANES) L.lanes[id] = laneSize(id, f); save(); apply(); for (const h of splits) h.refresh(); };
  function markLanes() { for (const b of document.querySelectorAll('#fwLanes button')) { const f = LANE_SIZES[b.dataset.lanes], on = Object.keys(LANES).every((id) => (L.lanes[id] || LANES[id][0]) === laneSize(id, f)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  const reset = () => {
    L = readLayout(null); store(LAYOUT_KEY, null); inspNext = INSP_DEF;
    if (E().setInsp && E().S && !E().S.insp) E().setInsp(true, true);
    if (setLib) setLib(true);
    for (const w of wins) w.api.reset();
    apply(); if (E().saveView) E().saveView(); for (const h of splits) h.refresh(); markLanes();
    if (E().toast) E().toast('Layout reset: panels, timeline, lanes and windows are back where they started');
  };
  whenEl('#ddView', (t) => {
    const pop = popOf(t); if (!pop || pop.querySelector('#bResetLayout')) return;
    const row = mk('div', 'row seg3'); row.id = 'fwLanes'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'All lanes');
    for (const k of Object.keys(LANE_SIZES)) { const b = mk('button', '', k[0].toUpperCase() + k.slice(1)); b.type = 'button'; b.id = 'bLanes' + k[0].toUpperCase(); b.dataset.lanes = k; b.dataset.keep = '1'; b.title = 'All lanes ' + k + ' (drag a lane at the lower edge of its name for its own height)'; b.onclick = () => setLanes(LANE_SIZES[k]); row.append(b); }
    const b = mk('button', '', (E().ico ? E().ico('undo') : '') + 'Reset layout'); b.type = 'button'; b.id = 'bResetLayout'; b.onclick = reset;
    b.title = 'Reset layout: panel widths, timeline height, lanes, scene panel and window places back to the start'; pop.append(mk('div', 'cap', 'All lanes'), row, mk('div', 'cap', 'Layout'), b); markLanes();
  });
  return (window.FW = { reset, stats, layout: () => JSON.parse(JSON.stringify(L)), windows: () => wins.map((w) => ({ key: w.key, open: w.open, place: { ...w.place } })), lanes: setLanes });
}
