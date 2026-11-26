// Themes (spec-ui-themes.md AK1 to AK4, ADR 0003): the pure logic, the contrast of every token pair, and the switch in
// a real page (start screen, build view, generations). Fork file. Needs Chrome or Edge (same as render.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES, DEFAULT_THEME, normalizeTheme, nextTheme, PALETTE3D } from '../theme-ui.js';

// ---------------------------------------------------------------- pure logic
test('five themes, Nebula is the default, unknown values fall back to it, grey is labelled Resolve', () => {
  assert.deepEqual(THEMES.map((t) => t.id), ['nebula', 'grey', 'black', 'light', 'sepia']);
  assert.equal(DEFAULT_THEME, 'nebula');
  assert.equal(THEMES.find((t) => t.id === 'grey').label, 'Resolve');
  for (const v of [null, undefined, '', 'navy', 'NEBULA', '{}']) assert.equal(normalizeTheme(v), 'nebula');
  for (const t of THEMES) assert.equal(normalizeTheme(t.id), t.id);
});

test('Shift+D order: nebula, grey, black, light, sepia, back to nebula', () => {
  assert.deepEqual(['nebula', 'grey', 'black', 'light', 'sepia', 'junk'].map(nextTheme), ['grey', 'black', 'light', 'sepia', 'nebula', 'grey']);
});

// ---------------------------------------------------------------- contrast (AK4), measured from theme.css
const css = fs.readFileSync(path.join(ROOT, 'theme.css'), 'utf8');
function tokens(theme) {
  const m = css.match(new RegExp(`html\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`));
  assert.ok(m, 'no token block for ' + theme);
  const out = {}; for (const [, k, v] of m[1].matchAll(/--t-([\w-]+)\s*:\s*([^;]+);/g)) out[k] = v.trim();
  return out;
}
const lum = (hex) => { const h = hex.replace('#', ''), n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); };
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const TEXT = ['ink', 'ink-2', 'muted', 'accent-text', 'ok', 'err', 'warn'], GROUNDS = ['bg', 'panel', 'well'];
for (const { id } of THEMES) {
  test(`contrast ${id}: text 4.5:1, controls and focus 3:1`, () => {
    const t = tokens(id), bad = [];
    for (const k of [...TEXT, ...GROUNDS, 'primary', 'primary-ink', 'accent', 'accent-ink', 'line-strong', 'focus']) assert.match(t[k] || '', /^#[0-9a-f]{3}([0-9a-f]{3})?$/i, `${id}: --t-${k} must be a plain hex colour`);
    const need = (a, b, min) => { const r = ratio(t[a], t[b]); if (r < min) bad.push(`${a} on ${b} ${r.toFixed(2)} < ${min}`); };
    for (const fg of TEXT) for (const bg of GROUNDS) need(fg, bg, 4.5);
    need('primary-ink', 'primary', 4.5); need('accent-ink', 'accent', 4.5);
    for (const bg of ['panel', 'well']) need('line-strong', bg, 3);
    for (const bg of GROUNDS) need('focus', bg, 3);
    assert.deepEqual(bad, []);
  });
}

// ---------------------------------------------------------------- in a real page (AK1, AK2, AK3)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => s.close(d)) })));
}

test('pages: default Nebula, switch without reload under 100 ms, kept across reload and pages, Shift+D, never on the render page', { timeout: 120000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 });
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    const attr = () => page.evaluate(() => document.documentElement.dataset.theme || null);
    const bgOf = (sel) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, sel);

    // AK2: empty storage shows Nebula
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#st .th-sw .th-btn', { timeout: 15000 });
    assert.equal(await attr(), 'nebula');
    assert.equal(await bgOf('#st'), 'rgb(11, 16, 32)');
    assert.equal(await page.$$eval('#st .th-sw .th-btn', (b) => b.length), 1, 'one theme button (D22)');
    await page.$eval('#st .th-sw .th-btn', (b) => b.click());   /* the welcome card may cover the header */ assert.deepEqual(await page.$$eval('.th-menu.open .th-opt', (b) => b.map((x) => x.textContent)), ['Nebula', 'Resolve', 'Black', 'Light', 'Sepia'], 'the five themes by name');

    // AK1: a click switches without a reload, in under 100 ms
    await page.evaluate(() => { window.__mark = 1; });
    // click, then force the style recalculation and layout of the whole page (a headless tab throttles frames, so the
    // next requestAnimationFrame says nothing about the switch itself)
    const ms = await page.evaluate(() => { const t0 = performance.now(); document.querySelector('.th-menu .th-opt[data-theme-id="light"]').click(); getComputedStyle(document.querySelector('#st')).backgroundColor; document.body.getBoundingClientRect(); return performance.now() - t0; });
    assert.equal(await attr(), 'light'); assert.equal(await page.evaluate(() => window.__mark), 1, 'the page reloaded');
    assert.equal(await bgOf('#st'), 'rgb(255, 255, 255)');
    assert.ok(ms < 100, `switch took ${ms.toFixed(1)} ms`);
    assert.equal(await page.$eval('.th-menu .th-opt[data-theme-id="light"]', (b) => b.getAttribute('aria-checked')), 'true');
    assert.equal(await page.$eval('.th-menu', (m) => m.classList.contains('open')), false, 'a choice closes the list');

    // kept across a reload
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('#st .th-sw');
    assert.equal(await attr(), 'light');

    // AK3: Shift+D cycles (light -> sepia), plain D and Shift+D in a text field do nothing
    await page.keyboard.press('KeyD'); assert.equal(await attr(), 'light');
    await page.keyboard.down('Shift'); await page.keyboard.press('KeyD'); await page.keyboard.up('Shift');
    assert.equal(await attr(), 'sepia');
    const field = await page.$('#st textarea, #st input[type=text]');
    if (field) { await field.focus(); await page.keyboard.down('Shift'); await page.keyboard.press('KeyD'); await page.keyboard.up('Shift'); assert.equal(await attr(), 'sepia'); }

    // kept across pages: build view and generations read the same choice before their own script runs
    for (const p of ['/build.html?project=street-pov', '/generations.html']) {
      await page.goto(srv.url + p, { waitUntil: 'domcontentloaded' });
      assert.equal(await attr(), 'sepia', p);
      await page.waitForSelector('#top .th-sw .th-btn', { timeout: 15000 });
      assert.equal(await bgOf('#top'), 'rgb(235, 223, 196)', p + ' header on the sepia panel colour');
    }

    // ADR 0005: the render page never gets the theme layer
    await page.goto(srv.url + '/index.html?t=0', { waitUntil: 'domcontentloaded' });
    await new Promise((ok) => setTimeout(ok, 1500));
    assert.equal(await attr(), null);
    assert.equal(await page.$$eval('link[href*="theme.css"]', (l) => l.length), 0);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- editor, draft page and dialogs (phase 3 step 2)
// Every visible text in the editor chrome, the draft page and the dialogs must stay readable in every theme. The page
// is walked: each element with its own text is measured against the first opaque background behind it. 3D views and
// media frames are skipped (their colours come in step 3, or are the picture itself).
const READABLE = `(() => {
  const rgb = (s) => { const m = s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const page = rgb(getComputedStyle(document.body).backgroundColor) || { r: 0, g: 0, b: 0, a: 1 };
  const behind = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a >= 0.5) return c; if (getComputedStyle(e).backgroundImage !== 'none') return null; } return page; };
  const faded = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (+getComputedStyle(e).opacity < 0.9) return true; return false; };
  const SKIP = '.view, canvas, video, .pv canvas, .pvw, .tim, .rimg, .bth, .cardS, .cardL, .sumc .th, #dLb figure, .gslot, .th-sw, [disabled], .inf, .built, .nl, .eye, .kd, .ct, .cj, .sb, .shb, .nb';
  const bad = [];
  for (const root of document.querySelectorAll(window.__roots)) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (el.closest(SKIP) || !el.getClientRects().length || faded(el)) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const fg = rgb(cs.color), bg = behind(el); if (!fg || !bg) continue;
      const r = ratio(fg, bg); if (r < 3) bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '')) + ' "' + el.textContent.trim().slice(0, 24) + '" ' + r.toFixed(2));
    }
  }
  return [...new Set(bad)];
})()`;

test('editor, draft page and dialogs: theme button in the header, every text readable in every theme', { timeout: 360000 /* D116: 118 to 129 s alone, over 180 s while the full suite renders (22.11.2026) */ }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); });   // no guided tour
    const fails = {};
    for (const { id } of THEMES) {
      await page.evaluate((v) => localStorage.setItem('s3dbe-theme', v), id);
      const list = [];
      // the start screen with its library (and the welcome card when it shows)
      await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#st .th-sw', { timeout: 15000 }); await new Promise((ok) => setTimeout(ok, 800));
      await page.evaluate(() => { window.__roots = '#st, #wl'; }); list.push(...await page.evaluate(READABLE));
      await page.goto(srv.url + '/index.html?editor=1', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.ED && window.ED.draft && document.querySelector('#tb .th-sw'), { timeout: 30000 });
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), id);
      assert.equal(await page.$$eval('#tb .th-sw .th-btn', (b) => b.length), 1, 'one theme button in the editor header (D22)');
      // the editor chrome follows the theme's panel colours
      const want = tokens(id); const hex = (h) => { const n = h.replace('#', ''); return `rgb(${parseInt(n.slice(0, 2), 16)}, ${parseInt(n.slice(2, 4), 16)}, ${parseInt(n.slice(4, 6), 16)})`; };
      assert.equal(await page.$eval('#tb', (e) => getComputedStyle(e).backgroundColor), hex(want.bg), id + ': header');
      assert.equal(await page.$eval('#tb button', (e) => getComputedStyle(e).color), hex(want.ink), id + ': header buttons');
      await page.evaluate(() => { window.__roots = '#tb, #insp, #tl'; });
      list.push(...await page.evaluate(READABLE));
      // help, the Tein panels and the export menu, each opened on its own
      for (const [open, roots, shut] of [
        [() => { document.querySelector('#help').style.display = 'block'; }, '#help', () => { document.querySelector('#help').style.display = 'none'; }],
        [() => document.querySelector('#tnGear') && document.querySelector('#tnGear').click(), '#tnSetPanel', () => document.body.click()],
        [() => document.querySelector('#tnConnect') && document.querySelector('#tnConnect').click(), '#tnKeyPanel', () => document.body.click()],
        [() => document.querySelector('#bExport') && document.querySelector('#bExport').click(), '#exMenu', () => document.body.click()],
      ]) {
        await page.evaluate(open); await new Promise((ok) => setTimeout(ok, 300));
        await page.evaluate((r) => { window.__roots = r; }, roots); list.push(...await page.evaluate(READABLE));
        await page.evaluate(shut); await new Promise((ok) => setTimeout(ok, 150));
      }
      // the draft page (Generate with Seedance), then Settings > Video platforms on top of it (round 10, D75: the key dialog went there)
      await page.evaluate(() => window.ED.draft.open(true)); await new Promise((ok) => setTimeout(ok, 600));
      await page.evaluate(() => { window.__roots = '#draft'; }); list.push(...await page.evaluate(READABLE));
      await page.evaluate(() => window.ED.draft.close());
      await page.evaluate(() => window.ED.draft.keyDialog()); await new Promise((ok) => setTimeout(ok, 900));
      await page.evaluate(() => { window.__roots = '#tnSetPanel'; }); list.push(...await page.evaluate(READABLE));
      if (list.length) fails[id] = list;
    }
    assert.deepEqual(fails, {}, 'text below 3:1 against its background');
    assert.deepEqual(errs.filter((m) => /theme/i.test(m)), []);
  } finally { await browser.close(); await srv.close(); }
});

// AK5: the 3D view, the plan and the timeline canvases follow the theme (ADR 0003, palette in theme-ui.js)
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const { id } of THEMES) {
  test(`3D palette ${id}: grid and helper lines stand out from the workspace and the plan`, () => {
    const p = PALETTE3D[id]; assert.ok(p, 'palette for ' + id);
    assert.ok(cr(p.ground, p.sky[2]) >= 1.3, `${id}: ground ${p.ground} against the horizon ${p.sky[2]}`);
    assert.ok(cr(p.wsGrid, p.ground) >= 2, `${id}: ground grid ${p.wsGrid} on ${p.ground}`);
    for (const bg of [p.ws, p.map]) {
      assert.ok(cr(p.grid[0], bg) >= 1.6, `${id}: fine grid ${p.grid[0]} on ${bg}`);
      assert.ok(cr(p.grid[1], bg) >= 2.2, `${id}: 5 m grid ${p.grid[1]} on ${bg}`);
      for (const [from, to] of Object.entries(p.lines || {})) assert.ok(cr(to, bg) >= 3, `${id}: helper ${from} -> ${to} on ${bg}`);
    }
  });
}

test('editor 3D: backgrounds, grid, helpers, gizmo and path follow a live theme switch, ruler and graph flip in light themes, plan labels keep a halo', { timeout: 120000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); });
    await page.goto(srv.url + '/index.html?editor=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.ED && document.querySelector('#tb .th-sw'), { timeout: 30000 });
    for (const { id } of THEMES) {
      const got = await page.evaluate(async (v) => {
        const m = await import('/theme-ui.js'); m.applyTheme(v); const b = m.bound3d;
        if (!b) return null;
        const g = b.grids[0].geometry.getAttribute('color'), seen = [];
        b.scene.traverse((o) => { const mt = o.material; if (mt && mt.userData && mt.userData.th0) seen.push('#' + mt.userData.th0 + '>' + '#' + mt.color.getHexString()); });
        const flt = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).filter : 'missing'; };
        const px = b.bg3 ? b.bg3.image.getContext('2d').getImageData(0, 0, 1, 1).data : [0, 0, 0], hx = (n) => n.toString(16).padStart(2, '0');
        // the rotate gizmo's outer (E) and inner (XYZE) ring: TransformControls repaints them from _color/_opacity every frame
        let gz = null; b.scene.traverse((o) => { if (!gz && o.gizmo && o.gizmo.rotate) gz = o; });
        const rings = gz ? Object.fromEntries(gz.gizmo.rotate.children.filter((h) => h.name === 'E' || h.name === 'XYZE').map((h) => [h.name, ['#' + h.material._color.getHexString(), +h.material._opacity.toFixed(3)]])) : null;
        const v3 = (u) => '#' + [u.x, u.y, u.z].map((c) => hx(Math.round(c * 255))).join('');
        const rib = b.ribu ? { fut: v3(b.ribu.uFut.value), past: v3(b.ribu.uPast.value), trail: v3(b.ribu.uTrail.value), pastA: b.ribu.uPastA ? b.ribu.uPastA.value : null } : null;
        // the plan overlay's labels: light ink with a dark halo in every theme (the plan picture never flips)
        const ov = document.querySelector('#vTop > canvas'), cx = ov.getContext('2d'), calls = [];
        cx.fillText = function (t) { calls.push(['f', String(t), String(this.fillStyle)]); return CanvasRenderingContext2D.prototype.fillText.apply(this, arguments); };
        cx.strokeText = function (t) { calls.push(['s', String(t), String(this.strokeStyle)]); return CanvasRenderingContext2D.prototype.strokeText.apply(this, arguments); };
        window.ED.renderOnce(); delete cx.fillText; delete cx.strokeText;
        return { sky: '#' + hx(px[0]) + hx(px[1]) + hx(px[2]), ground: b.wsu ? '#' + b.wsu.uGroundCol.value.getHexString() : null, horizon: b.horizon ? '#' + b.horizon.getHexString() : null,
          ws: '#' + b.ws.getHexString(), map: '#' + b.map.getHexString(), grid: '#' + new b.ws.constructor(g.getX(0), g.getY(0), g.getZ(0)).getHexString(), seen, ruler: flt('#ruler canvas'), graph: flt('#gtrk canvas'), plan: flt('#vTop canvas'), rings, rib, calls };
      }, id);
      assert.ok(got, 'editor calls bind3d');
      const p = PALETTE3D[id];
      const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 2);   // gradient rows interpolate
      assert.ok(near(got.sky, p.sky[0]), `${id}: 3D view sky ${got.sky}, top of the gradient ${p.sky[0]}`); assert.equal(got.ground, p.ground, id + ': 3D view ground'); assert.equal(got.horizon, p.sky[2], id + ': horizon');
      assert.equal(got.ws, p.ws, id + ': workspace background'); assert.equal(got.map, p.map, id + ': plan background');
      assert.ok([p.grid[0], p.grid[1]].includes(got.grid), id + ': grid colour ' + got.grid);
      for (const s of got.seen) { const [from, to] = s.split('>'); assert.equal(to, (p.lines && p.lines[from]) || from, id + ': helper ' + s); }
      const flip = id === 'light' || id === 'sepia';
      if (flip) assert.ok(got.seen.some((s) => s.split('>')[0] !== s.split('>')[1]), id + ': at least one helper line repainted');
      assert.equal(got.ruler !== 'none', flip, `${id}: ruler canvas filter ${got.ruler}`); assert.equal(got.graph, 'none', `${id}: the speed graph draws for its own black or white lane (D39), no filter`);
      assert.equal(got.plan, 'none', `${id}: the plan overlay is never flipped (its ground is the scene, the same in every theme)`);
      // a colour drawn at opacity a over a ground, against that ground
      const over = (c, a, bg) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');
      const grounds = [p.sky[0], p.sky[1], p.sky[2], p.ground];
      assert.ok(got.rings && got.rings.E && got.rings.XYZE, id + ': gizmo rings found');
      assert.ok(got.rib && got.rib.pastA != null, id + ': path ribbon uniforms bound (uPastA)');
      if (!flip) {   // dark themes keep upstream's gizmo and path exactly
        assert.deepEqual(got.rings, { E: ['#cfd6e6', 0.35], XYZE: ['#8a93a6', 0.3] }, id + ': gizmo unchanged');
        assert.deepEqual(got.rib, { fut: '#4da3ff', past: '#6b7f9e', trail: '#ff8a70', pastA: 0.5 }, id + ': path unchanged');
      } else {
        for (const [n, [c, a]] of Object.entries(got.rings)) for (const bg of grounds) assert.ok(cr(over(c, a, bg), bg) >= 3, `${id}: gizmo ring ${n} ${c}@${a} on ${bg}: ${cr(over(c, a, bg), bg).toFixed(2)}`);
        for (const [n, c, a] of [['ahead', got.rib.fut, 1], ['trail behind the playhead', got.rib.trail, 1], ['travelled', got.rib.past, got.rib.pastA]]) for (const bg of grounds) assert.ok(cr(over(c, a, bg), bg) >= 3, `${id}: path ${n} ${c}@${a} on ${bg}: ${cr(over(c, a, bg), bg).toFixed(2)}`);
      }
      const rgbHex = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return [s, 1]; const q = m[1].split(/[ ,]+/).filter(Boolean).map(Number); return ['#' + q.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join(''), q.length > 3 ? q[3] : 1]; };
      const labels = got.calls.filter(([k, t]) => k === 'f' && (t === '3D view' || /^\d+ m$/.test(t) || /^\d+s$/.test(t)));
      assert.ok(labels.some(([, t]) => /^\d+ m$/.test(t)), id + ': scale label drawn');
      for (const [, t, fill] of labels) {
        const halo = got.calls.find(([k, x]) => k === 's' && x === t); assert.ok(halo, `${id}: "${t}" has a halo`);
        const [h, ha] = rgbHex(halo[2]); assert.ok(ha >= 0.6 && lum(h) < 0.05, `${id}: "${t}" halo is dark (${halo[2]})`);
        assert.ok(cr(rgbHex(fill)[0], h) >= 3, `${id}: "${t}" ${fill} on its halo ${h}`);
      }
    }
  } finally { await browser.close(); await srv.close(); }
});

// Flat buttons (ADR 0006, hard fork): Resolve style in every theme. No frame and no fill at rest; a toggle that is on gets a
// quiet tint and the accent text; Generate (paid) is orange text only. Hover is not testable here and stays a light surface.
test('editor buttons are flat in every theme: no border, no fill, toggles tinted, Generate orange text', { timeout: 120000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  const alpha = (c) => {   // rgb(), rgba() and color-mix's computed form color(srgb r g b / a)
    const s = c || '', sl = /\/\s*([\d.]+)(%?)\s*\)/.exec(s); if (sl) return parseFloat(sl[1]) / (sl[2] ? 100 : 1);
    const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return s === 'transparent' ? 0 : 1; const p = m[1].split(/[ ,]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); });
    await page.goto(srv.url + '/index.html?editor=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.ED && document.querySelector('#tb .th-sw') && document.querySelector('#bDraftTop'), { timeout: 30000 });
    for (const { id } of THEMES) {
      const got = await page.evaluate(async (v) => {
        const m = await import('/theme-ui.js'); m.applyTheme(v);
        await new Promise((r) => setTimeout(r, 250));   // past the .16 s colour transition
        const cs = (s) => { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e) return null; const c = getComputedStyle(e); return { id: e.id || e.textContent.trim().slice(0, 20), bw: parseFloat(c.borderTopWidth), bc: c.borderTopColor, bg: c.backgroundColor, fg: c.color }; };
        const onBtn = [...document.querySelectorAll('#ed button.on')].find((b) => !b.closest('.pop, .seg3, .tb-views') && b.getClientRects().length);   // a visible toggle outside the menus; the main view is filled in its colour since round 8 (D61)
        const rgb = (val) => { const i = document.createElement('i'); i.style.color = val; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return c; };
        return { plain: ['#bKey', '#bUndo', '#bFrame', '#bF1', '#bTrack', '#bHelp', '#bRedo', '#bZoom'].map((s) => [s, cs(s)]), play: cs('#bPlay'), on: cs(onBtn), gen: cs('#bDraftTop'), paid: rgb('var(--t-paid)'), accent: rgb('var(--t-accent-text)') };
      }, id);
      for (const [s, c] of got.plain) {
        assert.ok(c, `${id}: ${s} exists`);
        assert.ok(c.bw === 0 || alpha(c.bc) === 0, `${id}: ${s} has no visible border (${c.bw}px ${c.bc})`);
        assert.equal(alpha(c.bg), 0, `${id}: ${s} has no fill (${c.bg})`);
      }
      assert.equal(alpha(got.play.bg), 1, `${id}: Play is the one filled, round control of the tool row (round 8, D58)`);
      assert.ok(got.on, `${id}: a visible toggle that is on`);
      assert.ok(got.on.bw === 0 || alpha(got.on.bc) === 0, `${id}: toggle on (${got.on.id}) has no border`);
      assert.ok(alpha(got.on.bg) > 0 && alpha(got.on.bg) <= 0.35, `${id}: toggle on is a quiet tint, not a solid fill (${got.on.bg})`);
      assert.equal(got.on.fg, got.accent, `${id}: toggle on uses the accent text colour`);
      assert.ok(got.gen.bw === 0 || alpha(got.gen.bc) === 0, `${id}: Generate has no border`);
      assert.equal(alpha(got.gen.bg), 0, `${id}: Generate has no fill (${got.gen.bg})`);
      assert.equal(got.gen.fg, got.paid, `${id}: Generate is the paid orange (${got.gen.fg} vs ${got.paid})`);
    }
  } finally { await browser.close(); await srv.close(); }
});

// Shell (ADR 0004, Resolve skeleton): page bar at the bottom, scene panel on the left, in every theme
test('shell: page bar jumps to existing functions, scene panel lists projects and switches, readable in every theme', { timeout: 240000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  const PROJ = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }, { id: 'bullet-time', name: 'Bullet time', scene: 'street', modified: '2026-11-18T10:00:00Z' }, { id: 'unbuilt-x', name: 'Not built', scene: 'own', built: false, modified: '2026-11-17T10:00:00Z' }];
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.evaluateOnNewDocument((list) => {   // the helper (bridge.mjs) is not running in tests: answer its project list
      const f = window.fetch; window.fetch = (u, o) => (String(u).endsWith('/api/projects') ? Promise.resolve(new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } })) : f(u, o));
    }, PROJ);
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); });
    const fails = {};
    for (const { id } of THEMES) {
      await page.evaluate((v) => localStorage.setItem('s3dbe-theme', v), id);
      await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.ED && window.ED.draft && document.querySelector('#bScenes') && document.querySelector('#pbTools .tg-aids') && document.querySelectorAll('#shLib .sh-p').length, { timeout: 30000 });
      const lay = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect(), bar = r('#shPages'), tl = r('#tl'), lib = r('#shLib'), views = r('#views');
        return { labels: [...document.querySelectorAll('#shPages [data-page]')].map((b) => b.dataset.page), barBottom: Math.round(bar.bottom), tlBottom: Math.round(tl.bottom), barTop: Math.round(bar.top), libRight: Math.round(lib.right), viewsLeft: Math.round(views.left),
          items: [...document.querySelectorAll('#shLib .sh-p')].map((b) => b.dataset.id + (b.getAttribute('aria-current') === 'true' ? '*' : '') + (b.disabled ? '!' : '')) };
      });
      assert.deepEqual(lay.labels, [], id + ': no page buttons: Generate lives in the header only (D18); Camera / Look, Timing and Export left the page bar (round 8, D55, D56), Scene went to the header (round 9, D65, D70)');
      assert.equal(lay.barBottom, 900, id + ': page bar at the bottom'); assert.ok(lay.tlBottom <= lay.barTop, id + ': timeline above the page bar');
      assert.ok(lay.libRight <= lay.viewsLeft, id + ': scene panel left of the views');
      assert.deepEqual(lay.items, ['street-pov*', 'bullet-time', 'unbuilt-x!'], id + ': projects, current marked, unbuilt not openable');
      await page.evaluate(() => { window.__roots = '#shPages, #shLib'; }); const bad = await page.evaluate(READABLE); if (bad.length) fails[id] = bad;
    }
    assert.deepEqual(fails, {}, 'shell text below 3:1');
    // the pages call what exists
    const click = (p) => page.evaluate((x) => document.querySelector({ scene: '#bScenes' }[x]).click(), p);   // round 9 (D70): the header's Scenes
    // round 8 (D55, D56): the header's Camera and 3D do Camera / Look's job, the Speed graph eye Timing's, Export blockout sits left of Generate
    await page.evaluate(() => document.querySelector('#bLcam').click()); assert.equal(await page.evaluate(() => window.ED.S.layout), 'cam', 'Camera (Look) from the header');
    await page.evaluate(() => document.querySelector('#bL3d').click()); assert.equal(await page.evaluate(() => window.ED.S.layout), '3d', '3D (Camera) from the header');
    { const g0 = await page.evaluate(() => window.ED.S.graph); await page.evaluate(() => document.querySelector('.eye[data-eye="graph"]').click()); assert.equal(await page.evaluate(() => window.ED.S.graph), !g0, 'the Speed graph eye (Timing)'); }
    await page.evaluate(() => document.querySelector('#bExport').click()); await new Promise((ok) => setTimeout(ok, 200)); assert.equal(await page.evaluate(() => { const m = document.querySelector('#exMenu'); return !!m && getComputedStyle(m).display !== 'none'; }), true, 'export menu open');
    await page.evaluate(() => document.querySelector('#bExport').click());
    await click('scene'); assert.equal(await page.evaluate(() => document.querySelector('#shLib').hidden), true, 'scene page hides the panel');
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-shell-lib')), '0', 'panel state kept');
    await click('scene'); assert.equal(await page.evaluate(() => document.querySelector('#shLib').hidden), false);
    // a click on another project opens it in the editor
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.evaluate(() => document.querySelector('#shLib .sh-p[data-id="bullet-time"]').click())]);
    assert.match(page.url(), /index\.html\?editor=1&project=bullet-time$/);
    assert.deepEqual(errs.filter((m) => /shell/i.test(m)), []);
  } finally { await browser.close(); await srv.close(); }
});

// AK6: the render page draws the same pixels whatever theme the editor has stored (ADR 0005). render.mjs, the export
// and the blockout sent to Seedance all go through index.html?t=0 and window.renderAt.
test('render page: one frame is pixel-identical in every theme', { timeout: 300000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer(), { createHash } = await import('node:crypto'), hashes = {};
  try {
    for (const { id } of [...THEMES, { id: 'grey' }].map((x, i) => (i === THEMES.length ? { id: 'grey-again' } : x))) {
      const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
      await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate((v) => { localStorage.clear(); localStorage.setItem('s3dbe-theme', v); localStorage.setItem('pov-editor-seen', '1'); }, id.replace('-again', ''));
      await page.goto(srv.url + '/index.html?t=0', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction('window.boardReady === true', { timeout: 120000 });
      const dom = await page.evaluate(() => ({ attr: document.documentElement.dataset.theme || null, css: !!document.querySelector('link[data-theme-css]') }));
      assert.deepEqual(dom, { attr: null, css: false }, id + ': render page untouched by the theme layer');
      await page.evaluate((s) => window.renderAt(s), 3.5);      hashes[id] = createHash('sha256').update(await page.screenshot()).digest('hex').slice(0, 16);
      await page.close();
    }
    assert.equal(hashes['grey-again'], hashes.grey, 'the same theme twice gives the same frame (the check itself is stable)');
    assert.equal(new Set(Object.values(hashes)).size, 1, 'one hash for all themes: ' + JSON.stringify(hashes));
  } finally { await browser.close(); await srv.close(); }
});

test('render path files never load the theme layer (ADR 0005)', () => {
  const layer = /theme-ui\.js|theme\.css|shell\.js|shell\.css|state-ui\.js|shortcuts\.js|tools-ui\.js|windows-ui\.js|lucia-ui\.js/;
  const files = ['index.html', 'render.mjs', 'check.mjs', 'bridge.mjs', 'serve.mjs', 'dof.js', ...fs.readdirSync(path.join(ROOT, 'providers')).map((f) => 'providers/' + f)];
  for (const d of fs.readdirSync(path.join(ROOT, 'projects'))) { const f = path.join('projects', d, 'index.html'); if (fs.existsSync(path.join(ROOT, f))) files.push(f); }
  const hits = files.filter((f) => layer.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  assert.deepEqual(hits, []);
});

// ---------------------------------------------------------------- shortcuts (phase 3 step 7, AK10, finding F10)
// One list (shortcuts.js) feeds the help overlay and the tooltips. It must cover every key the editor's map and the
// theme switch react to, so a new key without a line in the overlay fails here.
test('shortcuts: the list covers every key the editor and the theme switch react to', async () => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  const src = fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8'), a = src.indexOf('const map = { Space'), b = src.indexOf('if (map[kc])', a);   // D125: the map is read by key cap
  assert.ok(a > 0 && b > a, 'key map found in editor.js');
  const codes = [...new Set([...src.slice(a, b).matchAll(/\b([A-Z][A-Za-z0-9]+): /g)].map((m) => m[1]))];
  assert.ok(codes.length >= 30, 'key map read: ' + codes.length);
  const listed = new Set(SHORTCUTS.flatMap((s) => s.codes));
  assert.deepEqual(codes.filter((c) => !listed.has(c)), [], 'keys of the editor map missing from the overlay');
  for (const c of ['Ctrl+KeyZ', 'Ctrl+Shift+KeyZ', 'Ctrl+KeyY', 'Shift+KeyD', 'Shift+ArrowLeft', 'Shift+ArrowRight']) assert.ok(listed.has(c), c + ' listed');
  for (const s of SHORTCUTS) assert.ok(s.keys.length && s.what && s.group, JSON.stringify(s));
  const seen = SHORTCUTS.flatMap((s) => s.codes); assert.equal(seen.length, new Set(seen).size, 'no key listed twice');
});

test('shortcuts: ? opens the help on a German and a US keyboard, the overlay lists every shortcut, tooltips name them', { timeout: 120000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); });
    await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.ED && window.ED.draft && document.querySelector('#bMoves') && document.querySelector('#help .sc-row') && window.TLE, { timeout: 30000 });   // D117: timeline-edit.js adds its rows to the overlay once it has loaded (they are not in shortcuts.js: start budget)
    await new Promise((ok) => setTimeout(ok, 500));
    const shown = () => page.evaluate(() => getComputedStyle(document.querySelector('#help')).display === 'block');
    const press = (o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);
    assert.equal(await shown(), false);
    await press({ key: '?', code: 'Minus', shiftKey: true }); assert.equal(await shown(), true, 'German keyboard: Shift and the key right of 0 give ?');
    await press({ key: '?', code: 'Minus', shiftKey: true }); assert.equal(await shown(), false, 'and close it again');
    await press({ key: '?', code: 'Slash', shiftKey: true }); assert.equal(await shown(), true, 'US keyboard: Shift+/ opens it once, not twice');
    await press({ key: 'Escape', code: 'Escape' }); assert.equal(await shown(), false, 'Esc closes');
    await press({ key: 'h', code: 'KeyH' }); assert.equal(await shown(), true, 'H still works'); await press({ key: 'h', code: 'KeyH' });
    const rows = await page.evaluate(() => [...document.querySelectorAll('#help .sc-row')].map((r) => [...r.querySelectorAll('kbd')].map((k) => k.textContent).join(' ') + ' = ' + r.querySelector('.sc-what').textContent));
    assert.deepEqual(rows, (await import('../timeline-edit.js')).withRows(SHORTCUTS).map((s) => s.keys.join(' ') + ' = ' + s.what), 'overlay rows follow the list');   // D117: timeline-edit.js adds its rows to the overlay once it has loaded (they are not in shortcuts.js: start budget)
    const tips = await page.evaluate((list) => list.flatMap((s) => (s.ids || []).map((id) => { const el = document.getElementById(id); return [id, el ? el.title : null, s.keys[0]]; })), SHORTCUTS);
    assert.ok(tips.length >= 20, 'buttons with a shortcut: ' + tips.length);
    assert.deepEqual(tips.filter(([, title, tip]) => !title || !title.includes(tip)), [], 'tooltips without their shortcut');
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- UX round 2 (spec D16 to D21, AK19 to AK25)
// One-row header, Generate once, the camera tool strip above the timeline, a flat page bar, more room for the views.
// The helper never runs here: its project list is answered, every other call gets a plain 404 (never the real 5812).
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LIST2 = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
async function openEditor(browser, srv, { width = 1600, height = 900, theme = 'nebula' } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((list) => {
    const f = window.fetch; window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      return Promise.resolve(s.endsWith('/api/projects') ? new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })); };
  }, LIST2);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && window.ED.draft && ['#bDraftTop', '#bExport', '#tnGear', '#bSplit', '#toolStrip', '#shPages'].every((s) => document.querySelector(s)), { timeout: 30000 });
  await page.evaluate(() => document.fonts && document.fonts.ready); await sleep(500);
  return { page, errs };
}
const press = (page, o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);
const alphaOf = (c) => { const s = c || '', sl = /\/\s*([\d.]+)(%?)\s*\)/.exec(s); if (sl) return parseFloat(sl[1]) / (sl[2] ? 100 : 1); const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return s === 'transparent' ? 0 : 1; const p = m[1].split(/[ ,]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };

test('header (AK19 to AK22): one row at 1280, 1600 and 1920, logo and 3DBE, big view and layouts as buttons, Generate once', { timeout: 180000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800 });
    // AK19: one row of at most 44 px; every item of the header sits on its middle line and inside it, nothing wraps or spills
    const row = () => page.evaluate(() => {
      const tb = document.querySelector('#tb'), R = tb.getBoundingClientRect(), mid = (r) => (r.top + r.bottom) / 2;
      const items = [...tb.children].flatMap((e) => (getComputedStyle(e).display === 'contents' ? [...e.children] : [e])).filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
      const off = items.filter((e) => { const r = e.getBoundingClientRect(); return Math.abs(mid(r) - mid(R)) > 4 || r.top < R.top - 0.5 || r.bottom > R.bottom + 0.5 || r.left < R.left - 0.5 || r.right > R.right + 0.5; });
      const home = document.querySelector('#tbHome').getBoundingClientRect();
      return { h: R.height, spill: tb.scrollWidth - tb.clientWidth, n: items.length, home: home.width > 60 && home.left >= R.left && items.includes(document.querySelector('#tbHome')), off: off.map((e) => (e.id || e.className || e.tagName) + '@' + Math.round(e.getBoundingClientRect().top) + ',' + Math.round(e.getBoundingClientRect().right)), genRight: Math.round(document.querySelector('#bDraftTop').getBoundingClientRect().right), w: innerWidth };
    });
    for (const [w, h] of [[1280, 800], [1600, 900], [1920, 1080]]) {
      await page.setViewport({ width: w, height: h }); await sleep(400);
      const r = await row();
      assert.ok(r.h <= 44, `${w}: header ${r.h} px high`); assert.ok(r.n >= 10, `${w}: header items ${r.n}`);
      assert.deepEqual(r.off, [], `${w}: items off the one row`); assert.ok(r.spill <= 0, `${w}: header spills ${r.spill} px`);
      assert.ok(r.genRight <= r.w, `${w}: Generate inside the window`); assert.ok(r.home, `${w}: logo and 3DBE fully shown`);
    }
    // a long project name is shortened, it never pushes the row into a second line
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluate(() => { document.querySelector('#tbBrand .sub').textContent = 'A very long project name that goes on and on and on'; }); await sleep(200);
    { const r = await row(); assert.deepEqual(r.off, [], '1280 with a long name'); assert.ok(r.spill <= 0 && r.h <= 44, '1280 with a long name: one row'); }
    // review M1: below 1100 px Generate keeps its label (an old upstream rule hid it and showed a short label that is gone)
    await page.setViewport({ width: 1100, height: 800 }); await sleep(400);
    { const g = await page.evaluate(() => { const l = document.querySelector('#bDraftTop .lbl'), r = l && l.getBoundingClientRect(), b = document.querySelector('#bDraftTop').getBoundingClientRect();
        return { rects: l ? l.getClientRects().length : 0, w: r ? r.width : 0, right: b.right, inner: innerWidth, title: document.querySelector('#bDraftTop').title }; });
      assert.ok(g.rects > 0 && g.w > 20, '1100: the Generate label is shown (' + JSON.stringify(g) + ')'); assert.ok(g.right <= g.inner, '1100: Generate inside the window'); assert.match(g.title, /^Generate \(paid\)/);
      for (const w of [1100, 1024]) { await page.setViewport({ width: w, height: 768 }); await sleep(300); const r = await row(); assert.deepEqual(r.off, [], w + ': items off the row'); assert.ok(r.spill <= 0, w + ': header spills ' + r.spill); assert.ok(r.home, w + ': logo and 3DBE fully shown'); assert.ok(r.genRight <= r.w, w + ': Generate inside'); } }
    await page.setViewport({ width: 1600, height: 900 }); await sleep(300);
    // review L1: the File menu button has a name
    assert.equal(await page.evaluate(() => document.querySelector('#ddFile').getAttribute('aria-label')), 'File');

    // AK20: logo (loaded, at most 24 px), "3DBE" as one link to the start screen, then Back; tab title
    const brand = await page.evaluate(() => { const a = document.querySelector('#tb #tbHome'), img = a && a.querySelector('img'); if (!a || !img) return null; const u = new URL(a.href, location.href);
      return { path: u.pathname, search: u.search, text: a.textContent.trim(), loaded: img.complete && img.naturalWidth > 0, h: img.getBoundingClientRect().height, src: img.getAttribute('src'), next: document.querySelector('#tbBrand').nextElementSibling.id, first: document.querySelector('#tb').firstElementChild.id, title: document.title }; });
    assert.ok(brand, 'logo link in the header');
    assert.equal(brand.path, '/index.html'); assert.equal(brand.search, '', 'the link opens the start screen');
    assert.equal(brand.text, '3DBE'); assert.ok(brand.loaded, 'logo loaded: ' + brand.src); assert.ok(brand.h > 0 && brand.h <= 24, 'logo height ' + brand.h);
    assert.equal(brand.first, 'tbBrand'); assert.equal(brand.next, 'bBack', 'Back right after the name');
    assert.match(brand.title, /3DBE/); assert.match(brand.title, /3D Blockout Editor/);
    // About names the original
    await page.evaluate(() => document.querySelector('#tnGear').click()); await sleep(300);
    const about = await page.evaluate(() => document.querySelector('#tnSetPanel').textContent);
    assert.match(about, /3DBE · 3D Blockout Editor/); assert.match(about, /Based on Seedance 3D Blockout Editor by Sirio Berati \(Apache-2\.0\)/);
    await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(150);

    // AK21: big view and the four layouts are visible buttons in the header, not in a menu
    const vis = await page.evaluate(() => { const ok = (e) => !!e && !!e.closest('#tb') && !e.closest('.pop') && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
      return { big: ['bL3d', 'bLplan', 'bLcam'].map((id) => [id, ok(document.getElementById(id)), document.getElementById(id).textContent.trim()]), lay: [...document.querySelectorAll('#tb [data-preset]')].map((b) => [b.dataset.preset, ok(b), b.title]), sel: !!document.querySelector('#tb #sLayout'),
        view: [...document.querySelectorAll('#ddView + .pop button')].map((b) => b.id || b.dataset.ov) }; });
    assert.deepEqual(vis.big.map(([id, ok, txt]) => [id, ok, txt]), [['bL3d', true, '3D'], ['bLplan', true, 'Plan'], ['bLcam', true, 'Camera']]);
    assert.deepEqual(vis.lay.map(([p, ok]) => [p, ok]), [['editor', true], ['focus', true], ['player', true], ['sbs', true]]);
    assert.ok(vis.lay.every(([, , tip]) => /layout/i.test(tip)), 'layout buttons say so in the tooltip');
    assert.ok(vis.sel, 'the layout select stays in the header (saved state, Settings mirror it)');
    assert.deepEqual(vis.view, ['bLink', 'bFollow', 'path', 'keys', 'frustum', 'subjects', 'xray', 'bLanesS', 'bLanesM', 'bLanesL', 'bResetLayout'], 'one View menu with the toggles, All lanes (D32) and Reset layout (ADR 0012)');
    const st = () => page.evaluate(() => ({ layout: window.ED.S.layout, sel: document.querySelector('#sLayout').value, on: ['bL3d', 'bLplan', 'bLcam'].filter((id) => document.getElementById(id).classList.contains('on')), pre: [...document.querySelectorAll('#tb [data-preset]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.preset) }));
    await page.click('#bLplan'); await sleep(150);
    assert.deepEqual(await st(), { layout: 'plan', sel: 'editor', on: ['bLplan'], pre: ['editor'] });
    await sleep(300);   // review L1: the pressed state is told to screen readers too
    assert.deepEqual(await page.evaluate(() => ['bL3d', 'bLplan', 'bLcam'].map((id) => document.getElementById(id).getAttribute('aria-pressed'))), ['false', 'true', 'false']);
    await page.click('#tb [data-preset="focus"]'); await sleep(150);
    assert.deepEqual(await st(), { layout: 'plan', sel: 'focus', on: ['bLplan'], pre: ['focus'] }, 'Focus keeps the chosen main view (round 8, D62)');
    await press(page, { key: '1', code: 'Digit1' }); await sleep(400);
    assert.deepEqual(await st(), { layout: '3d', sel: 'focus', on: ['bL3d'], pre: ['focus'] }, 'key 1 still works and the layout stays (D62)');
    await page.click('#tb [data-preset="editor"]'); await sleep(150);
    await press(page, { key: 'Tab', code: 'Tab' }); await sleep(150); assert.equal((await st()).layout, 'plan', 'Tab cycles');
    await press(page, { key: '3', code: 'Digit3' }); await sleep(150); assert.equal((await st()).layout, 'cam', 'key 3');
    await press(page, { key: '2', code: 'Digit2' }); await sleep(150); assert.equal((await st()).layout, 'plan', 'key 2');
    await page.click('#bL3d'); await sleep(150);

    // AK22: exactly one visible Generate in the editor, in the header, model-neutral; it opens the draft dialog
    const gen = await page.evaluate(() => { const shown = (e) => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden';
      const hits = [...document.querySelectorAll('#ed button, #ed a, #ed [role="button"]')].filter((e) => shown(e) && /generate/i.test(e.textContent));
      const copy = document.getElementById('bDraft');
      return { hits: hits.map((e) => e.id + ':' + e.textContent.trim()), inTb: hits.length === 1 && !!hits[0].closest('#tb'), copy: !!copy, copyShown: !!copy && shown(copy), page: !!document.querySelector('#shPages [data-page="generate"]'),
        seedance: [...document.querySelectorAll('#tb [title], #toolStrip [title], #shPages [title]')].filter((e) => /seedance/i.test(e.title) && !e.closest('#shCredit')).map((e) => e.id || e.className) }; });   // the credit names the original project, not the model (brand/README.md)
    assert.deepEqual(gen.hits, ['bDraftTop:Generate']); assert.ok(gen.inTb, 'Generate sits in the header');
    assert.ok(gen.copy && !gen.copyShown, 'the camera-view copy keeps its id but is not shown'); assert.equal(gen.page, false, 'no Generate page item');
    assert.deepEqual(gen.seedance, [], 'tooltips name the video model neutrally');
    assert.equal(await page.evaluate(() => { const g = document.querySelector('#bDraftTop').parentElement, n = g.nextElementSibling; return g.lastElementChild.id === 'bDraftTop' && g.firstElementChild.id === 'bExport' && !!n && n.id === 'tnHost' && (!n.nextElementSibling || n.nextElementSibling.hidden); }), true, 'right end: Export blockout, Generate, Settings last (round 8, D56; round 9, D72)');
    await page.click('#bDraftTop'); await sleep(500);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#draft')).display !== 'none'), true, 'draft dialog open');
    await page.evaluate(() => window.ED.draft.close()); await sleep(200);

    // AK20: a click on the logo saves first and opens the start screen
    await page.evaluate(() => { window.__putNow = () => { sessionStorage.setItem('put-before-home', '1'); }; });
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('#tbHome')]);
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/index.html');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('put-before-home')), '1', 'saved before leaving');
    await page.waitForSelector('#st', { timeout: 15000 });
    assert.match(await page.evaluate(() => document.title), /3DBE · 3D Blockout Editor/, 'start screen tab title');
    assert.match(await page.evaluate(() => document.querySelector('#st').textContent), /3DBE\s*vio edition\s*3D Blockout Editor/, 'start screen heading (D137: the brand with its edition, then the name)');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

test('tool row (AK23, AK45): the camera tools and the transport in one row above the timeline, gizmo, auto-key and key state visible', { timeout: 120000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1712, height: 1000 });
    const D19 = ['bRot', 'bMove', 'bSpace', 'bKey', 'bAuto', 'bDelK', 'bSplit', 'bZoom', 'bZoomReset', 'bMoves', 'bTrack', 'iLook', 'iLevel', 'iReset', 'bFrame'];
    // UX round 4 (D33): a tool sits in the row, or (when the row is full) in its "More" menu; never anywhere else. Round 8 (D57):
    // the camera aids and Local axes sit in the page bar below (or its More), as direct buttons too
    const where = `window.__where = (id) => { const e = document.getElementById(id); if (!e) return 'missing'; const row = e.closest('#toolStrip, #shPages'); if (!row) return 'outside'; const s = row.getBoundingClientRect();
      if (e.closest('.ts-more .pop, .pb-more .pop')) return 'more'; if (e.closest('.pop')) return 'in a menu'; const b = e.getBoundingClientRect();
      return e.getClientRects().length && b.width > 0 && b.left >= -0.5 && b.right <= innerWidth + 0.5 && b.top >= s.top - 0.5 && b.bottom <= s.bottom + 0.5 ? 'ok' : 'not visible ' + Math.round(b.left) + ',' + Math.round(b.right); };`;
    await page.evaluate(where);
    const got = await page.evaluate((ids) => { const strip = document.querySelector('#toolStrip'), s = strip.getBoundingClientRect();
      return { where: ids.map((id) => [id, window.__where(id)]), next: strip.nextElementSibling && strip.nextElementSibling.id, tr: getComputedStyle(document.querySelector('#tr')).display, h: s.height,
        once: ids.filter((id) => document.querySelectorAll('#' + id).length !== 1), animate: window.__where('bAnimate'), animateTxt: document.getElementById('bAnimate').textContent.trim(), autoTxt: document.getElementById('bAuto').textContent.replace(/\s+/g, ' ').trim(),
        clean: ['bSmooth', 'bSimplify'].map((id) => [window.__where(id), (document.getElementById(id) || {}).textContent]), ddKeys: !!document.getElementById('ddKeys'),
        badges: Object.fromEntries(ids.map((id) => [id, (document.querySelector('#' + id + ' kbd') || {}).textContent || null])), titles: Object.fromEntries(ids.map((id) => [id, document.getElementById(id).title])) }; }, D19);
    // at 1712 px only the first ones to go (D33: Zoom, Local axes, Fit 30 s, length) may sit in More
    assert.deepEqual(got.where.filter(([id, w]) => w !== 'ok' && !(id === 'bSpace' && w === 'more')), [], 'D19 tools as direct, visible buttons in the row');
    assert.equal(got.next, 'tl', 'row right above the timeline'); assert.equal(got.tr, 'none', 'the old transport row is empty and hidden (its id stays)');
    assert.ok(got.h <= 40, 'row height ' + got.h);
    assert.deepEqual(got.once, [], 'every id once (Look at, Level, Reset moved, not copied)');
    assert.equal(got.animate, 'ok', 'Animate is its own state (S.animate), shown beside Auto-key (S.autoKey)');
    assert.match(got.animateTxt, /^Animate/); assert.match(got.autoTxt, /^Auto-key/);
    assert.ok(got.ddKeys, 'the Clean up menu button keeps its id');
    assert.deepEqual(got.clean.map(([w]) => w), ['ok', 'ok'], 'Clean up: its two items are direct buttons (D33): ' + JSON.stringify(got.clean)); assert.match(got.clean[0][1], /^Smooth/); assert.match(got.clean[1][1], /^Simplify/);
    // letter badges in the tool row; the page bar's camera aids name their key in the tooltip (round 8, D57)
    const BADGE = { bRot: 'E', bMove: 'W', bKey: 'K', bAuto: 'A' }, TIPKEY = { bTrack: 'T', iLook: 'L', iReset: '0', bFrame: 'F', bSplit: 'C', bMoves: 'M' };
    for (const [id, k] of Object.entries(BADGE)) { assert.equal(got.badges[id], k, id + ' letter badge'); assert.ok(got.titles[id].includes(k), id + ' tooltip names ' + k + ': ' + got.titles[id]); }
    for (const [id, k] of Object.entries(TIPKEY)) assert.ok(got.titles[id].includes(k), id + ' tooltip names ' + k + ': ' + got.titles[id]);
    for (const s of SHORTCUTS) for (const id of s.ids || []) if (D19.includes(id)) assert.ok(got.titles[id].includes(s.keys[0]), id + ' tooltip: ' + got.titles[id]);
    // the active gizmo mode is marked: W then E
    const mode = () => page.evaluate(() => ['bMove', 'bRot'].map((id) => { const e = document.getElementById(id); return [id, e.classList.contains('on'), getComputedStyle(e).backgroundColor]; }));
    await press(page, { key: 'w', code: 'KeyW' }); await page.waitForFunction((a, b) => { const al = (id) => { const m = getComputedStyle(document.getElementById(id)).backgroundColor.match(/[d.]+/g) || []; return m.length > 3 ? +m[3] : (m.length ? 1 : 0); }; return al(a) > 0.1 && al(b) < 0.02; }, { timeout: 4000 }, 'bMove', 'bRot').catch(() => {}); let m = await mode();   // the fill fades in .16 s; a busy headless tab can lag
    assert.deepEqual(m.map(([id, on]) => [id, on]), [['bMove', true], ['bRot', false]]); assert.ok(alphaOf(m[0][2]) > 0.1, 'Move visibly marked'); assert.ok(alphaOf(m[1][2]) < 0.02, 'Rotate not marked');
    await press(page, { key: 'e', code: 'KeyE' }); await page.waitForFunction((a, b) => { const al = (id) => { const m = getComputedStyle(document.getElementById(id)).backgroundColor.match(/[d.]+/g) || []; return m.length > 3 ? +m[3] : (m.length ? 1 : 0); }; return al(a) > 0.1 && al(b) < 0.02; }, { timeout: 4000 }, 'bRot', 'bMove').catch(() => {}); m = await mode();
    assert.deepEqual(m.map(([id, on]) => [id, on]), [['bMove', false], ['bRot', true]]); assert.ok(alphaOf(m[1][2]) > 0.1, 'Rotate visibly marked'); assert.ok(alphaOf(m[0][2]) < 0.02, 'Move not marked');
    // review L1: .on is mirrored into aria-pressed (within the 250 ms tick)
    const pressed = () => page.evaluate(() => Object.fromEntries(['bRot', 'bMove', 'bAuto', 'bAnimate', 'bTrack'].map((id) => [id, document.getElementById(id).getAttribute('aria-pressed')])));
    await sleep(350); assert.deepEqual(await pressed(), { bRot: 'true', bMove: 'false', bAuto: 'true', bAnimate: 'false', bTrack: 'false' });
    await press(page, { key: 't', code: 'KeyT' }); await sleep(350); assert.equal((await pressed()).bTrack, 'true', 'picking a subject');
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(350); assert.equal((await pressed()).bTrack, 'false');
    // one auto-key control (D33): the record dot on the button (red when on, dim when off); the old chip only tells screen readers
    const auto = () => page.evaluate(() => { const d = document.querySelector('#bAuto .ts-rec'), c = document.querySelector('#tsAuto'), red = (() => { const i = document.createElement('i'); i.style.color = 'var(--t-rec)'; document.body.appendChild(i); const v = getComputedStyle(i).color; i.remove(); return v; })();
      const seen = [...document.querySelectorAll('#toolStrip *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 2 && [...e.childNodes].some((n) => n.nodeType === 3 && /auto-key/i.test(n.textContent))).map((e) => e.id || e.parentElement.id);
      return { on: window.ED.S.autoKey, dot: d ? getComputedStyle(d).backgroundColor : null, red, chip: c ? c.textContent.trim() : null, chipW: c ? c.getBoundingClientRect().width : null, role: c && c.getAttribute('role'), seen }; });
    let a = await auto(); assert.equal(a.on, true); assert.equal(a.dot, a.red, 'record dot red while auto-key is on'); assert.equal(a.chip, 'Auto-key on'); assert.ok(a.chipW <= 1 && a.role === 'status', 'the chip is for screen readers only');
    assert.deepEqual(a.seen, ['bAuto'], 'one visible auto-key control');
    await press(page, { key: 'a', code: 'KeyA' }); await sleep(400); a = await auto();
    assert.equal(a.on, false); assert.notEqual(a.dot, a.red, 'dot dim when off'); assert.equal(a.chip, 'Auto-key off');
    await press(page, { key: 'a', code: 'KeyA' }); await sleep(400); a = await auto(); assert.equal(a.chip, 'Auto-key on'); assert.equal(a.dot, a.red);
    // tracking chip: shown only while the playhead sits inside a tracking block
    const chip = () => page.evaluate(() => { const c = document.querySelector('#tsTrack'); return { now: !!(window.ED.trackNow && window.ED.trackNow()), shown: !!c && !c.hidden && c.getClientRects().length > 0, text: c ? c.textContent.trim() : null, inChips: !!c && c.parentElement.id === 'tsChips' }; });
    await page.evaluate(() => window.ED.seek(0.5)); await sleep(400); let c = await chip(); assert.equal(c.shown, c.now, 'chip follows the tracking state'); assert.ok(c.inChips);
    await page.evaluate(() => { const subj = Object.keys(window.ED.P.SUBJ).find((n) => window.ED.P.SUBJ[n] && window.ED.P.subjVis(n).length), t = window.ED.P.storyOf(window.ED.S.pt); window.trackKeys.get().push({ subj, a: t - 0.5, b: t + 0.5, __test: 1 }); });
    await sleep(400); c = await chip(); assert.equal(c.now, true); assert.equal(c.shown, true); assert.equal(c.text, 'Tracking overrides keys here');
    await page.evaluate(() => { const L = window.trackKeys.get(); L.splice(L.findIndex((k) => k.__test), 1); }); await sleep(400); c = await chip(); assert.equal(c.shown, false);
    // key state: a diamond beside Set key, hollow off a key, filled on one; the arrows beside it jump like [ and ]
    const dia = () => page.evaluate(() => { const d = document.querySelector('#tsKeyDot'); return { here: window.ED.keyHere(), on: !!d && d.classList.contains('on'), inStrip: !!d && !!d.closest('#toolStrip'), fill: d ? getComputedStyle(d).backgroundColor : null, next: (document.querySelector('#tsKeyDot') || {}).nextElementSibling && document.querySelector('#tsKeyDot').nextElementSibling.id, prev: (document.querySelector('#tsKeyDot') || {}).previousElementSibling && document.querySelector('#tsKeyDot').previousElementSibling.id }; });
    await page.evaluate(() => window.ED.seek(1.37)); await sleep(400); let d = await dia();
    assert.ok(d.inStrip, 'diamond in the row'); assert.deepEqual([d.prev, d.next], ['tsPrevK', 'tsNextK']);
    if (d.here) { await page.evaluate(() => window.ED.seek(1.41)); await sleep(400); d = await dia(); }
    assert.equal(d.here, false); assert.equal(d.on, false); assert.equal(alphaOf(d.fill), 0, 'hollow off a key');
    await page.evaluate(() => window.ED.setKeyHere()); await sleep(400); d = await dia();
    assert.equal(d.here, true); assert.equal(d.on, true, 'filled on a key'); assert.ok(alphaOf(d.fill) > 0.5);
    assert.equal(await page.evaluate(() => document.querySelector('#tsKeyDot').nextElementSibling.nextElementSibling.id), 'bKey', 'the key state sits next to Set key');
    const jump = (sel) => page.evaluate((s) => { window.ED.seek(0); document.querySelector(s).click(); return window.ED.S.pt; }, sel);
    assert.equal(await jump('#tsNextK'), await jump('#bNextK'), 'next-key arrow = ]'); assert.ok(await jump('#tsNextK') > 0);
    const back = (sel) => page.evaluate((s) => { window.ED.seek(29); document.querySelector(s).click(); return window.ED.S.pt; }, sel);
    assert.equal(await back('#tsPrevK'), await back('#bPrevK'), 'previous-key arrow = [');
    assert.ok(await page.evaluate(() => document.querySelector('#tsPrevK').title.includes('[') && document.querySelector('#tsNextK').title.includes(']')));
    // narrower (review L3, D33): one row that never spills; Clean up, the keys, Play and + Note stay in it, the rest is in the row or in More
    await page.evaluate(() => { const subj = Object.keys(window.ED.P.SUBJ).find((n) => window.ED.P.SUBJ[n] && window.ED.P.subjVis(n).length), t = window.ED.P.storyOf(window.ED.S.pt); window.trackKeys.get().push({ subj, a: t - 0.5, b: t + 0.5, __test: 1 }); });
    const KEEP = ['tsPrevK', 'tsKeyDot', 'tsNextK', 'bKey', 'bAuto', 'bAnimate', 'bDelK', 'bSmooth', 'bSimplify', 'bPlay', 'bNote', 'bRot', 'bMove'];
    for (const w of [1280, 1199, 1024]) {
      await page.setViewport({ width: w, height: 768 }); await sleep(500);
      const n = await page.evaluate((ids, keep) => ({ bad: ids.map((id) => [id, window.__where(id)]).filter(([id, x]) => x !== 'ok' && !(x === 'more' && !keep.includes(id))), spill: document.querySelector('#toolStrip').scrollWidth - document.querySelector('#toolStrip').clientWidth,
        track: window.__where('tsTrack'), tip: document.getElementById('tsTrack').title }), [...D19, ...KEEP], KEEP);
      assert.deepEqual(n.bad, [], w + ': in the row, or in More'); assert.ok(n.spill <= 0, w + ': row spills ' + n.spill);
      assert.equal(n.track, 'ok', w + ': the tracking chip stays on screen'); assert.match(n.tip, /tracking/i, w + ': its words in the tooltip');
    }
    await page.evaluate(() => { const L = window.trackKeys.get(); L.splice(L.findIndex((k) => k.__test), 1); });
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

test('page bar (AK24, AK25): one flat row with icons beside labels, no Generate, right-click for icons only; 40 px more for views and timeline', { timeout: 120000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1712, height: 1000 });
    // AK25: at 461db32 the header was 97 px and the page bar 47 px high at this size; the transport row (50 px) is part of the tool row since round 4 (D33)
    const H = await page.evaluate(() => Object.fromEntries(['#tb', '#toolStrip', '#shPages', '#views', '#tl'].map((s) => [s, document.querySelector(s).getBoundingClientRect().height])));
    console.log('# heights at 1712 x 1000: ' + JSON.stringify(H));
    assert.ok(H['#tb'] + H['#shPages'] + H['#toolStrip'] <= 97 + 47 + 50 - 40, 'chrome rows ' + JSON.stringify(H));
    // AK24
    // round 9 (D65): no page buttons; the bar's tools show an icon beside a short word (those that keep it at 1712), Scene is the header's Scenes
    const bar = () => page.evaluate(() => { const b = document.querySelector('#shPages'), btns = ['bSplit', 'bTrack', 'iLook', 'bFrame', 'bSpace', 'bSimple'].map((id) => document.getElementById(id));
      return { h: b.getBoundingClientRect().height, ids: [...b.querySelectorAll('[data-page]')].map((x) => x.dataset.page), icons: b.classList.contains('icons'),
        items: btns.map((x) => { const s = x.querySelector('svg').getBoundingClientRect(), l = x.querySelector('.pb-w'), lr = l.getBoundingClientRect();
          return { id: x.id, label: getComputedStyle(l).display !== 'none' && lr.width > 0, beside: lr.width > 0 && Math.abs((s.top + s.bottom) / 2 - (lr.top + lr.bottom) / 2) <= 3 && s.right <= lr.left, title: x.title }; }) }; });
    await page.waitForFunction(() => ['bSplit', 'bTrack', 'iLook', 'bFrame', 'bSpace', 'bSimple'].every((id) => { const x = document.getElementById(id); return x && x.closest('#shPages') && x.querySelector('svg') && x.querySelector('.pb-w'); }), { timeout: 20000 });
    let b = await bar();
    assert.ok(b.h <= 34, 'page bar ' + b.h + ' px'); assert.deepEqual(b.ids, [], 'no page buttons: the camera aids and View are tools (round 8, D57; round 9, D65)');
    for (const it of b.items) { assert.ok(it.beside, it.id + ': icon beside the word'); assert.ok(it.title, it.id + ' tooltip'); }
    { const sc = await page.evaluate(() => [document.querySelector('#bScenes').getAttribute('aria-pressed'), String(!document.querySelector('#shLib').hidden)]); assert.equal(sc[0], sc[1], 'the Scenes button in the header tells the panel state'); }
    // right-click: icons only, kept in localStorage, and back
    const rc = () => page.evaluate(() => document.querySelector('#shPages').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 990 })));
    assert.equal(await rc(), false, 'the browser menu does not open'); await sleep(150);
    b = await bar(); assert.equal(b.icons, true); assert.ok(b.items.every((x) => !x.label && x.title), 'icons only, the name stays in the tooltip');
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-pages-labels')), '0');
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.querySelector('#shPages') && window.ED && document.querySelector('#shPages #bSimple .pb-w') && document.querySelector('#shPages #bFrame svg'), { timeout: 30000 }); await sleep(300);
    b = await bar(); assert.equal(b.icons, true, 'kept after a reload');
    await rc(); await sleep(150); b = await bar(); assert.equal(b.icons, false); assert.ok(b.items.every((x) => x.label));
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-pages-labels')), '1');
    // review L2: Settings · Reset layout and view settings also forgets the page bar and scene panel choices
    await page.evaluate(() => { localStorage.setItem('s3dbe-pages-labels', '0'); localStorage.setItem('s3dbe-shell-lib', '0'); document.querySelector('#tnGear').click(); }); await sleep(300);
    const kept = await page.evaluate(() => { document.querySelector('#tsReset').click(); return ['s3dbe-pages-labels', 's3dbe-shell-lib', 's3dbe-theme'].map((k) => localStorage.getItem(k)); });
    assert.deepEqual(kept, [null, null, 'nebula'], 'layout keys cleared, the theme stays');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

test('UX round 2: header, tool strip and page bar readable in every theme, the camera view says what it is for', { timeout: 240000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const fails = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900, theme: id });
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), id);
      await page.evaluate(() => window.ED.seek(1.37)); await sleep(300);
      await page.evaluate(() => { window.__roots = '#tb, #toolStrip, #shPages'; }); const bad = await page.evaluate(READABLE); if (bad.length) fails[id] = bad;
      if (id === 'nebula') assert.match(await page.evaluate(() => document.querySelector('#vCam .tag').title || document.querySelector('#vCam .tag').textContent), /Final shot · what the model gets/);
      assert.deepEqual(errs, [], id);
      await page.close();
    }
    assert.deepEqual(fails, {}, 'text below 3:1 against its background');
  } finally { await browser.close(); await srv.close(); }
});

test('help: a filter above the shortcut table hides rows that do not match, typing in it fires no shortcut, Esc clears and closes', { timeout: 120000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    await page.waitForFunction(() => window.TLE, { timeout: 30000 }); const ALL = (await import('../timeline-edit.js')).withRows(SHORTCUTS);   // D117: timeline-edit.js adds its rows to the overlay once it has loaded (they are not in shortcuts.js: start budget)
    await page.evaluate(() => window.ED.toggleHelp(true)); await sleep(200);
    const rows = () => page.evaluate(() => ({ shown: [...document.querySelectorAll('#help .sc-row')].filter((r) => !r.hidden && getComputedStyle(r).display !== 'none').map((r) => r.querySelector('.sc-what').textContent), all: document.querySelectorAll('#help .sc-row').length,
      groups: [...document.querySelectorAll('#help .sc-g')].filter((g) => !g.hidden && getComputedStyle(g).display !== 'none').map((g) => g.textContent), open: getComputedStyle(document.querySelector('#help')).display === 'block', val: (document.querySelector('#help .sc-filter') || {}).value }));
    assert.ok(await page.evaluate(() => { const f = document.querySelector('#help .sc-filter'), r = document.querySelector('#help .sc-row'); return !!f && !!(f.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'filter field above the table');
    const before = await page.evaluate(() => ({ auto: window.ED.S.autoKey, pick: !!window.ED.S.pick, keys: window.ED.KL().length, mode: window.ED.S.mode, layout: window.ED.S.layout }));
    await page.focus('#help .sc-filter'); await page.keyboard.type('track');
    const want = ALL.filter((s) => (s.keys.join(' ') + ' ' + s.what).toLowerCase().includes('track')).map((s) => s.what);
    let r = await rows(); assert.deepEqual(r.shown, want); assert.ok(want.length >= 1 && want.length < ALL.length);
    assert.deepEqual(r.groups, [...new Set(ALL.filter((s) => want.includes(s.what)).map((s) => s.group))], 'empty groups hidden');
    assert.deepEqual(await page.evaluate(() => ({ auto: window.ED.S.autoKey, pick: !!window.ED.S.pick, keys: window.ED.KL().length, mode: window.ED.S.mode, layout: window.ED.S.layout })), before, 'typing fired no editor shortcut');
    await page.keyboard.press('Escape'); await sleep(150); r = await rows();
    assert.equal(r.val, ''); assert.equal(r.shown.length, r.all, 'all rows back'); assert.equal(r.open, false, 'Esc closes the help');
    assert.equal(r.all, ALL.length);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- states (phase 3 step 6, AK11)
// state-ui.js watches every request to the helper. When one fails (or the first check at load), one banner shows
// "helper not reachable" with Retry on every page; loading, empty and error messages share one style.
test('states: stateHTML gives one style per kind and escapes the text', async () => {
  const { stateHTML } = await import('../state-ui.js');
  const l = stateHTML('loading', 'Loading <x>'), e = stateHTML('error', 'Broke & "gone"'), m = stateHTML('empty', 'Nothing yet');
  assert.match(l, /class="st-msg st-loading"/); assert.match(l, /role="status"/); assert.match(l, /Loading &lt;x&gt;/);
  assert.match(e, /class="st-msg st-error"/); assert.match(e, /role="alert"/); assert.match(e, /Broke &amp; &quot;gone&quot;/);
  assert.match(m, /class="st-msg st-empty"/);
  assert.throws(() => stateHTML('weird', 'x'));
});

test('states: the helper banner shows on every page when the helper does not answer, Retry clears it, readable in every theme', { timeout: 240000 }, async (t) => {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { return t.skip('browser.mjs: ' + e.message); }
  let browser; try { browser = await launchBrowser(); } catch (e) { return t.skip('no Chrome: ' + e.message); }
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1600, height: 900 });
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.evaluateOnNewDocument(() => {   // the helper: down until the test says up; never the real one on 5812
      const f = window.fetch; window.__up = false;
      window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
        if (!window.__up) return Promise.reject(new TypeError('Failed to fetch'));
        const p = s.slice(21).split('?')[0], body = /\/api\/(projects|drafts)$/.test(p) ? [] : {};
        return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })); };
    });
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('pov-editor-seen', '1'); localStorage.setItem('pov-welcome-v1', '1'); });
    const banner = () => page.evaluate(() => { const b = document.querySelector('#stBanner'); return b && !b.hidden && getComputedStyle(b).display !== 'none' ? b.textContent : null; });
    const PAGES = { start: '/index.html', editor: '/index.html?editor=1&project=street-pov', build: '/build.html?project=street-pov', generations: '/generations.html' };
    for (const [name, url] of Object.entries(PAGES)) {
      await page.goto(srv.url + url, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => { const b = document.querySelector('#stBanner'); return b && !b.hidden; }, { timeout: 30000 }).catch(() => {});
      const txt = await banner(); assert.ok(txt, name + ': banner shown');
      assert.match(txt, /not reachable/i, name); assert.match(txt, /Retry/, name); assert.match(txt, /npm start/, name);
      if (name === 'generations' || name === 'build') { await page.waitForFunction(() => document.querySelector('#host .st-msg'), { timeout: 15000 }); assert.equal(await page.evaluate(() => !!document.querySelector('#host .st-msg.st-error')), true, name + ': error in the common style'); }
      if (name === 'editor') { await page.waitForFunction(() => document.querySelector('#shLib .st-msg.st-error'), { timeout: 15000 }).catch(() => {}); assert.equal(await page.evaluate(() => !!document.querySelector('#shLib .st-msg.st-error')), true, 'scene panel: error in the common style'); }
      // Retry while still down keeps the banner; Retry once the helper answers clears it and tells the page
      await page.evaluate(() => { window.__upSeen = 0; addEventListener('helper-up', () => window.__upSeen++); document.querySelector('#stBanner button').click(); });
      await new Promise((ok) => setTimeout(ok, 400)); assert.ok(await banner(), name + ': still down, banner stays');
      await page.evaluate(() => { window.__up = true; document.querySelector('#stBanner button').click(); });
      await page.waitForFunction(() => document.querySelector('#stBanner').hidden, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.__upSeen), 1, name + ': helper-up fired once');
    }
    const fails = {};
    for (const { id } of THEMES) {
      await page.evaluate((v) => localStorage.setItem('s3dbe-theme', v), id);
      await page.goto(srv.url + '/generations.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => { const b = document.querySelector('#stBanner'); return b && !b.hidden && document.querySelector('#host .st-msg'); }, { timeout: 30000 });
      await page.evaluate(() => { window.__roots = '#stBanner, #host .st-msg'; }); const bad = await page.evaluate(READABLE); if (bad.length) fails[id] = bad;
    }
    assert.deepEqual(fails, {}, 'banner or state text below 3:1');
    assert.deepEqual(errs.filter((m) => /state|banner|shortcut/i.test(m)), []);
  } finally { await browser.close(); await srv.close(); }
});
