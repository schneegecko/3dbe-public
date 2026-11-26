// D126, the pages: the start screen (two cards on top, tabs below) and the scene grid, the editor's short panel and its "All scenes" window.
// Needs Chrome or Edge (browser.mjs). The helper never runs here: a stand-in keeps the list in the page and notes every call.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LIST = [['street-pov', 'Street POV', 'street-pov', 15], ['hero-arc', 'Hero arc', 'street-pov', 21], ['hero-arc-2', 'Hero arc', 'street-pov', 22], ['high-angle', 'High angle', 'own', 20], ['dogfight', 'Dogfight of the Strato Caster', 'own', 19], ['ease', 'Ease to a stop', 'own', 18],
  ['wipe', 'Wipe and whip', 'street-pov', 17], ['needle', 'Threading the needle', 'street-pov', 16], ['gods-eye', 'Eye of god to hero', 'street-pov', 14], ['follow', 'Follow and reveal', 'street-pov', 13], ['unbuilt-x', 'Not built yet', 'own', 12]]
  .map(([id, name, scene, day]) => ({ id, name, scene, built: id !== 'unbuilt-x', modified: `2026-11-${day}T10:00:00Z`, star: false, color: '', collection: '', archived: false }));

async function openPage(browser, srv, url, { theme = 'nebula', width = 1920, height = 1000 } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((list) => { window.__calls = []; window.__list = list; let n = 0;
    const j = (o, status = 200) => Promise.resolve(new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } })), f = window.fetch;
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o); const p = new URL(s).pathname, L = window.__list, body = o && o.body ? JSON.parse(o.body) : {}, m = /^\/api\/projects\/([a-z0-9-]+)\/(meta|duplicate|trash)$/.exec(p);
      if (p === '/api/projects' && (!o || !o.method || o.method === 'GET')) return j(L);
      if (m) { window.__calls.push([m[2], m[1], body]); const i = L.findIndex((x) => x.id === m[1]); if (i < 0) return j({ error: 'That scene was not found' }, 400);
        if (m[2] === 'meta') { Object.assign(L[i], body); return j(L[i]); } if (m[2] === 'duplicate') { const c = { ...L[i], id: L[i].id + '-copy-' + ++n, name: L[i].name + ' copy', star: false, archived: false }; L.push(c); return j(c); }
        const [gone] = L.splice(i, 1); window.__trash = gone; return j({ trash: gone.id + '--1795374300730', folder: 'projects/_trash/' + gone.id + '--1795374300730' }); }
      if (p === '/api/projects/restore') { window.__calls.push(['restore', body.trash]); L.push(window.__trash); return j(window.__trash); }
      return j({}, 404); }; }, LIST);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + url, { waitUntil: 'domcontentloaded' }); return { page, errs };
}
async function browserOr(t) { let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; } try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; } }
const ids = (page, scope) => page.evaluate((s) => [...document.querySelectorAll(s + ' .sc-card')].map((x) => x.dataset.id), scope);
const clickEl = (page, q) => page.evaluate((s) => document.querySelector(s).click(), q);

test('D126 start screen: the two cards on top, tabs below, only the page scrolls; the grid sorts and manages scenes', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer(); t.after(async () => { await browser.close(); await srv.close(); });
  const { page, errs } = await openPage(browser, srv, '/index.html'); await page.waitForFunction(() => document.querySelectorAll('#stTiles .sc-card').length === 11, { timeout: 30000 }); await sleep(600);

  await t.test('the two cards stand on top, as high as each other; the tabs follow in the same width', async () => {
    const g = await page.evaluate(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { top: Math.round(b.top), left: Math.round(b.left), right: Math.round(b.right), bottom: Math.round(b.bottom), h: Math.round(b.height) }; }; return { w: r('#stWrite'), e: r('#stEdit'), tabs: r('#stTabs'), tiles: r('#stTiles'), build: !!document.querySelector('#stBuild').offsetParent, up: !!document.querySelector('#stUp').offsetParent }; });
    assert.equal(g.w.h, g.e.h, 'same height'); assert.equal(g.w.top, g.e.top); assert.ok(g.w.top < 120, 'on top'); assert.ok(g.tabs.top >= g.w.bottom, 'the tabs come after the cards'); assert.deepEqual([g.tabs.left, g.tabs.right], [g.w.left, g.e.right], 'tabs as wide as the two cards'); assert.deepEqual([g.tiles.left, g.tiles.right], [g.w.left, g.e.right]); assert.deepEqual([g.build, g.up], [true, true]); });

  await t.test('three tabs, one shown at a time, the choice is kept; nothing inside scrolls by itself', async () => {
    const state = () => page.evaluate(() => ({ sel: [...document.querySelectorAll('#stTabs button')].filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.dataset.tab), open: ['stPScenes', 'stPGens', 'stPLib'].filter((i) => !document.getElementById(i).hidden), n: document.querySelector('#stNScenes').textContent }));
    assert.deepEqual(await state(), { sel: ['scenes'], open: ['stPScenes'], n: '11' });
    assert.deepEqual(await page.evaluate(() => ['#stTiles .sc-grid', '#stLib', '#stPScenes'].map((q) => getComputedStyle(document.querySelector(q)).overflowY)), ['visible', 'visible', 'visible'], 'only the page scrolls');
    await clickEl(page, '#stTabLib'); assert.deepEqual((await state()).open, ['stPLib']); await page.waitForFunction(() => document.querySelectorAll('#stLibJump button').length > 2 && document.querySelectorAll('#stLibBody .libc').length > 10, { timeout: 15000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-start-tab')), 'lib'); await clickEl(page, '#stTabGens'); assert.deepEqual((await state()).open, ['stPGens']); await clickEl(page, '#stTabScenes'); assert.deepEqual((await state()).open, ['stPScenes']); });

  await t.test('star, colour and menu are on every card without hovering: three buttons in its text row', async () => {
    const v = await page.evaluate(() => [...document.querySelectorAll('#stTiles .sc-card')].map((c) => ['.sc-star', '.sc-col', '.sc-more'].map((q) => { const b = c.querySelector('.sc-acts ' + q), r = b && b.getBoundingClientRect(), s = b && getComputedStyle(b); return !!b && r.width >= 24 && r.height >= 24 && s.opacity === '1' && s.visibility === 'visible'; }).join()));
    assert.equal(v.length, 11); assert.deepEqual([...new Set(v)], ['true,true,true']); });

  await t.test('the newest scene is first, and an unbuilt scene shows its build state', async () => {
    assert.deepEqual((await ids(page, '#stTiles')).slice(0, 3), ['hero-arc-2', 'hero-arc', 'high-angle']);
    assert.match(await page.evaluate(() => document.querySelector('#stTiles .sc-card[data-id="unbuilt-x"] small').textContent), /Waiting for your agent|not built yet/i); });

  const card = (id, sel = '') => `#stTiles .sc-card[data-id="${id}"]${sel ? ' ' + sel : ''}`, calls = () => page.evaluate(() => window.__calls.splice(0));
  const menu = async (id, sel) => { await clickEl(page, card(id, '.sc-more')); await sleep(80); await clickEl(page, '.sc-menu ' + sel); await sleep(250); };
  await t.test('star, colour mark and collection go to the helper and filter the grid; the search finds by name', async () => {
    await clickEl(page, card('dogfight', '.sc-star')); await sleep(250);
    await clickEl(page, card('dogfight', '.sc-col')); await sleep(80); assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.sc-menu .sc-cols button').length, document.querySelectorAll('.sc-menu .sc-mi').length]), [6, 0], 'the colour button shows the five colours and "none", nothing else');
    await clickEl(page, '.sc-menu [data-c="blue"]'); await sleep(250); assert.deepEqual(await page.evaluate((q) => [document.querySelector(q).classList.contains('set'), document.querySelector(q).title], card('dogfight', '.sc-col')), [true, 'Colour mark: Blue, click to change or remove']);
    await clickEl(page, card('dogfight', '.sc-more')); await sleep(80); await page.evaluate(() => { document.querySelector('.sc-menu .sc-new input').value = 'Strato Caster'; document.querySelector('.sc-menu [data-m="newcol"]').click(); }); await sleep(250);
    assert.deepEqual(await calls(), [['meta', 'dogfight', { star: true }], ['meta', 'dogfight', { color: 'blue' }], ['meta', 'dogfight', { collection: 'Strato Caster' }]]);
    const only = async (sel) => { await clickEl(page, '#stTiles ' + sel); await sleep(80); return ids(page, '#stTiles'); };
    assert.deepEqual(await only('.sc-chip[data-f="star"]'), ['dogfight']); assert.deepEqual(await only('.sc-chip[data-f="c:Strato Caster"]'), ['dogfight']); assert.equal((await only('.sc-chip[data-f="none"]')).length, 10);
    await only('.sc-chip[data-f="all"]'); assert.deepEqual(await only('.sc-dot[data-col="blue"]'), ['dogfight']); assert.equal((await only('.sc-dot[data-col="blue"]')).length, 11, 'the colour filter toggles off');
    await page.type('#stTiles .sc-q', 'hero'); await sleep(80); assert.deepEqual((await ids(page, '#stTiles')).sort(), ['gods-eye', 'hero-arc', 'hero-arc-2']);
    await page.evaluate(() => { const q = document.querySelector('#stTiles .sc-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); });
    await clickEl(page, card('hero-arc', '.sc-star')); await sleep(200); await clickEl(page, card('hero-arc', '.sc-star')); await sleep(200); await clickEl(page, card('hero-arc', '.sc-col')); await sleep(80); await clickEl(page, '.sc-menu [data-c="red"]'); await sleep(200); await clickEl(page, card('hero-arc', '.sc-col')); await sleep(80); await clickEl(page, '.sc-menu [data-c="green"]'); await sleep(200); await clickEl(page, card('hero-arc', '.sc-col')); await sleep(80); await clickEl(page, '.sc-menu [data-c=""]'); await sleep(200);
    assert.deepEqual((await calls()).map((c) => c[2]), [{ star: true }, { star: false }, { color: 'red' }, { color: 'green' }, { color: '' }], 'set, change and remove, each one click away'); });

  await t.test('rename, duplicate, archive, delete with Undo; the built-in scene cannot be deleted', async () => {
    await menu('ease', '[data-m="rename"]'); await page.evaluate((q) => { const i = document.querySelector(q); i.value = 'Ease, take 2'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, card('ease', '.sc-tx input')); await sleep(250);
    assert.equal(await page.evaluate((q) => document.querySelector(q).textContent, card('ease', 'b')), 'Ease, take 2');
    await menu('ease', '[data-m="dup"]'); assert.equal((await ids(page, '#stTiles')).length, 12);
    await menu('wipe', '[data-m="arch"]'); assert.deepEqual(await page.evaluate(() => [!!document.querySelector('#stTiles .sc-card[data-id="wipe"]'), !!document.querySelector('#stTiles .sc-chip[data-f="arch"]')]), [false, true], 'archived: out of the grid, an Archive filter appears');
    await menu('needle', '[data-m="del"]'); assert.equal((await ids(page, '#stTiles')).includes('needle'), false); assert.match(await page.evaluate(() => document.querySelector('#stTiles .sc-note').textContent), /in the trash \(projects\/_trash\/needle--\d+\)/);
    await clickEl(page, '#stTiles .sc-note button'); await sleep(250); assert.equal((await ids(page, '#stTiles')).includes('needle'), true, 'Undo brings it back');
    assert.deepEqual((await calls()).map((c) => c.slice(0, 2)), [['meta', 'ease'], ['duplicate', 'ease'], ['meta', 'wipe'], ['trash', 'needle'], ['restore', 'needle--1795374300730']]);
    assert.equal(await page.evaluate(() => { const m = document.querySelector('#stTiles .sc-card[data-id="street-pov"] .sc-more'); m.click(); const b = document.querySelector('.sc-menu [data-m="del"]').disabled; m.click(); return b; }), true); });

  await t.test('the theme button is a plain round swatch in every theme: no border, no box', async () => {
    for (const { id } of THEMES) { await page.evaluate((v) => { localStorage.setItem('s3dbe-theme', v); document.documentElement.dataset.theme = v; }, id); await sleep(60);
      const s = await page.evaluate(() => { const b = document.querySelector('#stTop .th-btn'), c = getComputedStyle(b), d = getComputedStyle(b, '::before'); return [c.borderTopWidth, c.borderRadius, c.backgroundColor, d.width, d.borderRadius]; });
      assert.deepEqual(s, ['0px', '50%', 'rgba(0, 0, 0, 0)', '24px', '50%'], id); } });
  assert.deepEqual(errs, []);
});

test('D126 editor: the panel keeps a short list with small pictures, Shift+S opens every scene in a floating window', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer(); t.after(async () => { await browser.close(); await srv.close(); });
  const { page, errs } = await openPage(browser, srv, '/index.html?editor=1&project=street-pov', { width: 1600, height: 900 });
  await page.waitForFunction(() => window.ED && window.ED.openScenes && document.querySelectorAll('#shLib .sh-p').length, { timeout: 30000 }); await sleep(400);
  const press = (o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);

  await t.test('the panel: the open scene first, then the newest, six in all, and a way to the rest', async () => {
    const s = await page.evaluate(() => ({ items: [...document.querySelectorAll('#shLib .sh-p')].map((b) => b.dataset.id), more: document.querySelector('#shLib .sh-more').textContent, all: document.querySelector('#shLib .sh-all').textContent }));
    assert.deepEqual(s, { items: ['street-pov', 'hero-arc-2', 'hero-arc', 'high-angle', 'dogfight', 'ease'], more: '5 more scenes…', all: 'All 11' });
    const tile = await page.evaluate(() => [...document.querySelectorAll('#shLib .sh-p')].map((b) => { const r = b.getBoundingClientRect(), t = b.querySelector('.sh-th').getBoundingClientRect(); return [Math.round(r.height) >= 60, Math.round(t.width), t.left < b.querySelector('.sh-tx').getBoundingClientRect().left, !!b.querySelector('.sh-th img, .sh-th .sc-ph')].join(); }));
    assert.deepEqual([...new Set(tile)], ['true,76,true,true'], 'each tile at least 60 px high with a 76 px picture left of the text'); });

  const shown = () => page.evaluate(() => { const w = document.querySelector('#scWin'); return !!w && getComputedStyle(w).display !== 'none'; });
  await t.test('Shift+S opens a floating window like Lucia\'s, about 80 % of the tab, with all scenes; Shift+S again or its X closes it', async () => {
    await press({ key: 'S', code: 'KeyS', shiftKey: true }); await page.waitForFunction(() => document.querySelectorAll('#scWin .sc-card').length === 11, { timeout: 8000 }); await sleep(300);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#scWin .sc-card.cur').dataset.id, document.querySelector('#shLib').hidden, document.querySelector('#scWin .sc-card[data-id="unbuilt-x"]').classList.contains('off')]), ['street-pov', false, true]);
    const w = await page.evaluate(() => { const e = document.querySelector('#scWin'), r = e.getBoundingClientRect(); return { fw: e.classList.contains('fw'), head: !!e.querySelector('.sc-wh.fw-hd'), x: !!e.querySelector('.sc-wh .fw-x'), grip: !!e.querySelector('.fw-grip, .fw-rs, [class*="grip"], [class*="resize"]'), rw: r.width / innerWidth, rh: r.height / innerHeight, bar: e.querySelector('.sc-bar').getBoundingClientRect().width / r.width }; });
    assert.deepEqual([w.fw, w.head, w.x], [true, true, true], 'a floating window with a head to drag and an X'); assert.ok(Math.abs(w.rw - 0.8) < 0.03 && Math.abs(w.rh - 0.8) < 0.03, 'about 80 % wide and high: ' + [w.rw, w.rh]); assert.ok(w.bar > 0.9, 'the bar uses the window width');
    assert.deepEqual(await page.evaluate(() => { const c = document.querySelector('#scWin .sc-card[data-id="hero-arc"]'); return ['.sc-star', '.sc-col', '.sc-more'].map((q) => getComputedStyle(c.querySelector(q)).opacity); }), ['1', '1', '1'], 'the same three buttons as on the start screen');
    await press({ key: 'S', code: 'KeyS', shiftKey: true }); await sleep(200); assert.equal(await shown(), false, 'Shift+S again closes');
    await press({ key: 'S', code: 'KeyS', shiftKey: true }); await sleep(300); assert.equal(await shown(), true); await clickEl(page, '#scWin .fw-x'); await sleep(200); assert.equal(await shown(), false, 'the X closes'); });

  await t.test('a favourite and a colour set in the window show in the panel at once; a click on a scene opens it', async () => {
    await clickEl(page, '#shLib .sh-all'); await sleep(300); assert.equal(await shown(), true, '"All" in the panel opens the window');
    await clickEl(page, '#scWin .sc-card[data-id="follow"] .sc-star'); await sleep(300); await clickEl(page, '#scWin .sc-card[data-id="follow"] .sc-col'); await sleep(80); await clickEl(page, '.sc-menu [data-c="purple"]'); await sleep(300);
    assert.equal(await page.evaluate(() => document.querySelector('#shLib .sh-p[data-id="follow"]').style.getPropertyValue('--mark')), '#9b6cf2');
    // with the real mouse (a pointer-down first): the menu hangs outside the window, and the window must not take that for a click beside it
    await clickEl(page, '#scWin .sc-card[data-id="hero-arc-2"] .sc-col'); await sleep(120); const at = await page.evaluate(() => { const r = document.querySelector('.sc-menu [data-c="blue"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.mouse.click(at[0], at[1]); await sleep(400);
    assert.deepEqual(await page.evaluate(() => [window.__list.find((x) => x.id === 'hero-arc-2').color, getComputedStyle(document.querySelector('#scWin')).display, location.search]), ['blue', 'flex', '?editor=1&project=street-pov'], 'the colour is set, the window stays, no scene opens');
    { const b = await page.evaluate(() => { const r = document.querySelector('#scWin .sc-card[data-id="hero-arc-2"] .sc-more').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.click(b[0], b[1]); await sleep(150); const c = await page.evaluate(() => { const r = document.querySelector('.sc-menu [data-m="arch"]').getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; }); await page.mouse.click(c[0], c[1]); await sleep(400);
      assert.deepEqual(await page.evaluate(() => [window.__list.find((x) => x.id === 'hero-arc-2').archived, getComputedStyle(document.querySelector('#scWin')).display]), [true, 'flex'], 'the menu works with the mouse too'); }
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#shLib .sh-p')].map((b) => b.dataset.id).slice(0, 2)), ['street-pov', 'follow']); assert.ok(await page.evaluate(() => !!document.querySelector('#shLib .sh-p[data-id="follow"] .sh-st')));
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), clickEl(page, '#scWin .sc-card[data-id="hero-arc"] .sc-th')]); assert.match(page.url(), /index\.html\?editor=1&project=hero-arc$/); });
  assert.deepEqual(errs.filter((m) => /shell|scenes/i.test(m)), []);
});
