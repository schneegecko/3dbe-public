// UX round 3, layout part (spec D22 to D25, AK27 to AK30, AK37; ADR 0012): the theme button, the scene panel that folds,
// the five splits and the floating windows, in the real editor page. Fork file. Needs Chrome or Edge (browser.mjs).
// The helper never runs here: its project list is answered, every other call gets a plain 404 (never the real 5812).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/__fw.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(FW_PAGE); } if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
// a bare page with one window, for the options only Lucia's window uses so far (resize at the corner, minimise to a bubble)
const FW_PAGE = '<!doctype html><meta charset=utf-8><style>body{margin:0;font:13px system-ui}#win{position:fixed;left:100px;top:80px;width:400px;height:300px;background:#222;color:#eee;border:1px solid #888}#win[hidden]{display:none}.fw-head{height:32px;background:#333}</style><div id=win><div class=fw-head><b>Lucia</b> <button id=mn>_</button></div><p>body</p></div><script type=module>import * as W from "./windows-ui.js"; window.W = W; window.api = W.makeFloating(document.getElementById("win"), "test", { resize: { w: 300, h: 200 }, minimise: { label: "Lucia", html: "<b>L</b>" } }); document.getElementById("mn").onclick = () => window.api.minimise();</script>';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
async function browserOr(t) {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; }
  try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}
async function openEditor(browser, srv, { width = 1600, height = 900, theme = 'nebula', keep = false } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((list) => {
    const f = window.fetch; window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      return Promise.resolve(s.endsWith('/api/projects') ? new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })); };
  }, LIST);
  if (!keep) {
    await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  }
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await ready(page);
  return { page, errs };
}
const ready = async (page) => { await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && ['#bDraftTop', '#tnGear', '#toolStrip', '#shPages', '#fwSplitTl', '#bResetLayout', '#spPop'].every((s) => document.querySelector(s)), { timeout: 30000 }); await sleep(400); };
const reload = async (page) => { await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page); };
const press = (page, o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
/** drags from a point of `sel` (fx, fy: share of its box, or px when > 1) by dx, dy with the mouse (pointer events) */
async function drag(page, sel, dx, dy, { fx = 0.5, fy = 0.5 } = {}) {
  const b = await box(page, sel), x = b.x + (fx > 1 ? fx : b.w * fx), y = b.y + (fy > 1 ? fy : b.h * fy);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up(); await sleep(150);
}
const stored = (page, k) => page.evaluate((x) => JSON.parse(localStorage.getItem(x) || 'null'), k);
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
// contrast (WCAG): the same formula as theme.test.mjs
const RATIO = `window.__ratio = (a, b) => { const rgb = (s) => { const m = String(s).match(/rgba?\\(([^)]+)\\)/); const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return p; };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  const [x, y] = [L(rgb(a)), L(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };`;

// ---------------------------------------------------------------- AK27
test('theme button (AK27): one dot, the five themes by name, keyboard, Settings and Shift+D, header at least 60 px narrower', { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    const sw = await page.evaluate(() => { const s = document.querySelector('#tb .th-sw'), b = s.querySelector('.th-btn'); return { w: s.getBoundingClientRect().width, n: s.querySelectorAll('button').length, dots: document.querySelectorAll('.th-dot').length, sw: b.style.getPropertyValue('--sw'), title: b.title, popup: b.getAttribute('aria-haspopup') }; });
    assert.equal(sw.n, 1); assert.equal(sw.dots, 0, 'the five dots are gone'); assert.equal(sw.popup, 'menu');
    assert.equal(sw.sw, THEMES.find((x) => x.id === 'nebula').swatch, 'the dot shows the active theme'); assert.match(sw.title, /Nebula/);
    // at 5e4c109 the five dots took 108 px of the header (measured at 1280, 1600 and 1712 px); now one button
    console.log(`# theme switcher: 108 px -> ${sw.w} px, ${108 - sw.w} px saved`);
    assert.ok(108 - sw.w >= 60, 'header narrower by ' + (108 - sw.w) + ' px');
    // keyboard: arrow down opens on the active theme, arrows move, Enter takes it, Esc closes; focus comes back
    await page.focus('#tb .th-btn'); await page.keyboard.press('ArrowDown'); await sleep(80);
    const k1 = await page.evaluate(() => ({ open: document.querySelector('.th-menu').classList.contains('open'), focus: document.activeElement.dataset.themeId, names: [...document.querySelectorAll('.th-menu .th-opt')].map((o) => o.textContent), roles: [...document.querySelectorAll('.th-menu .th-opt')].map((o) => o.getAttribute('role')) }));
    assert.deepEqual(k1.names, THEMES.map((x) => x.label)); assert.ok(k1.open); assert.equal(k1.focus, 'nebula'); assert.ok(k1.roles.every((r) => r === 'menuitemradio'));
    const pt = await page.evaluate(() => window.ED.S.pt);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.themeId), 'grey');
    await page.keyboard.press('Enter'); await sleep(80);
    const k2 = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, open: document.querySelector('.th-menu').classList.contains('open'), back: document.activeElement.classList.contains('th-btn'), pt: window.ED.S.pt }));
    assert.deepEqual([k2.theme, k2.open, k2.back], ['grey', false, true]); assert.equal(k2.pt, pt, 'the arrows never reached the timeline');
    await page.keyboard.press('Enter'); await sleep(80); assert.equal(await page.evaluate(() => document.querySelector('.th-menu').classList.contains('open')), true, 'Enter opens');
    await page.keyboard.press('Escape'); await sleep(80);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('.th-menu').classList.contains('open'), document.activeElement.classList.contains('th-btn'), document.documentElement.dataset.theme]), [false, true, 'grey']);
    // a mouse click outside closes it without a change
    await page.click('#tb .th-btn'); await page.mouse.click(700, 300); await sleep(80);
    assert.equal(await page.evaluate(() => document.querySelector('.th-menu').classList.contains('open')), false);
    // Settings has the choice too, and Shift+D still cycles
    await page.click('#tnGear'); await sleep(250);
    assert.deepEqual(await page.$$eval('#tsTheme option', (o) => o.map((x) => x.value)), THEMES.map((x) => x.id));
    assert.equal(await page.$eval('#tsTheme', (s) => s.value), 'grey');
    await page.select('#tsTheme', 'sepia'); await sleep(80); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'sepia');
    await page.evaluate(() => window.TEINUI.save());   // round 5 (D37): Save keeps the theme, Cancel would take it back
    await press(page, { key: 'D', code: 'KeyD', shiftKey: true }); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'nebula');
    assert.equal(await page.$eval('#tb .th-btn', (b) => b.style.getPropertyValue('--sw')), THEMES[0].swatch, 'the dot follows Shift+D');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK28
test('scene panel (AK28): folds to 0 px at the edge tab and with S, the views take the width, kept across a reload', { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    const v0 = await box(page, '#views'), l0 = await box(page, '#shLib');
    const tab = await page.$eval('#shFold', (b) => ({ exp: b.getAttribute('aria-expanded'), title: b.title, ctl: b.getAttribute('aria-controls') }));
    assert.deepEqual([tab.exp, tab.ctl], ['true', 'shLib']); assert.match(tab.title, /\(S\)/, 'the tab names its key');
    await page.click('#shFold'); await sleep(200);
    const f = await page.evaluate(() => ({ w: document.querySelector('#shLib').getBoundingClientRect().width, hidden: document.querySelector('#shLib').hidden, exp: document.querySelector('#shFold').getAttribute('aria-expanded'), store: localStorage.getItem('s3dbe-shell-lib'), page: document.querySelector('#bScenes').getAttribute('aria-pressed'), tab: document.querySelector('#shFold').getBoundingClientRect().left, c: document.querySelector('#c').getBoundingClientRect().width }));
    assert.deepEqual([f.w, f.hidden, f.exp, f.store, f.page], [0, true, 'false', '0', 'false'], 'folded to 0 px');
    const v1 = await box(page, '#views');
    assert.ok(near(v1.x, 0) && near(v1.w, v0.w + l0.w, 3), `the views take the width: ${v0.w} -> ${v1.w}`);
    assert.ok(near(f.c, v1.w, 1), 'the 3D canvas follows'); assert.ok(near(f.tab, 0), 'the tab sits at the left edge');
    await reload(page); assert.equal(await page.evaluate(() => document.querySelector('#shLib').hidden), true, 'kept after a reload');
    await press(page, { key: 's', code: 'KeyS' }); await sleep(150);
    assert.equal(await page.evaluate(() => document.querySelector('#shLib').hidden), false, 'S opens it');
    assert.ok(near((await box(page, '#views')).x, l0.w, 1));
    await press(page, { key: 's', code: 'KeyS' }); await sleep(150); assert.equal(await page.evaluate(() => document.querySelector('#shLib').hidden), true, 'S folds it');
    await page.click('#shFold'); await sleep(150); assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-shell-lib')), '1');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK29 and Reset layout
test('splits (AK29): five handles, drag and keys move them in bounds, the canvases follow, kept, double click and Reset layout restore', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    const handles = await page.$$eval('.fw-split:not(.fw-lane)', (l) => l.map((h) => ({ id: h.id, role: h.getAttribute('role'), o: h.getAttribute('aria-orientation'), tab: h.tabIndex, label: h.getAttribute('aria-label'), now: +h.getAttribute('aria-valuenow'), lo: +h.getAttribute('aria-valuemin'), hi: +h.getAttribute('aria-valuemax') })));
    assert.deepEqual(handles.map((h) => h.id).sort(), ['fwSplitInsp', 'fwSplitLib', 'fwSplitSide', 'fwSplitSlot', 'fwSplitTl']);
    for (const h of handles) { assert.equal(h.role, 'separator', h.id); assert.equal(h.tab, 0, h.id); assert.ok(h.label, h.id); assert.ok(h.lo <= h.now && h.now <= h.hi, h.id + ' value in bounds ' + JSON.stringify(h)); }
    assert.deepEqual(Object.fromEntries(handles.map((h) => [h.id, h.o])), { fwSplitLib: 'vertical', fwSplitInsp: 'vertical', fwSplitSide: 'vertical', fwSplitSlot: 'horizontal', fwSplitTl: 'horizontal' });
    const size = () => page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { lib: r('#shLib').width, views: r('#views').width, viewsH: r('#views').height, side: r('#side').width, slot1: r('#slot1').height, insp: r('#insp').width, tl: r('#tl').height, c: document.querySelector('#c').width, plan: document.querySelector('#vTop canvas').width, pr: Math.min(devicePixelRatio || 1, 2) }; });
    const s0 = await size();
    // scenes | views: wider by 80, the 3D canvas follows without a reload
    await drag(page, '#fwSplitLib', 80, 0, { fy: 0.25 });   // the fold tab sits at the middle
    let s = await size(); assert.ok(near(s.lib, s0.lib + 80), `scene panel ${s0.lib} -> ${s.lib}`); assert.ok(near(s.views, s0.views - 80, 3), 'views narrower');
    assert.ok(s.c < s0.c - 60, `3D canvas ${s0.c} -> ${s.c} px`);
    // big view | right column: the plan canvas in the column follows
    const s1 = await size(); await drag(page, '#fwSplitSide', -100, 0); s = await size();
    assert.ok(near(s.side, s1.side + 100, 3), `right column ${s1.side} -> ${s.side}`); await sleep(200);
    const plan1 = await page.$eval('#vTop canvas', (c) => c.width); assert.ok(plan1 > s1.plan + 80, `plan canvas ${s1.plan} -> ${plan1}`);
    // Final shot | Plan
    const s2 = await size(); await drag(page, '#fwSplitSlot', 0, 60); s = await size(); assert.ok(near(s.slot1, s2.slot1 + 60, 3), `small views ${s2.slot1} -> ${s.slot1}`);
    // views | timeline: taller by 120, the views lose it; then far beyond both bounds
    await drag(page, '#fwSplitTl', 0, -120); s = await size();
    assert.ok(near(s.tl, s0.tl + 120, 3) && near(s.viewsH, s0.viewsH - 120, 3), `timeline ${s0.tl} -> ${s.tl}, views ${s0.viewsH} -> ${s.viewsH}`);
    assert.equal(await page.evaluate(() => document.querySelector('#tl').classList.contains('fw-sized')), true);
    await drag(page, '#fwSplitTl', 0, -2000); s = await size(); assert.ok(s.viewsH >= 219, 'the views never collapse: ' + s.viewsH);
    await drag(page, '#fwSplitTl', 0, 2000); s = await size(); assert.ok(near(s.tl, 110, 1), 'timeline minimum: ' + s.tl);
    await drag(page, '#fwSplitTl', 0, -150);
    // views | inspector with the keys: left makes the panel on the right wider, Shift a bigger step
    await page.focus('#fwSplitInsp'); await page.keyboard.press('ArrowLeft'); await sleep(120);
    s = await size(); assert.ok(near(s.insp, s0.insp + 16), `inspector ${s0.insp} -> ${s.insp}`);
    await page.keyboard.down('Shift'); await page.keyboard.press('ArrowLeft'); await page.keyboard.up('Shift'); await sleep(120);
    s = await size(); assert.ok(near(s.insp, s0.insp + 80), 'Shift: 64 px more');
    assert.equal(await page.$eval('#fwSplitInsp', (h) => +h.getAttribute('aria-valuenow')), Math.round(s.insp), 'aria-valuenow follows');
    const kept = await size(), lay = await stored(page, 's3dbe-layout');
    assert.ok(lay.lib === Math.round(s0.lib + 80) && lay.tl > 110 && lay.side.editor > 0 && lay.slot.editor > 0, 'stored: ' + JSON.stringify(lay));
    // everything survives a reload
    await reload(page); s = await size();
    for (const k of ['lib', 'side', 'slot1', 'insp', 'tl']) assert.ok(near(s[k], kept[k], 3), `${k} kept: ${kept[k]} -> ${s[k]}`);
    // double click: back to the default
    { const b = await box(page, '#fwSplitLib'); await page.mouse.click(b.x + b.w / 2, b.y + b.h * 0.25, { clickCount: 2 }); } await sleep(150); s = await size(); assert.ok(near(s.lib, s0.lib), 'double click resets the scene panel');
    // a layout preset brings its own sizes; the user's drag applies on top, per preset
    const ew = (await box(page, '#side')).w; await page.click('#bLayFocus'); await sleep(250);
    assert.equal(await page.$eval('#fwSplitSide', (h) => h.getAttribute('aria-orientation')), 'horizontal', 'Focus: the column sits below, the handle turns');
    const fh = (await box(page, '#side')).h; await drag(page, '#fwSplitSide', 0, -60); assert.ok(near((await box(page, '#side')).h, fh + 60, 3), 'Focus: column taller');
    await page.click('#bLayPlayer'); await sleep(250); assert.equal(await page.$eval('#fwSplitSide', (h) => getComputedStyle(h).display), 'none', 'Player: no column, no handle');
    await page.click('#bLayEditor'); await sleep(250); assert.ok(near((await box(page, '#side')).w, ew, 2), 'Editor: its own stored width again');
    // nothing runs while nobody touches anything
    const f0 = await page.evaluate(() => window.FW.stats.frames); await sleep(1000);
    assert.equal(await page.evaluate(() => window.FW.stats.frames), f0, 'no frame work while idle');
    // View · Reset layout: splits, scene panel, inspector and window places back to the start
    await page.evaluate(() => { localStorage.setItem('s3dbe-win-help', JSON.stringify({ x: 5, y: 5 })); document.querySelector('#shFold').click(); });
    await page.click('#ddView'); await sleep(150); await page.click('#bResetLayout'); await sleep(250);
    s = await size();
    for (const k of ['lib', 'side', 'slot1', 'insp', 'tl']) assert.ok(near(s[k], s0[k], 3), `${k} reset: ${s0[k]} -> ${s[k]}`);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#shLib').hidden, localStorage.getItem('s3dbe-layout'), localStorage.getItem('s3dbe-win-help'), document.querySelector('#tl').classList.contains('fw-sized')]), [false, null, null, false]);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK30
test('floating windows (AK30): dragged at the head, held in view when the browser shrinks, front on click, Esc closes, place kept', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    assert.deepEqual((await page.evaluate(() => window.FW.windows().map((w) => w.key))).sort(), ['assist', 'help', 'moves', 'note', 'speed', 'tein-connect', 'tein-settings']);
    const shown = (sel) => page.$eval(sel, (e) => getComputedStyle(e).display !== 'none');
    // the help opens where it did before (centred) and moves at its head
    await press(page, { key: '?', code: 'Slash', shiftKey: true }); await sleep(150);
    const h0 = await box(page, '#help'); assert.ok(near(h0.x + h0.w / 2, 800, 2) && near(h0.y + h0.h / 2, 450, 2), 'opens centred as before');
    await drag(page, '#help > .fw-head', 500, 250, { fx: 40, fy: 0.5 });
    const h1 = await box(page, '#help'); assert.ok(near(h1.x, h0.x + 500) && near(h1.y, h0.y + 250), `moved: ${JSON.stringify(h0)} -> ${JSON.stringify(h1)}`);
    assert.equal(await shown('#help'), true, 'still open after the drag');
    const st = await stored(page, 's3dbe-win-help'); assert.ok(near(st.x, h1.x, 1) && near(st.y, h1.y, 1), 'place stored: ' + JSON.stringify(st));
    // the browser shrinks: head on screen and at least 60 px of the window; the stored place stays
    await page.setViewport({ width: 1000, height: 640 }); await sleep(300);
    const h2 = await box(page, '#help');
    assert.ok(h2.y >= 0 && h2.y <= 640 - 60 && h2.x <= 1000 - 60 && h2.r >= 60, 'held in view: ' + JSON.stringify(h2));
    assert.deepEqual(await stored(page, 's3dbe-win-help'), st, 'the stored place is unchanged');
    await page.setViewport({ width: 1600, height: 900 }); await sleep(300);
    const h3 = await box(page, '#help'); assert.ok(near(h3.x, st.x) && near(h3.y, st.y), 'back at its own place');
    // Esc closes; H opens it again at its place; a reload keeps it
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(100); assert.equal(await shown('#help'), false, 'Esc closes');
    await reload(page);
    await press(page, { key: 'h', code: 'KeyH' }); await sleep(150);
    const h4 = await box(page, '#help'); assert.ok(near(h4.x, st.x) && near(h4.y, st.y), 'place kept across a reload: ' + JSON.stringify(h4));
    // two windows: opened by their buttons (no pointer here) both stay; the last one opened lies on top
    await page.evaluate(() => window.TEINUI && document.querySelector('#tnGear').click()); await sleep(400);
    assert.equal(await shown('#help'), true, 'opening Settings by its button leaves the help open');
    const z = () => page.evaluate(() => [document.querySelector('#help'), document.querySelector('#tnSetPanel')].map((e) => +getComputedStyle(e).zIndex));
    assert.equal(await shown('#tnSetPanel'), true); let [zh, zt] = await z(); assert.ok(zt > zh, `Settings in front: ${zt} > ${zh}`);
    // round 5 (D36): a click in the help closes the Settings (round 3 kept it open); the help comes to the front
    const [hx, hy] = await page.evaluate(() => { const r = document.querySelector('#help').getBoundingClientRect(), s = document.querySelector('#tnSetPanel').getBoundingClientRect();
      for (let y = r.top + 8; y < r.bottom - 8; y += 12) for (let x = r.left + 8; x < r.right - 8; x += 12) { const e = document.elementFromPoint(x, y); if (e && e.closest('#help') && !e.closest('button, input, a, kbd') && !(x > s.left && x < s.right && y > s.top && y < s.bottom)) return [x, y]; } return [r.left + 30, r.top + 10]; });
    await page.mouse.click(hx, hy); await sleep(150);
    assert.deepEqual([await shown('#tnSetPanel'), await shown('#help')], [false, true], 'a click in the help closes the Settings, the help stays');
    // Esc closes the window in front only
    await page.evaluate(() => document.querySelector('#tnGear').click()); await sleep(300); [zh, zt] = await z(); assert.ok(zt > zh, 'Settings in front again');
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(100);
    assert.deepEqual([await shown('#tnSetPanel'), await shown('#help')], [false, true], 'Esc closes the window in front only');
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(100); assert.equal(await shown('#help'), false);
    // Speed / timing: opens under its button as before, then floats; the close button and Esc close it
    await page.click('#ddSpeed'); await sleep(150);
    const trig = await box(page, '#ddSpeed'), p0 = await box(page, '#spPop');
    assert.ok(near(p0.x, trig.x, 3) && p0.b <= 900 && p0.y >= 0, 'opens at its button as before, lifted only as far as it needs to fit: ' + JSON.stringify([trig, p0]));
    assert.equal(await page.$eval('#spPop', (e) => getComputedStyle(e).position), 'fixed', 'pinned, so the timeline never clips it');
    await drag(page, '#spPop > .fw-head', -300, -200, { fx: 30, fy: 0.5 }); const p1 = await box(page, '#spPop');   // round 4: it opens in the right half of the one tool row
    assert.ok(near(p1.x, p0.x - 300) && near(p1.y, p0.y - 200), 'moved: ' + JSON.stringify(p1));
    await page.click('#spPop .fw-x'); await sleep(100); assert.equal(await shown('#spPop'), false, 'the close button closes it');
    await page.click('#ddSpeed'); await sleep(150); const p2 = await box(page, '#spPop'); assert.ok(near(p2.x, p1.x) && near(p2.y, p1.y), 'opens at its own place');
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(100); assert.equal(await shown('#spPop'), false, 'Esc closes it');
    // + Note: drag at its head row; Esc in the text field closes it (its own key)
    await page.click('#bNote'); await sleep(250); assert.equal(await shown('#npop'), true);
    const n0 = await box(page, '#npop'); await drag(page, '#npop > .r:first-child', 300, 60, { fx: 20, fy: 0.5 });
    const n1 = await box(page, '#npop'); assert.ok(near(n1.x, n0.x + 300) && near(n1.y, n0.y + 60), 'note window moved: ' + JSON.stringify([n0, n1]));
    await page.focus('#nT'); await page.keyboard.press('Escape'); await sleep(100); assert.equal(await shown('#npop'), false);
    await page.click('#bNote'); await sleep(250); const n2 = await box(page, '#npop'); assert.ok(near(n2.x, n1.x) && near(n2.y, n1.y), 'note window at its place');
    await page.focus('#nT'); await page.keyboard.press('Escape');
    // Reset layout forgets every place: the help opens centred again
    await page.click('#ddView'); await sleep(150); await page.click('#bResetLayout'); await sleep(200);
    await press(page, { key: 'h', code: 'KeyH' }); await sleep(150); const h5 = await box(page, '#help');
    assert.ok(near(h5.x + h5.w / 2, 800, 2) && near(h5.y + h5.h / 2, 450, 2), 'centred again after Reset layout');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('s3dbe-win-'))), []);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- options for Lucia's window (D26): size at the corner, minimise to a bubble
test('floating window options: a grip sizes it within bounds, it minimises to a bubble and back, both kept across a reload', { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1200, height: 800 }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const open = async () => { await page.goto(srv.url + '/__fw.html', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.api); await sleep(100); };
    await open(); await page.evaluate(() => localStorage.clear()); await open();
    assert.equal(await page.$$eval('#win > .fw-grip', (g) => g.length), 1, 'a grip at the corner');
    const w0 = await box(page, '#win');
    await drag(page, '#win > .fw-grip', 120, 80, { fx: 0.5, fy: 0.5 }); let w1 = await box(page, '#win');
    assert.ok(near(w1.w, w0.w + 120) && near(w1.h, w0.h + 80) && near(w1.x, w0.x) && near(w1.y, w0.y), 'sized, the top left stays: ' + JSON.stringify([w0, w1]));
    const st = await stored(page, 's3dbe-win-test'); assert.ok(near(st.w, w1.w, 1) && near(st.h, w1.h, 1), 'size stored: ' + JSON.stringify(st));
    await drag(page, '#win > .fw-grip', -2000, -2000, { fx: 0.5, fy: 0.5 }); w1 = await box(page, '#win'); assert.ok(near(w1.w, 300, 1) && near(w1.h, 200, 1), 'never below its minimum: ' + JSON.stringify(w1));
    await drag(page, '#win > .fw-grip', 3000, 3000, { fx: 0.5, fy: 0.5 }); w1 = await box(page, '#win'); assert.ok(w1.w <= 1200 - 24 + 1 && w1.h <= 800 - 24 + 1, 'never above the viewport: ' + JSON.stringify(w1));
    await drag(page, '#win > .fw-grip', -500, -400, { fx: 0.5, fy: 0.5 }); const kept = await box(page, '#win');
    await open(); const k2 = await box(page, '#win'); assert.ok(near(k2.w, kept.w) && near(k2.h, kept.h) && near(k2.x, kept.x) && near(k2.y, kept.y), 'size and place kept across a reload');
    // minimise: the window hides, a bubble shows; Esc minimises a window without its own close
    await page.click('#mn'); await sleep(100);
    const m = () => page.evaluate(() => ({ win: getComputedStyle(document.querySelector('#win')).display, bubble: !document.querySelector('.fw-bubble').hidden, label: document.querySelector('.fw-bubble').getAttribute('aria-label'), min: JSON.parse(localStorage.getItem('s3dbe-win-test')).min }));
    assert.deepEqual(await m(), { win: 'none', bubble: true, label: 'Lucia: bring back', min: true });
    await open(); assert.deepEqual(await m(), { win: 'none', bubble: true, label: 'Lucia: bring back', min: true }, 'kept across a reload');
    await page.click('.fw-bubble'); await sleep(100); assert.deepEqual(await m(), { win: 'block', bubble: false, label: 'Lucia: bring back', min: false }, 'the bubble brings it back');
    await press(page, { key: 'Escape', code: 'Escape' }); await sleep(100); assert.equal((await m()).win, 'none', 'Esc minimises');
    await page.click('.fw-bubble'); await sleep(100);
    // the browser shrinks: held in view; it grows back: its own place again
    await page.setViewport({ width: 500, height: 400 }); await sleep(200); const s1 = await box(page, '#win');
    assert.ok(s1.y >= 0 && s1.y <= 400 - 60 && s1.x <= 500 - 60 && s1.r >= 60, 'held in view: ' + JSON.stringify(s1));
    await page.setViewport({ width: 1200, height: 800 }); await sleep(200); const s2 = await box(page, '#win'); assert.ok(near(s2.x, kept.x) && near(s2.y, kept.y), 'back at its place');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK37 for the new parts
test('layout parts read in all five themes (text 4.5:1, controls 3:1) and fit at 1280 px', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id });
      await page.evaluate(RATIO);
      await page.click('#tb .th-btn'); await sleep(100); await page.click('#ddView'); await sleep(50);
      await page.evaluate(() => { document.querySelector('#help').style.display = 'block'; document.querySelector('#spPop').classList.add('open'); for (const h of document.querySelectorAll('.fw-split')) h.classList.add('on'); });
      await sleep(400);   // the line fades in (0.15 s); round 9: under full-suite load that was not enough, so wait until every line wears the focus colour
      await page.waitForFunction(() => { const i = document.createElement('i'); i.style.color = 'var(--t-focus)'; document.body.append(i); const want = getComputedStyle(i).color; i.remove(); return [...document.querySelectorAll('.fw-split')].every((h) => getComputedStyle(h, '::after').backgroundColor === want); }, { timeout: 4000 }).catch(() => {});
      const got = await page.evaluate(() => {
        const cs = (e, p) => getComputedStyle(e, p), R = window.__ratio, root = cs(document.documentElement), tok = (k) => { const d = document.createElement('i'); d.style.color = root.getPropertyValue(k); document.body.append(d); const c = cs(d).color; d.remove(); return c; };
        const out = [], need = (what, r, min) => { if (!(r >= min)) out.push(`${what} ${r.toFixed(2)} < ${min}`); };
        const menu = document.querySelector('.th-menu'); for (const o of menu.querySelectorAll('.th-opt')) need('theme menu ' + o.textContent, R(cs(o).color, cs(menu).backgroundColor), 4.5);
        const btn = document.querySelector('#tb .th-btn'); need('theme button ring', R(tok('--t-line-strong'), cs(document.querySelector('#tb')).backgroundColor), 3);
        const tab = document.querySelector('#shFold'); need('fold tab arrow', R(cs(tab).color, cs(tab).backgroundColor), 3);
        for (const h of document.querySelectorAll('.fw-split')) { const line = cs(h, '::after').backgroundColor; need(h.id + ' line on the ground', R(line, tok('--t-bg')), 3); need(h.id + ' line on a panel', R(line, tok('--t-panel')), 3); }
        const hh = document.querySelector('#help > .fw-head'); need('help head', R(cs(hh.querySelector('b')).color, cs(hh).backgroundColor), 4.5);
        const sp = document.querySelector('#spPop'), sb = sp.querySelector('.fw-head b'); need('speed head', R(cs(sb).color, cs(sp).backgroundColor), 4.5);
        const rl = document.querySelector('#bResetLayout'); need('Reset layout', R(cs(rl).color, cs(rl.closest('.pop')).backgroundColor), 4.5);
        // 1280 px: every handle and the tab on screen, the header still one row
        const tb = document.querySelector('#tb'); if (tb.scrollWidth > tb.clientWidth || tb.getBoundingClientRect().height > 44) out.push('header spills at 1280');
        for (const e of [tab, ...document.querySelectorAll('.fw-split')]) { const r = e.getBoundingClientRect(); if (e.getClientRects().length && getComputedStyle(e).display !== 'none' && (r.width <= 0 || r.height <= 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push((e.id || e.className) + ' off screen at 1280'); }
        void btn; return out;
      });
      if (got.length) fails[id] = got;
      assert.deepEqual(errs, [], id);
      await page.close();
    }
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});
