// Resolve shell (fork file, ADR 0004): header, tool row, page bar, scene panel. It moves nodes others built and calls what
// exists (window.ED, buttons by id), so ids and handlers stay. Editor only (ADR 0005); waits for shell.css (first paint).
import { stateHTML } from './state-ui.js';
import { mountTools, mountBar } from './tools-ui.js';
import { mountLayout } from './windows-ui.js';
import { shortList, openScenesDialog, COLORS, thumbHTML } from './scenes-ui.js';   // fork (D126): the panel shows a short list, the whole collection opens as a grid (Shift+S)
const ROOT = new URL('./', import.meta.url);
const BR = (typeof window !== 'undefined' && window.BRIDGE_URL) || 'http://127.0.0.1:5812';
const LIB_KEY = 's3dbe-shell-lib', LABELS_KEY = 's3dbe-pages-labels';
const CSS_V = '14';   // bump with shell.css
const SYNC_MS = 250;   // the header's buttons follow keys and Settings

// D65: no page buttons any more. Scene left the page bar for the header's Scenes block (D70), key S and the edge tab stay;
// the page bar holds only its tools (Camera aids, View, the take, tools-ui.js D57) between the version and the credit
// D70: the header's block, its icons drawn as panels (scene list left, inspector right) and a grid (the gallery)
const BLOCK = {
  bScenes: ['Scenes', 'Scenes: show or hide the scene panel, your projects (S)', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 2.5v11M3.2 5.5h1.2M3.2 8h1.2M3.2 10.5h1.2"/>'],
  bCast: ['Cast', 'Cast: who the pills and grey shapes are, what each person wears', '<circle cx="5.5" cy="5" r="2.2"/><path d="M1.6 13.5c.3-2.7 1.8-4.2 3.9-4.2s3.6 1.5 3.9 4.2M10.6 3a2.1 2.1 0 0 1 0 4.1M12 9.6c1.4.6 2.2 1.9 2.4 3.9"/>'],
  bGens: ['Generations', 'Generations: open the gallery page with every video you generated', '<rect x="1.5" y="2.5" width="5.5" height="4.5"/><rect x="9" y="2.5" width="5.5" height="4.5"/><rect x="1.5" y="9" width="5.5" height="4.5"/><rect x="9" y="9" width="5.5" height="4.5"/>'],
  bInsp: ['Inspector', 'Inspector: show or hide the right-hand panel (I)', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M10 2.5v11M11.6 5.5h1.2M11.6 8h1.2M11.6 10.5h1.2"/>'] };
// upstream's #sLayout as buttons (D17); every layout keeps the chosen main view (D62)
const LAYOUTS = [
  ['editor', 'Editor', 'the main view big, the other two beside it', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M10 2.5v11M10 8h4.5"/>'],
  ['focus', 'Focus', 'the main view big, the other two below it', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 10h13M8 10v3.5"/>'],
  ['player', 'Player', 'the main view alone', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6.5 5.7v4.6L10.3 8z" fill="currentColor"/>'],
  ['sbs', 'Side by side', 'the main view and a second view side by side', '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M8 2.5v11"/>'],
];
const VIEW_OF = { bL3d: '3d', bLplan: 'plan', bLcam: 'cam' };   // D61: their colours are the view badges' (theme.css --v-*)
const FILE_ICO = '<svg class="ico" data-file viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 1.5h5.5L13 5v9.5H4z"/><path d="M9.5 1.5V5H13M6.5 8.5h4M6.5 11h4"/></svg>';
const svg16 = (p, tag) => `<svg class="ico"${tag ? ` data-ico="${tag}"` : ''} viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
const isBuilt = (p) => p.scene !== 'own' || p.built === true;
const readFlag = (k) => { try { return localStorage.getItem(k) !== '0'; } catch (e) { return true; } };
const saveFlag = (k, on) => { try { localStorage.setItem(k, on ? '1' : '0'); } catch (e) {} };
const ED = () => window.ED || {};

if (typeof document !== 'undefined' && !document.querySelector('link[data-shell-css]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.shellCss = '1'; l.href = new URL('shell.css?v=' + CSS_V, ROOT).href;
  await new Promise((ok) => { l.onload = l.onerror = ok; setTimeout(ok, 800); document.head.appendChild(l); });
}

function currentId() { return new URLSearchParams(location.search).get('project') || 'street-pov'; }

// opens another project: save first, then the start screen's URL
export function openProject(p) {
  try { if (window.__putNow) window.__putNow(); } catch (e) {}
  try { localStorage.setItem('pov-last-project', JSON.stringify({ id: p.id, name: p.name })); } catch (e) {}
  const page = new URL(p.page || 'index.html', ROOT);
  location.href = page.pathname + '?editor=1&project=' + encodeURIComponent(p.id);
}

// --- header in one row (D17, AK19 to AK22)
// Items mount into #tb at their own times; one ordered list places them, again when one arrives late. Export blockout sits
// left of Generate in one group (D56); the stash keeps ids that have no place in the header.
let head = null;
function mountHeader() {
  const tb = document.getElementById('tb'); if (!tb || tb.dataset.arranged) return;
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const sepL = mk('span', 'tb-sep'), sepR = mk('span', 'tb-sep'), gapL = mk('span', 'tb-gap'), gapR = mk('span', 'tb-gap');
  for (const s of [sepL, sepR, gapL, gapR]) s.setAttribute('aria-hidden', 'true');
  const stash = mk('span'); stash.id = 'tbStash'; stash.hidden = true;
  const seg = mk('span', 'tb-seg tb-views'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Main view');
  for (const id of ['bL3d', 'bLplan', 'bLcam']) { const b = document.getElementById(id); if (b) { b.dataset.v = VIEW_OF[id]; seg.append(b); } }
  const layL = mk('span', 'tb-lbl'); layL.textContent = 'Layout'; layL.setAttribute('aria-hidden', 'true');   // D61: a small muted label
  const gen = mk('span', 'tb-gen'); gen.setAttribute('role', 'group'); gen.setAttribute('aria-label', 'Export and generate');
  // D70: Scenes | Generations | Inspector, each an icon and a word; Scenes is new, the other two are upstream's (ids, handlers kept)
  const scn = mk('span', 'tb-scn'); scn.setAttribute('role', 'group'); scn.setAttribute('aria-label', 'Panels and gallery');
  const sb = mk('button'); sb.type = 'button'; sb.id = 'bScenes'; sb.addEventListener('pointerdown', (e) => e.stopPropagation());
  sb.onclick = (e) => { e.stopPropagation(); toggleLib(); setTimeout(() => sb.blur(), 0); };
  // D119: Cast, between Scenes and Generations; its window (cast-ui.js) loads on the first click
  const cb = mk('button'); cb.type = 'button'; cb.id = 'bCast'; cb.addEventListener('pointerdown', (e) => e.stopPropagation()); let castP = null;
  cb.onclick = (e) => { e.stopPropagation(); (castP = castP || import('./cast-ui.js?v=2')).then((m) => m.toggle(), (x) => { castP = null; console.error('cast', x); }); setTimeout(() => cb.blur(), 0); };
  const dress = (b) => { if (!b || b.dataset.scn) return; const [word, title, icon] = BLOCK[b.id]; b.dataset.scn = '1'; b.classList.remove('io');
    b.innerHTML = svg16(icon, b.id) + `<span class="lb">${word}</span>`; b.title = title; b.setAttribute('aria-label', word); };
  const lay = mk('span', 'tb-seg tb-lay'); lay.setAttribute('role', 'group'); lay.setAttribute('aria-label', 'Layout');
  const sel = document.getElementById('sLayout');
  for (const [p, label, what, icon] of LAYOUTS) {
    const b = mk('button', 'io'); b.type = 'button'; b.id = 'bLay' + p.charAt(0).toUpperCase() + p.slice(1); b.dataset.preset = p;
    b.title = `Layout: ${label}, ${what}`; b.setAttribute('aria-label', 'Layout: ' + label); b.innerHTML = svg16(icon);
    b.onclick = (e) => { e.stopPropagation(); if (sel && sel.value !== p) { sel.value = p; sel.dispatchEvent(new Event('change')); } syncHeader(); setTimeout(() => b.blur(), 0); };
    lay.append(b);
  }
  if (sel) { sel.hidden = true; sel.tabIndex = -1; lay.append(sel); }   // setPreset and Settings read it
  const id = (x) => document.getElementById(x);
  const dd = (x) => { const e = id(x); return e && e.parentElement && e.parentElement.classList.contains('dd') ? e.parentElement : e; };
  // D72: right to left Settings, Generate, Export blockout, then fps, the theme button, help and the block
  const want = () => [tb.querySelector('#tbBrand'), id('bBack'), id('bBuild'), sepL, id('bUndo'), id('bRedo'), dd('ddFile'), gapL,
    seg, layL, lay, dd('ddView'), gapR,
    scn, id('bHelp'), tb.querySelector(':scope > .th-sw'), id('fps'), sepR, gen, id('tnHost'), stash].filter(Boolean);
  let queued = false;
  const arrange = () => {   // moves only what is out of place
    queued = false;
    for (const n of [id('fImp'), dd('ddTool')]) if (n && n.parentElement !== stash) stash.append(n);
    [id('bExport'), id('bDraftTop')].filter(Boolean).forEach((n, i) => { if (gen.children[i] !== n) gen.insertBefore(n, gen.children[i] || null); });
    [sb, cb, id('bGens'), id('bInsp')].filter(Boolean).forEach((n, i) => { dress(n); if (scn.children[i] !== n) scn.insertBefore(n, scn.children[i] || null); });
    want().forEach((n, i) => { if (tb.children[i] !== n) tb.insertBefore(n, tb.children[i] || null); });
  };
  tb.dataset.arranged = '1'; arrange();
  const mo = new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(arrange); } }); mo.observe(tb, { childList: true }); mo.observe(gen, { childList: true });   // Generations arrives next to Generate
  // the File menu (project JSON) is no second export: its own icon and words (D56)
  { const f = id('ddFile'); if (f) { f.setAttribute('aria-label', 'File'); f.title = 'File: save or open the project as JSON'; const sv = f.querySelector('svg'); if (sv) sv.outerHTML = FILE_ICO; else f.insertAdjacentHTML('afterbegin', FILE_ICO); } }
  head = { sel, btns: [...lay.querySelectorAll('button[data-preset]')], big: [...seg.querySelectorAll('button'), id('bInsp')].filter(Boolean) };
  syncHeader();
}

function syncHeader() {
  if (!head) return;
  for (const b of head.big) { const v = String(b.classList.contains('on')); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); }
  const p = (head.sel && head.sel.value) || (ED().S && ED().S.preset) || 'editor';
  for (const b of head.btns) { const on = b.dataset.preset === p; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } else if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(on)); }
}

// --- page bar (D20, AK24; D57, D65): the page bar's tools (tools-ui.js), version and credit at the ends
function setLabels(bar, on) { bar.classList.toggle('icons', !on); bar.title = on ? 'Right-click: icons only' : 'Right-click: icons and labels'; }

function pageBar() {
  const bar = document.createElement('nav'); bar.id = 'shPages'; bar.setAttribute('aria-label', 'Camera aids and view');
  // right-click: icons only or with labels (Resolve), kept
  bar.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation(); const on = bar.classList.contains('icons'); setLabels(bar, on); saveFlag(LABELS_KEY, on);
    const t = ED().toast; if (t) t(on ? 'Page bar: icons and labels' : 'Page bar: icons only. Right-click for the labels again');
  });
  setLabels(bar, readFlag(LABELS_KEY));
  return bar;
}

// the Speed graph eye took Timing's job (D55): its pressed state for screen readers
function syncEye() {
  const e = document.querySelector('.eye[data-eye="graph"]'); if (!e) return; const v = String(!!(ED().S || {}).graph);
  if (e.getAttribute('aria-pressed') !== v) e.setAttribute('aria-pressed', v);
  if (e.getAttribute('aria-label') !== 'Speed graph (Timing)') e.setAttribute('aria-label', 'Speed graph (Timing)');
}

// --- scene panel
// folds to 0 px (D23): the header's Scenes (D70), the edge tab, S
const FOLD = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 1 8 5l-5.5 4z"/></svg>';
export function setLib(on) {
  const lib = document.getElementById('shLib'); if (!lib) return; on = !!on;
  if (lib.hidden === on) { lib.hidden = !on; dispatchEvent(new Event('resize')); }
  saveFlag(LIB_KEY, on);
  const pb = document.getElementById('bScenes'); if (pb) pb.setAttribute('aria-pressed', String(on));
  const f = document.getElementById('shFold'); if (f) { const t = (on ? 'Hide' : 'Show') + ' the scene panel (S)'; f.setAttribute('aria-expanded', String(on)); f.title = t; f.setAttribute('aria-label', t); }
}
const toggleLib = () => { const lib = document.getElementById('shLib'); if (lib) setLib(lib.hidden); };
function foldTab() {
  const b = document.createElement('button'); b.type = 'button'; b.id = 'shFold'; b.setAttribute('aria-controls', 'shLib'); b.innerHTML = FOLD;
  b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.onclick = (e) => { e.stopPropagation(); toggleLib(); b.blur(); };
  return b;
}
function scenePanel() {
  const lib = document.createElement('aside'); lib.id = 'shLib'; lib.setAttribute('aria-label', 'Scenes');
  lib.innerHTML = `<div class="sh-h"><span class="sh-eb">Scenes</span><button type="button" class="sh-all" title="All scenes: pictures, search, favourites, collections, archive (Shift+S)">All</button></div><div class="sh-list" role="list">${stateHTML('loading', 'Loading projects…')}</div>`;
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'wheel']) lib.addEventListener(ev, (e) => e.stopPropagation());
  lib.querySelector('.sh-all').addEventListener('click', (e) => { e.currentTarget.blur(); openAll(); });
  lib.hidden = !readFlag(LIB_KEY);
  return lib;
}

export function renderList(lib, list, cur) {
  const box = lib.querySelector('.sh-list');
  if (!list) { box.innerHTML = stateHTML('error', 'The local helper is not running, so the project list is empty. Start it with: npm start'); return; }
  if (!list.length) { box.innerHTML = stateHTML('empty', 'No projects yet. Make one on the start screen.'); return; }
  // fork (D126): the open scene, the favourites, then the newest up to six; everything else is one click away in the grid
  const rows = shortList(list, cur, 6), hex = Object.fromEntries(COLORS.map(([k, , h]) => [k, h])), rest = list.filter((p) => !p.archived).length - rows.length;
  { const all = lib.querySelector('.sh-all'); if (all) all.textContent = 'All ' + list.length; }
  box.innerHTML = rows.map((p) => {
    const ok = isBuilt(p), on = p.id === cur, kind = p.scene === 'own' ? 'Own scene' : 'Street';
    return `<button type="button" role="listitem" class="sh-p${on ? ' cur' : ''}" data-id="${esc(p.id)}"${p.color && hex[p.color] ? ` style="--mark:${hex[p.color]}"` : ''}${on ? ' aria-current="true"' : ''}${ok ? '' : ' disabled'} title="${ok ? (on ? 'Open now' : 'Open in the editor (saves this one first)') : 'Not built yet: open it from the start screen'}">` +
      `<span class="sh-th" aria-hidden="true">${thumbHTML(p, ROOT.href)}</span><span class="sh-tx"><span class="sh-eb${on ? ' now' : ''}">${on ? 'Current' : esc(kind)}</span><b>${p.star ? '<i class="sh-st" aria-label="Favourite">★</i> ' : ''}${esc(p.name || p.id)}</b><small>${ok ? 'edited ' + esc(when(p.modified)) : 'not built yet'}</small></span></button>`;
  }).join('') + (rest > 0 ? `<button type="button" class="sh-more" title="All scenes (Shift+S)">${rest} more ${rest === 1 ? 'scene' : 'scenes'}…</button>` : '');
  box.onclick = (e) => { if (e.target.closest('.sh-more')) return openAll(); const b = e.target.closest('.sh-p'); if (!b || b.disabled || b.dataset.id === cur) return; const p = rows.find((x) => x.id === b.dataset.id); if (p) openProject(p); };
}

// the whole collection as a grid over the editor; what was sorted there shows in the panel at once
function openAll() { const lib = document.getElementById('shLib'), cur = currentId(), show = (l) => { if (lib && l) renderList(lib, l, cur); };
  openScenesDialog({ cur, root: ROOT.href, canOpen: isBuilt, open: openProject, onChange: show, onClose: show }); }

async function loadList(lib) {
  try { const r = await fetch(BR + '/api/projects'); if (!r.ok) throw new Error(r.status); renderList(lib, await r.json(), currentId()); }
  catch (e) { renderList(lib, null, currentId()); }
}

// Builds the shell once #ed exists (twice is safe); header and tool row only in the clean interface (not ?classic=1)
export function mountShell() {
  const ed = document.getElementById('ed'), mid = document.getElementById('mid');
  if (!ed || !mid || document.getElementById('shPages')) return;
  // each part on its own: one bug must not take the others down
  const safe = (name, fn) => { try { return fn(); } catch (e) { console.error('shell: ' + name + ' failed', e); return null; } };
  if (document.body.classList.contains('clean')) { safe('tool strip', mountTools); safe('header', mountHeader); }   // tools first: they leave #tb
  const bar = pageBar(), lib = scenePanel();
  mid.insertBefore(lib, mid.firstChild); ed.appendChild(bar);
  const views = document.getElementById('views'); if (views) views.appendChild(foldTab());
  setLib(!lib.hidden); if (window.ED) { window.ED.toggleScenes = toggleLib; window.ED.openScenes = openAll; }   // keys S and Shift+S
  if (document.body.classList.contains('clean')) safe('page bar tools', () => mountBar(bar));   // D57
  safe('layout', () => mountLayout({ setLib }));   // ADR 0012
  syncEye(); setInterval(() => { syncEye(); syncHeader(); }, SYNC_MS);
  dispatchEvent(new Event('resize')); requestAnimationFrame(() => dispatchEvent(new Event('resize')));
  loadList(lib); addEventListener('helper-up', () => loadList(lib));
  import('./credit-ui.js').then((m) => m.mountCredit(bar), (e) => console.error('shell: credit failed', e));   // page bar ends, after the first paint
}
