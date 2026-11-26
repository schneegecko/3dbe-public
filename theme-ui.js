// Themes (fork file, ADR 0003): data-theme on <html>, colours in theme.css; never on the render page (ADR 0005). The import
// waits for theme.css. mountSwitcher(host): the theme button (D22), Shift+D cycles. bind3d(...): the 3D colours follow.
export const THEMES = [
  { id: 'nebula', label: 'Nebula', swatch: 'radial-gradient(circle at 70% 75%, #ff9a3c, #6b4bd6 55%, #0b1020 80%)' },
  { id: 'grey', label: 'Resolve', swatch: '#26272c' },   // id kept from the Photoshop grey, so a stored choice still works
  { id: 'black', label: 'Black', swatch: '#000000' },
  { id: 'light', label: 'Light', swatch: '#ffffff' },
  { id: 'sepia', label: 'Sepia', swatch: '#f5ecd9' },
];
export const DEFAULT_THEME = 'nebula';
export const STORE_KEY = 's3dbe-theme';
const CSS_V = '21';   // bump with theme.css and theme-pages.css
const SKIN_V = '3';   // bump with ui-skin.css
// D41: the look of windows and menus (ui-skin.css) loads on the first pointer-down, key or click, never with the start (D27);
// until it is in, theme.css keeps them transparent. window.uiSkin() for the windows; resolves once it is in (or after 1.5 s)
let skinP = null;
export function uiSkin() {
  return skinP || (skinP = new Promise((ok) => { const done = () => { document.documentElement.classList.add('ui-skin'); ok(); };
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.id = 'uiSkin'; l.href = new URL('./ui-skin.css?v=' + SKIN_V, import.meta.url).href; l.onload = l.onerror = done; setTimeout(done, 1500); document.head.appendChild(l); }));
}

// 3D colours per theme (AK5): backgrounds, grid [fine, 5 m], helper lines lost on a light ground (upstream hex -> themed)
const LIGHT_LINES = { '#7fc0ff': '#1f5fbf', '#a9c2f0': '#3a5a99', '#888888': '#4a4a4a', '#ff8282': '#c62828', '#35e08a': '#147a42', '#9ff0ff': '#00727d', '#eaf4ff': '#0b3d91' };
// light grounds: dark gizmo rings and path ribbon, 3:1 against sky and ground (tested); dark themes keep upstream's
const LIGHT_GIZMO = { E: ['#1d2433', 0.8], XYZE: ['#2a3040', 0.75] };
const LIGHT_RIBBON = { uFut: '#1a4fa8', uPast: '#33415c', uTrail: '#9a2c0a', uPastA: 0.85 };
// sky [top, middle, horizon, bottom]; ground, wsGrid: the workspace ground shader
export const PALETTE3D = {
  nebula: { ws: '#0b1020', map: '#080c19', grid: ['#2c3a63', '#4a5c94'], sky: ['#070b18', '#0d1428', '#1a2140', '#0a0f1f'], ground: '#3a4262', wsGrid: '#7f9cf0' },
  grey: { ws: '#1f2024', map: '#18191c', grid: ['#4a4c53', '#7a7d87'], sky: ['#18191c', '#202125', '#2a2b30', '#1c1d21'], ground: '#55575e', wsGrid: '#a4bcf0' },
  black: { ws: '#000000', map: '#000000', grid: ['#3c3c3c', '#6e6e6e'], sky: ['#000000', '#050505', '#0c0c0c', '#000000'], ground: '#4a4c52', wsGrid: '#8fa6d6' },
  light: { ws: '#d0d0d0', map: '#e4e4e4', grid: ['#8c8c8c', '#5e5e5e'], sky: ['#f2f2f2', '#e2e2e2', '#d6d6d6', '#cacaca'], ground: '#b4b7bd', wsGrid: '#4d6fae', lines: LIGHT_LINES, gizmo: LIGHT_GIZMO, ribbon: LIGHT_RIBBON },
  sepia: { ws: '#d8cbb0', map: '#e6dcc6', grid: ['#9a8a6c', '#6b5d45'], sky: ['#f5ecd9', '#e9dcc0', '#dccdae', '#d2c19f'], ground: '#bfae8c', wsGrid: '#7a5a2a', lines: LIGHT_LINES, gizmo: LIGHT_GIZMO, ribbon: LIGHT_RIBBON },
};
const LINE_KEYS = new Set(Object.keys(LIGHT_LINES));
export let bound3d = null;   // { scene, ws, map, grids, … } once the editor called bind3d
const vecHex = (v) => '#' + [v.x, v.y, v.z].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
const setVec = (v, hex) => { const n = parseInt(hex.slice(1), 16); v.set((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
// TransformControls repaints from material._color / _opacity
function paintGizmo(gz, p) {
  for (const h of gz.gizmo.rotate.children) {
    const m = h.material; if (!m || !m._color || (h.name !== 'E' && h.name !== 'XYZE')) continue;
    const u = m.userData || (m.userData = {}); if (!u.g0) u.g0 = ['#' + m._color.getHexString(), m._opacity];
    const [c, a] = (p.gizmo && p.gizmo[h.name]) || u.g0; m._color.set(c); m._opacity = a;
  }
}

function paint3d(id) {
  const b = bound3d; if (!b) return;
  const p = PALETTE3D[normalizeTheme(id)];
  b.ws.set(p.ws); b.map.set(p.map);   // read every frame by the editor's look switch
  if (b.bg3) { const c = b.bg3.image, g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height); [0, 0.5, 0.7, 1].forEach((s, i) => gr.addColorStop(s, p.sky[i])); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); b.bg3.needsUpdate = true; }
  if (b.horizon) b.horizon.set(p.sky[2]);
  if (b.wsu) { b.wsu.uGroundCol.value.set(p.ground); b.wsu.uGridCol.value.set(p.wsGrid); }
  if (b.ribu) {   // the path ribbon's uniforms are shared by its three materials
    const r = b.ribu; if (!b.rib0) b.rib0 = { uFut: vecHex(r.uFut.value), uPast: vecHex(r.uPast.value), uTrail: vecHex(r.uTrail.value), uPastA: r.uPastA ? r.uPastA.value : 0.5 };
    const w = p.ribbon || b.rib0; for (const k of ['uFut', 'uPast', 'uTrail']) setVec(r[k].value, w[k]); if (r.uPastA) r.uPastA.value = w.uPastA;
  }
  b.grids.forEach((g, i) => { const c = b.ws.clone().set(p.grid[i] || p.grid[0]), a = g.geometry.getAttribute('color'); for (let k = 0; k < a.count; k++) a.setXYZ(k, c.r, c.g, c.b); a.needsUpdate = true; });
  b.scene.traverse((o) => {
    if (o.gizmo && o.gizmo.rotate) paintGizmo(o, p);
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      if (!m.color || !(m.isLineBasicMaterial || m.isSpriteMaterial || (m.isMeshBasicMaterial && m.fog === false))) continue;
      const u = m.userData || (m.userData = {});
      if (!u.th0) { const h = '#' + m.color.getHexString(); if (!LINE_KEYS.has(h)) continue; u.th0 = h.slice(1); }
      m.color.set((p.lines && p.lines['#' + u.th0]) || '#' + u.th0);
    }
  });
}

/** Called once by the editor after its scene is built: the 3D colours follow the theme from then on. */
export function bind3d({ scene, ws, map, grids = [], bg3 = null, horizon = null, wsu = null, ribu = null }) {
  bound3d = { scene, ws, map, grids, bg3, horizon, wsu, ribu }; paint3d(readTheme());
  window.addEventListener('theme-change', (e) => paint3d(e.detail));
  setInterval(() => { if (PALETTE3D[readTheme()].lines) paint3d(readTheme()); }, 500);   // helpers built later (key markers)
}

export const normalizeTheme = (v) => (THEMES.some((t) => t.id === v) ? v : DEFAULT_THEME);
export const nextTheme = (v) => THEMES[(THEMES.findIndex((t) => t.id === normalizeTheme(v)) + 1) % THEMES.length].id;
export const themeLabel = (v) => THEMES.find((t) => t.id === normalizeTheme(v)).label;

export function readTheme() { try { return normalizeTheme(localStorage.getItem(STORE_KEY)); } catch (e) { return DEFAULT_THEME; } }

export function applyTheme(id, { save = true } = {}) {
  id = normalizeTheme(id);
  document.documentElement.dataset.theme = id;
  if (save) try { localStorage.setItem(STORE_KEY, id); } catch (e) {}
  paintSwitchers(id);
  window.dispatchEvent(new CustomEvent('theme-change', { detail: id }));
  return id;
}

// the theme button (D22, AK27): a dot in the active theme's colour; the list of the five themes by name is a dropdown
const swatchOf = (id) => THEMES.find((t) => t.id === id).swatch;
function paintSwitchers(id) {
  for (const b of document.querySelectorAll('.th-btn')) { b.style.setProperty('--sw', swatchOf(id)); const t = `Theme: ${themeLabel(id)}. Click for the list (Shift+D: next theme)`; b.title = t; b.setAttribute('aria-label', t); }
  for (const o of document.querySelectorAll('.th-opt')) o.setAttribute('aria-checked', String(o.dataset.themeId === id));
}
let menu = null, menuOf = null;
function closeMenu(focusBack) { if (!menu || !menu.classList.contains('open')) return; menu.classList.remove('open'); if (menuOf) { menuOf.setAttribute('aria-expanded', 'false'); if (focusBack) menuOf.focus(); } menuOf = null; }
function themeMenu() {
  if (menu) return menu;
  menu = document.createElement('div'); menu.className = 'th-menu w-menu'; menu.id = 'thMenu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Theme'); menu.dataset.escOwn = '1';
  menu.innerHTML = THEMES.map((t) => `<button type="button" class="th-opt" role="menuitemradio" data-theme-id="${t.id}" tabindex="-1"><i style="--sw:${t.swatch}" aria-hidden="true"></i>${t.label}</button>`).join('');
  const items = () => [...menu.querySelectorAll('.th-opt')];
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('click', (e) => { const o = e.target.closest('.th-opt'); if (!o) return; e.stopPropagation(); applyTheme(o.dataset.themeId); const b = menuOf; closeMenu(e.detail === 0); if (b && e.detail !== 0) b.blur(); });
  menu.addEventListener('keydown', (e) => {   // the editor's keys never see these (arrows would step frames)
    e.stopPropagation(); const l = items(), i = l.indexOf(document.activeElement);
    const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
    if (go !== undefined) { e.preventDefault(); l[(go + l.length) % l.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
    else if (e.key === 'Tab') closeMenu(false);
  });
  for (const ev of ['keyup', 'keypress']) menu.addEventListener(ev, (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (menuOf && !menuOf.contains(e.target) && !menu.contains(e.target)) closeMenu(false); }, true);
  addEventListener('resize', () => closeMenu(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOf && !menu.contains(e.target)) { e.preventDefault(); e.stopPropagation(); closeMenu(true); } }, true);   // Esc anywhere closes the open list first
  document.body.appendChild(menu); paintSwitchers(readTheme());
  return menu;
}
function openMenu(b, focusFirst) {
  const m = themeMenu(); menuOf = b; b.setAttribute('aria-expanded', 'true'); m.classList.add('open');
  const r = b.getBoundingClientRect(), w = m.offsetWidth;
  m.style.top = Math.round(r.bottom + 6) + 'px'; m.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.right - w))) + 'px';
  if (focusFirst) (m.querySelector('.th-opt[aria-checked="true"]') || m.querySelector('.th-opt')).focus();
}

/** The theme button. Returns its box (class th-sw); `host` gets it appended. */
export function mountSwitcher(host) {
  const box = document.createElement('span'); box.className = 'th-sw';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'th-btn'; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'thMenu');
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.onclick = (e) => { e.stopPropagation(); if (menuOf === b) closeMenu(false); else openMenu(b, e.detail === 0); if (e.detail !== 0) b.blur(); };   // detail 0: Enter or Space
  b.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); openMenu(b, true); } else if (e.key === 'Escape' && menuOf === b) { e.stopPropagation(); closeMenu(true); } else if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
  box.appendChild(b); if (host) host.appendChild(box);
  paintSwitchers(readTheme());
  return box;
}

function typing() { const a = document.activeElement, tag = (a && a.tagName) || ''; return tag === 'TEXTAREA' || tag === 'SELECT' || (a && a.isContentEditable) || (tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color'].includes(a.type)); }
let toastT = 0;
function toast(text) {
  let el = document.getElementById('thToast');
  if (!el) { el = document.createElement('div'); el.id = 'thToast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = text; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1200);
}

if (typeof document !== 'undefined') {
  window.uiSkin = uiSkin; for (const ev of ['pointerdown', 'keydown', 'click']) addEventListener(ev, () => uiSkin(), { capture: true, once: true });
  // D73: the header's 3DBE logo as the tab icon on every page that loads this file (the render page never does, ADR 0005)
  if (!document.querySelector('link[rel~="icon"]')) for (const n of [32, 16]) { const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.setAttribute('sizes', n + 'x' + n); l.href = new URL('./brand/favicon-' + n + '.png', import.meta.url).href; document.head.appendChild(l); }
  if (!document.querySelector('link[data-theme-css]')) {
    // theme-pages.css (start screen, build view, library, generations) everywhere but the editor, which never shows them (D27)
    const loaded = Promise.all(['theme.css', ...(/[?&]editor=1/.test(location.search) ? [] : ['theme-pages.css'])].map((f) => new Promise((ok) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.themeCss = '1'; l.href = new URL('./' + f + '?v=' + CSS_V, import.meta.url).href; l.onload = l.onerror = ok; setTimeout(ok, 800); document.head.appendChild(l); })));
    applyTheme(readTheme(), { save: false });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyD' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing()) return;
      e.preventDefault(); toast('Theme: ' + themeLabel(applyTheme(nextTheme(readTheme()))));
    }, true);
    window.addEventListener('storage', (e) => { if (e.key === STORE_KEY) applyTheme(e.newValue, { save: false }); });   // another tab switched
    await loaded;   // the importing page draws after theme.css is in, so there is no flash of the upstream colours
  } else applyTheme(readTheme(), { save: false });
}
