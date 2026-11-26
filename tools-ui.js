// Two rows built from upstream's nodes (fork file, D19, D33, D57): the tool row above the timeline (camera, keys, Clean up,
// transport, the time readout, timing, notes, Lucia) and the page bar's tools (Camera aids, View). Groups are tinted in their
// lane colour. It moves upstream's nodes (ids and handlers stay). Short of width, a row first gets compact (-1 to -5), then
// items go into its own More in FOLD order. Editor only (ADR 0005).
const BADGE = { bRot: 'E', bMove: 'W', bKey: 'K', bAuto: 'A', bDelK: 'Del' };
// Auto-key and Animate (a drag keys the playhead) are two states: both keep their word
const WORDS = new Set(['bAuto', 'bAnimate']);
const TITLES = { bMove: 'Move the camera along the axes (W)', bRot: 'Rotate the camera (E)' };   // D60: both act on the camera
const CAM_HD = '<svg viewBox="0 0 20 16" width="18" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="4" width="10" height="8" rx="1.5"/><path d="M11.5 7l3.5-2v6l-3.5-2"/><path d="M17 14.5V9.5M17 14.5h-3.5M17 14.5l2-1.6" stroke-width="1.3"/></svg>';
// tool row (D33, D58 to D60): [key, name, items, head]
const GROUPS = [['tf', 'Camera', ['bMove', 'bRot'], CAM_HD], ['keys', 'Keys', ['tsPrevK', 'tsKeyDot', 'tsNextK', 'bKey', 'bAuto', 'bAnimate', 'bDelK', 'tsAuto']],
  ['clean', 'Clean up keys', ['bSmooth', 'bSimplify']], ['tp', 'Transport', ['bStart', 'bB1', 'bPlay', 'bF1']], ['info', 'Time', ['tm']],
  ['time', 'Timing', ['dd:ddSpeed']], ['notes', 'Notes', ['bNote', 'bFix']], ['lu', 'Lucia', ['bAssist']]];
// compact steps only (shell.css): Play, the keys, + Note and Clean up never fold (D57); Timing and Lucia last, as a fallback
const FOLD = ['-1', '-2', '-3', '-4', '-5', 'bAssist', 'dd:ddSpeed'];
// page bar (D57, D65 to D69): two tinted blocks, CAMERA AIDS (camera colour) and VIEW (blue-grey, display only), then Fit 30 s
// and the length as plain information (no label, no tint). Every item an icon and a short word while the width allows; the
// full name and key stay in the tooltip. No More (D69): -1 drops the words of the rarely used, -2 every word in Camera aids,
// -3 the words in View, -4 the group labels, -5 the short readout, -6 tighter gaps. Nothing ever leaves the bar.
const BAR = [['aids', 'Camera aids', ['bSplit', 'bZoom', 'bZoomReset', 'bMoves', 'bTrack', 'iLook', 'iLevel', 'iReset', 'bFrame']], ['view', 'View', ['.zgrp', 'bSpace', 'bSimple']],
  ['take', null, ['cFit', 'cFitS', 'len', 'pbLenS']]];
const SHORT = { bSplit: 'Split', bZoom: 'Zoom in', bZoomReset: 'Reset framing', bMoves: 'Moves', bTrack: 'Track', iLook: 'Look at', iLevel: 'Level', iReset: 'Reset camera', bFrame: 'Frame' };
const BAR_ICON = { bSimple: 'layers' };
// D68: the two resets had the same arrow. Reset framing: a frame's corners with a return arrow; Reset camera: a camera with one
const svg16 = (tag, p) => `<svg class="ico" data-ico="${tag}" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const OWN_ICON = { bZoomReset: svg16('reset-framing', '<path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11"/><path d="M10.6 9.4A3 3 0 1 1 10 6.2"/><path d="M10.6 4.2v2.3H8.3"/>'),
  iReset: svg16('reset-camera', '<rect x="1.5" y="5.5" width="8.5" height="7" rx="1.2"/><path d="M10 8l3.5-2v6L10 10"/><path d="M3.5 3.2A4 4 0 0 1 9.4 2.4"/><path d="M9.6.6v2h-2"/>') };
const TIPS = { bSpace: "Local axes or World axes: the gizmo moves along the camera's own axes or the world's", bSimple: 'Simple view or Show everything: Simple shows shots and cuts, camera keys, speed and follow only; Show everything adds every layer, the speed graph and the camera-speed line',
  bZoomReset: 'Reset framing: put the shot under the playhead back to its original framing', iReset: 'Reset camera: back to the original camera here (0)', iLevel: 'Level: no roll, no tilt',
  bZoom: "Zoom in: press this, drag a box on the picture, and the shot zooms into that box (like CapCut's crop). Split first (C) to zoom only part of a shot" };
const BAR_FOLD = ['-1', '-2', '-3', '-4', '-5', '-6'];
const SLACK = 30;   // room for the tracking chip's dot
const TICK_MS = 250;   // state read four times a second, written on a change

const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const ED = () => window.ED || {};

function decorate(b) {
  if (!b || b.dataset.ts) return; b.dataset.ts = '1';
  b.addEventListener('click', () => setTimeout(() => b.blur(), 0));
  if (TITLES[b.id]) b.title = TITLES[b.id];
  if (!WORDS.has(b.id)) {   // icon only; the name in the tooltip and in More
    const sv = b.querySelector('.ico'), kb = b.querySelector('kbd'); if (!b.title) b.title = b.textContent.trim();
    b.textContent = ''; if (sv) b.append(sv); if (kb) b.append(kb); b.classList.add('io');
  }
  b.dataset.name = (b.title || '').split(/ \(|\. |: /)[0];
  if (b.id === 'bAuto') { const sv = b.querySelector('.ico'); if (sv) sv.remove(); b.prepend(mk('i', 'ts-rec')); b.firstChild.setAttribute('aria-hidden', 'true'); }
  if (b.id === 'bAnimate' && !/^Animate/.test(b.title)) b.title = 'Animate. ' + b.title;
  const k = BADGE[b.id];
  if (k) { let kb = b.querySelector('kbd'); if (!kb) { kb = mk('kbd'); b.append(kb); } kb.className = 'ts-k'; kb.textContent = k; kb.setAttribute('aria-hidden', 'true'); }
}
// page bar: an icon and a short word; again when upstream rewrites the button (Local axes / World axes, Simple view / Show everything)
function wordify(b) {
  if (!b || b.tagName !== 'BUTTON') return;
  const bare = [...b.childNodes].filter((n) => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && n.tagName === 'KBD'));
  if (b.dataset.pb && !bare.length && b.querySelector('.pb-w')) return;
  if (!b.dataset.pb) { b.dataset.pb = '1'; b.addEventListener('click', () => setTimeout(() => b.blur(), 0)); if (TIPS[b.id]) b.title = TIPS[b.id]; if (!b.title) b.title = b.textContent.trim(); }
  const word = SHORT[b.id] || bare.filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim() || (b.querySelector('.pb-w') || {}).textContent || b.title;
  for (const n of bare) n.remove(); const old = b.querySelector('.pb-w'); if (old) old.remove(); b.classList.remove('io');
  if (OWN_ICON[b.id]) { if (!b.querySelector('svg[data-ico]')) { const o = b.querySelector('svg'); if (o) o.remove(); b.insertAdjacentHTML('afterbegin', OWN_ICON[b.id]); } }
  else if (!b.querySelector('svg') && BAR_ICON[b.id] && ED().ico) b.insertAdjacentHTML('afterbegin', ED().ico(BAR_ICON[b.id]));
  b.append(mk('span', 'pb-w', word)); b.lastChild.textContent = word; b.dataset.name = word;
}

// One row in `box`: groups with optional heads, then its own More (none when `more` is null: the page bar, D69). `fits()` may add
// a condition; `prep(node, key)` dresses a node.
function row({ box, groups, fold, own = {}, prep, c, more: cfg = null, cumulative = false, fits: extra = () => true, tail = [] }) {
  const gs = {}; for (const [key, label, , head] of groups) { const g = mk('span', 'tg tg-' + key); g.dataset.g = key; g.setAttribute('role', 'group'); if (label) g.setAttribute('aria-label', label);
    if (head) g.append(mk('span', 'tg-hd', head)); else if (c === 'pb-c' && label) { const l = mk('span', 'pb-lbl', label); l.setAttribute('aria-hidden', 'true'); g.append(l); } gs[key] = g; }
  let more = null, mb = null, mp = mk('div');
  if (cfg) { const { id, title, up = false } = cfg; more = mk('div', 'dd ' + (c === 'pb-c' ? 'pb-more' : 'ts-more')); mb = mk('button', 'ddt', 'More<span class="car">' + (up ? '▴' : '▾') + '</span>'); mp = mk('div', 'pop r' + (up ? ' up' : ''));
    mb.id = id; mb.type = 'button'; mb.title = title; mb.setAttribute('aria-haspopup', 'true'); mb.setAttribute('aria-expanded', 'false');
    mb.onclick = (e) => { e.stopPropagation(); const o = mp.classList.contains('open'); if (ED().closePops) ED().closePops(true); mp.classList.toggle('open', !o); };
    for (const ev of ['pointerdown', 'contextmenu']) mp.addEventListener(ev, (e) => e.stopPropagation());
    mp.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.dataset.keep && ED().closePops) ED().closePops(); });
    more.append(mb, mp); }
  const ed = document.getElementById('ed'), tr = document.getElementById('tr'), folded = new Set(), byId = (x) => document.getElementById(x);
  const node = (name) => { if (own[name]) return own[name]; if (name[0] === '.') return ed.querySelector(name);
    const e = byId(name.replace('dd:', '')); return !e ? null : e.tagName === 'INPUT' ? e.closest('label') : name.startsWith('dd:') ? e.parentElement : e; };
  let queued = false;
  const arrange = () => {   // moves only what is out of place
    queued = false; const inMore = [];
    for (const [key, , names] of groups) {
      const g = gs[key]; let i = g.firstChild && g.firstChild.matches('.tg-hd, .pb-lbl') ? 1 : 0;
      for (const name of names) {
        const n = node(name); if (!n) continue;
        if (prep) prep(n, key, name);
        if (folded.has(name)) { inMore.push(n); continue; }
        if (g.children[i] !== n) g.insertBefore(n, g.children[i] || null); i++;
      }
      const empty = ![...g.children].some((x) => x !== own.tsAuto && !x.hidden && !x.matches('.tg-hd, .pb-lbl')); if (g.hidden !== empty) g.hidden = empty;
    }
    const order = (b, list) => list.forEach((n, i) => { if (b.children[i] !== n) b.insertBefore(n, b.children[i] || null); });
    order(mp, inMore); order(box, [...Object.values(gs), ...tail, ...(more ? [more] : [])]);
    if (more && more.hidden !== !mp.children.length) more.hidden = !mp.children.length;
  };
  // fit (on a change of size, never per frame): fold until the row fits, then take back what still fits, the last first
  const step = (s, on) => { if (s[0] === '-') box.classList.toggle(c + s[1], on); else { if (on) folded.add(s); else folded.delete(s); arrange(); } };
  const ok = () => box.scrollWidth <= box.clientWidth && extra();
  const fit = () => {
    fq = 0; folded.clear(); for (let i = 1; i <= 9; i++) box.classList.remove(c + i); arrange();
    const done = []; for (const s of fold) { if (ok()) break; if (s[0] === '-' || (more && node(s))) { step(s, true); done.push(s); } }
    if (!cumulative) for (const s of done.reverse()) { step(s, false); if (!ok()) step(s, true); }   // the page bar keeps its order: words before the readout (D69)
    if (!mp.children.length) mp.classList.remove('open');
    mo.takeRecords();
  };
  let fq = 0; const refit = () => { if (!fq) fq = requestAnimationFrame(fit); };
  const mo = new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(arrange); } refit(); });
  // upstream adds some buttons a moment later
  for (const n of [box, tr, ...Object.values(gs)].filter(Boolean)) mo.observe(n, { childList: true });
  const ro = new ResizeObserver(refit); for (const n of [box, ...Object.values(gs)]) ro.observe(n);
  arrange(); fit();
  return { mp, mb, refit };
}

// builds the tool row once above the timeline; null when there is no editor or it exists
export function mountTools() {
  const ed = document.getElementById('ed'), tl = document.getElementById('tl'), tr = document.getElementById('tr');
  if (!ed || !tl || !tr || document.getElementById('toolStrip')) return null;
  const ico = (n) => (ED().ico ? ED().ico(n) : '');
  const strip = mk('div'); strip.id = 'toolStrip'; strip.setAttribute('role', 'toolbar'); strip.setAttribute('aria-label', 'Camera tools and transport');
  const arrow = (id, icon, title, target) => { const b = mk('button', 'io', ico(icon)); b.type = 'button'; b.id = id; b.title = title;
    b.onclick = (e) => { e.stopPropagation(); const t = document.getElementById(target); if (t) t.click(); b.blur(); }; return b; };
  const own = { tsPrevK: arrow('tsPrevK', 'prevK', 'Previous key ([)', 'bPrevK'), tsNextK: arrow('tsNextK', 'nextK', 'Next key (])', 'bNextK'), tsKeyDot: mk('span'),
    tsAuto: mk('span', 'ts-sr'), tsTrack: mk('span', 'ts-chip', '<i aria-hidden="true"></i><span>Tracking overrides keys here</span>'), tsChips: mk('span') };
  own.tsKeyDot.id = 'tsKeyDot'; own.tsKeyDot.setAttribute('role', 'img');
  own.tsAuto.id = 'tsAuto'; own.tsAuto.setAttribute('role', 'status');   // D33: one auto-key control; this only tells screen readers
  own.tsTrack.id = 'tsTrack'; own.tsTrack.setAttribute('role', 'status'); own.tsTrack.hidden = true; own.tsChips.id = 'tsChips'; own.tsChips.append(own.tsTrack);
  // Clean up's two items as buttons (D33); its menu button keeps its id in the hidden #tr
  const cu = document.querySelectorAll('#ddKeys ~ .pop button'); if (cu[1]) { cu[0].id = 'bSmooth'; cu[1].id = 'bSimplify';
    for (const b of cu) for (const t of b.childNodes) if (t.nodeType === 3) t.textContent = t.textContent.replace(/…\s*$/, ''); }   // upstream's menu "…" read as cut off on a button
  const ddKeys = document.getElementById('ddKeys'); if (ddKeys && ddKeys.parentElement.classList.contains('dd')) tr.append(ddKeys.parentElement);
  const gap = mk('span', 'ts-gap'); gap.setAttribute('aria-hidden', 'true');
  ed.insertBefore(strip, tl);
  const { mp, mb } = row({ box: strip, groups: GROUPS, fold: FOLD, own, c: 'ts-c', tail: [gap, own.tsChips],
    prep: (n, key) => { if (n.tagName === 'BUTTON' && !own[n.id] && /^(tf|keys)$/.test(key)) decorate(n); },
    more: { id: 'tsMore', title: 'More tools: the ones that do not fit in this row' },
    fits: () => gap.offsetWidth + (own.tsTrack.hidden ? 0 : own.tsTrack.offsetWidth - 22) >= 8 + SLACK });

  const auto = own.tsAuto, track = own.tsTrack, dot = own.tsKeyDot, last = {}, byId = (x) => document.getElementById(x);
  const TOGGLES = ['bRot', 'bMove', 'bAuto', 'bAnimate', 'bTrack'];
  let failed = false;
  const tick = () => { try { step(); } catch (e) { if (!failed) console.error('tool row: state update failed', e); failed = true; } };
  const step = () => {
    for (const x of TOGGLES) { const b = byId(x); if (!b) continue; const v = String(b.classList.contains('on')); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); }
    { const v = String(mp.classList.contains('open')); if (mb.getAttribute('aria-expanded') !== v) mb.setAttribute('aria-expanded', v); }
    const E = ED(); if (!E.S) return;
    const a = !!E.S.autoKey; if (a !== last.a) { last.a = a; auto.textContent = 'Auto-key ' + (a ? 'on' : 'off'); auto.classList.toggle('on', a); auto.title = a ? 'Auto-key is on: a change to the camera is written at once (A)' : 'Auto-key is off: press Set key (K) to keep a pose (A)'; }
    const tr2 = !!(E.trackNow && E.trackNow()); if (tr2 !== last.tr) { last.tr = tr2; track.hidden = !tr2; track.title = 'Tracking overrides keys here: a tracking block covers the playhead and aims the camera, whatever the keys say'; }
    const k = !!(E.keyHere && E.keyHere()); if (k !== last.k) { last.k = k; dot.classList.toggle('on', k); const t = k ? 'A camera key sits at the playhead' : 'No camera key at the playhead'; dot.setAttribute('aria-label', t); dot.title = t + '. [ and ] jump between keys'; }
  };
  tick(); setInterval(tick, TICK_MS);
  return strip;
}

// the page bar's tools (D57): Camera aids and View after Scene, labelled; its own More opens upwards. `bar` is #shPages.
export function mountBar(bar) {
  if (!bar || document.getElementById('pbTools')) return null;
  const box = mk('div'); box.id = 'pbTools'; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Camera aids and view');
  bar.append(box);
  const words = [], lenS = mk('span', 'pb-len'); lenS.id = 'pbLenS'; lenS.setAttribute('aria-hidden', 'true');   // D69: the readout's short form
  const { refit } = row({ box, groups: BAR, fold: BAR_FOLD, c: 'pb-c', cumulative: true, own: { pbLenS: lenS },
    // upstream rewrites some buttons (Simple view / Show everything): dress them again before the next paint, no icon flicker
    prep: (n) => { if (n.tagName === 'BUTTON' && !n.dataset.pb) { wordify(n); words.push(n); new MutationObserver(() => wordify(n)).observe(n, { childList: true }); } } });
  // upstream rewrites Local axes and Simple view on a click and the length on every change: words and short form follow, no
  // refit unless a width changed
  let last = '';
  setInterval(() => { for (const b of words) { const w = b.offsetWidth; wordify(b); if (b.offsetWidth !== w) refit(); }
    const len = document.getElementById('len'), t = len ? len.textContent : ''; if (t === last) return; last = t;
    const m = /length ([\d.]+ s) · base speed ([\d.]+x)/.exec(t), tip = m ? `Take length ${m[1]}, base speed ${m[2]}. Fit keeps the take at its chosen length` : t;
    const w = lenS.offsetWidth; lenS.textContent = m ? m[1] + ' · ' + m[2] : t; lenS.title = tip; if (len) len.title = tip; if (lenS.offsetWidth !== w) refit(); }, TICK_MS);
  return box;
}
