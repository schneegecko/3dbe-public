// UX round 5 (spec D36 to D39, AK49 to AK54; Lucia's part of AK49 and AK55 is in lucia-ui.test.mjs): the orange X and the
// visible shadow on every floating window, Camera moves floating, the Resolve-style Settings, one Camera / Look button, the
// speed graph lane in black or white. Fork file. Needs Chrome or Edge (browser.mjs). The helper never runs here: its project
// list and (for Settings) a stand-in key status are answered in the page, every other call gets a plain 404 (never the
// real 5812). No key is real: the stand-in only names the last four characters.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
async function browserOr(t) {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; }
  try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}
// key: a stand-in key status for Settings ({ set, last4, store, test }), or null: the helper answers 404 as in the other tests
async function openEditor(browser, srv, { width = 1600, height = 900, theme = 'nebula', key = null } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = [], reqs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame() && /editor=1/.test(fr.url())) reqs.length = 0; });   // from here on: what the editor start fetches
  await page.evaluateOnNewDocument((list, key) => {
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    window.__keyCalls = []; let k = key;
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = (o && o.method) || 'GET'; if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      if (s.endsWith('/api/projects')) return j(list);
      if (k && /\/key(\/|$)/.test(s)) { window.__keyCalls.push(m + ' ' + s.replace('http://127.0.0.1:5812', ''));
        if (s.endsWith('/key/status')) return j(k); if (s.endsWith('/key/test')) return j({ ok: true }); if (s.endsWith('/key') && m === 'DELETE') { k = { set: false }; return j(k); } }
      if (k && s.endsWith('/pricing')) return j({ live: false, board: { draft480: { a: 0.0123 } } });
      return j({}, 404); };
  }, LIST, key);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await ready(page); await page.evaluate(TOOLS);
  return { page, errs, reqs };
}
const ready = async (page) => { await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && window.TEINUI && ['#bDraftTop', '#toolStrip', '#shPages', '#spPop', '#tnGear', '#bMoves'].every((s) => document.querySelector(s)), { timeout: 30000 }); await sleep(500); };
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
// in the page: any CSS colour as [r, g, b, a]; composite; WCAG contrast; the first background up the tree that is not transparent
const TOOLS = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  window.__rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  window.__tok = (k) => { const i = document.createElement('i'); i.style.color = 'var(' + k + ')'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
  window.__over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  window.__ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__bg = (e) => { const stack = []; for (let x = e; x; x = x.parentElement) { const c = window.__rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } }
    let out = window.__rgb(getComputedStyle(document.body).backgroundColor); for (const c of stack.reverse()) out = window.__over(c, out); return out; };
  window.__shot = async (b64, pts) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return pts.map(([px, py]) => [...x.getImageData(Math.round(px), Math.round(py), 1, 1).data].slice(0, 3)); };
})()`;
// the windows, how to open each without a pointer, and its X
const WINS = [
  ['help', '#help', '#help .hx', () => window.ED.toggleHelp(true)],
  ['note', '#npop', '#npop .fw-x', () => document.querySelector('#bNote').click()],
  ['speed', '#spPop', '#spPop .fw-x', () => document.querySelector('#ddSpeed').click()],
  ['settings', '#tnSetPanel', '#tsX', () => document.querySelector('#tnGear').click()],
  ['moves', '#mvP', '#mvP [data-a=close]', () => document.querySelector('#bMoves').click()],
  ['assist', '#apanel', '#apanel .hx2', () => window.NT.assist('pacing')],
];
const isOpen = (page, sel) => page.$eval(sel, (e) => e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none' && (!e.classList.contains('pop') || e.classList.contains('open')));

// ---------------------------------------------------------------- AK50, AK51
test('every floating window: the orange X at the top right, and a shadow you can see, in five themes; Camera moves floats (AK50, AK51)', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id }); const bad = []; nums[id] = {};
      for (const [name, sel, xs, openIt] of WINS) {
        await page.evaluate(openIt); await sleep(450);
        if (!(await isOpen(page, sel))) { bad.push(name + ' did not open'); continue; }
        const x = await page.evaluate((sel, xs) => { const w = document.querySelector(sel), x = document.querySelector(xs), r = x.getBoundingClientRect(), wr = w.getBoundingClientRect(), cs = getComputedStyle(x), fill = window.__rgb(cs.backgroundColor), behind = window.__bg(x.parentElement);
          return { w: r.width, h: r.height, right: wr.right - r.right, top: r.top - wr.top, edge: window.__ratio(fill, behind), glyph: window.__ratio(window.__rgb(cs.color), fill), focus: x.matches('button') && x.tabIndex === 0, text: x.textContent.trim(), fill: fill.slice(0, 3).join(',') }; }, sel, xs);
        if (!(x.w >= 24 && x.h >= 24)) bad.push(`${name}: X ${x.w}x${x.h}`); if (x.edge < 3) bad.push(`${name}: X against its head ${x.edge.toFixed(2)}`); if (x.glyph < 3) bad.push(`${name}: the cross on the X ${x.glyph.toFixed(2)}`);
        if (!x.focus) bad.push(name + ': X not focusable'); if (x.text !== '×') bad.push(name + ': X reads ' + x.text); if (x.right > 40 || x.top > 40) bad.push(`${name}: X not at the top right (${x.right}, ${x.top})`);
        nums[id][name] = { x: +x.edge.toFixed(2), fill: x.fill };
        // the shadow: 24 px outside each edge, against the same pixels with the shadow off (the dim stays); only where the page around is the app's own
        // surface (a dark shadow cannot show on a dark picture in the 3D views, a light halo not on a bright one)
        if (['help', 'speed', 'settings', 'moves'].includes(name)) {
          const pts = await page.evaluate((sel) => { const w = document.querySelector(sel), r = w.getBoundingClientRect(), out = [];
            for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const [k, px, py] of [['left', r.left - 24, r.top + r.height * f], ['right', r.right + 24, r.top + r.height * f], ['top', r.left + r.width * f, r.top - 24], ['bottom', r.left + r.width * f, r.bottom + 24]]) {
              if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue; const e = document.elementFromPoint(px, py); if (!e || e.closest('canvas, .view, #views, ' + sel)) continue; out.push([px, py, k]); }
            return out; }, sel);
          const on = await page.evaluate((b, p) => window.__shot(b, p), await page.screenshot({ encoding: 'base64' }), pts);
          await page.evaluate((s) => { const st = document.createElement('style'); st.id = 'noSh'; st.textContent = s + '{box-shadow:none!important}'; document.head.append(st); }, sel); await sleep(80);
          const off = await page.evaluate((b, p) => window.__shot(b, p), await page.screenshot({ encoding: 'base64' }), pts); await page.evaluate(() => document.querySelector('#noSh').remove());
          const r = await page.evaluate((on, off) => on.map((c, i) => window.__ratio(c, off[i])), on, off);
          const side = {}; for (const [i, p] of pts.entries()) (side[p[2]] = side[p[2]] || []).push(r[i]);
          const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]; nums[id][name].shadow = Object.fromEntries(Object.entries(side).map(([k, a]) => [k, +med(a).toFixed(2)]));
          if (!pts.length) bad.push(name + ': no edge over the app surface to measure'); for (const [k, v] of Object.entries(nums[id][name].shadow)) if (v < 1.3) bad.push(`${name}: shadow ${k} ${v}`);
        }
        // the X closes it
        await page.$eval(xs, (b) => b.click()); await sleep(250); if (await isOpen(page, sel)) bad.push(name + ': its X did not close it');
      }
      if (errs.length) bad.push(...errs);
      if (bad.length) fails[id] = bad;
      await page.close();
    }
    console.log('# X and shadow per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
    // Camera moves floats: dragged at its head, held in view when the browser shrinks, its place kept after a reload; M toggles it
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900, theme: 'grey' });
    await page.keyboard.press('m'); await sleep(300); assert.equal(await isOpen(page, '#mvP'), true, 'M opens it');
    assert.equal(await page.$eval('#mvP', (e) => e.classList.contains('fw')), true, 'a floating window');
    const m0 = await box(page, '#mvP'), hd = await box(page, '#mvP .hd b');
    await page.mouse.move(hd.x + 10, hd.y + hd.h / 2); await page.mouse.down(); await page.mouse.move(hd.x - 200, hd.y + 60, { steps: 4 }); await page.mouse.move(hd.x - 400, hd.y + 120, { steps: 4 }); await page.mouse.up(); await sleep(200);
    const m1 = await box(page, '#mvP'); assert.ok(near(m1.x, m0.x - 410, 3) && near(m1.y, m0.y + 120 - hd.h / 2, 3), 'moved at its head: ' + JSON.stringify([m0, m1]));
    assert.equal(await isOpen(page, '#mvP'), true, 'still open after the drag');
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('s3dbe-win-moves'))); assert.ok(near(st.x, m1.x, 1) && near(st.y, m1.y, 1), 'place stored');
    await page.setViewport({ width: 900, height: 600 }); await sleep(300); const m2 = await box(page, '#mvP'); assert.ok(m2.y >= 0 && m2.y <= 600 - 60 && m2.x <= 900 - 60 && m2.r >= 60, 'held in view: ' + JSON.stringify(m2));
    await page.setViewport({ width: 1600, height: 900 }); await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page);
    await page.keyboard.press('m'); await sleep(300); const m3 = await box(page, '#mvP'); assert.ok(near(m3.x, m1.x) && near(m3.y, m1.y), 'opens at its place after a reload');
    await page.keyboard.press('m'); await sleep(200); assert.equal(await isOpen(page, '#mvP'), false, 'M closes it');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK52
test('Settings (AK52): a Resolve-style window, styles fetched on the first open, categories, every setting kept, checkboxes, Cancel takes back, Save keeps, five themes at 1280', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  const IDS = ['tsX', 'tsPrice', 'tsTest', 'tsReplace', 'tsDel', 'tsMsg', 'tsCopy', 'tsCopyOk', 'tsSnip', 'tsSeedOnly', 'tsSeedOk', 'tsTheme', 'tsLayout', 'tsFollow', 'tsLink', 'tsDir', 'tsTop', 'tsReset', 'tsResetOk', 'tsWelcome', 'tsCancel', 'tsOk'];
  try {
    const { page, errs, reqs } = await openEditor(browser, srv, { width: 1600, height: 900, theme: 'grey', key: { set: true, last4: 'beef', store: 'file', test: true } });
    assert.ok(!reqs.some((u) => /settings-ui\.css|theme-pages\.css/.test(u)), 'the editor start fetches neither settings-ui.css nor theme-pages.css');
    await page.click('#tnGear'); await sleep(500);
    assert.equal(reqs.filter((u) => /settings-ui\.css/.test(u)).length, 1, 'Settings fetched its styles on the first open');
    const w = await page.evaluate(() => { const p = document.querySelector('#tnSetPanel'), r = p.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, fw: p.classList.contains('fw'), cats: [...p.querySelectorAll('.snav [role=tab]')].map((b) => b.textContent + ':' + b.getAttribute('aria-selected')),
      shown: [...p.querySelectorAll('[role=tabpanel]')].filter((x) => !x.hidden).map((x) => x.id), foot: [...p.querySelectorAll('.sf button')].map((b) => b.id + ':' + b.textContent), boxes: [...p.querySelectorAll('#tsP-video .sg h4')].map((h) => h.textContent) }; });
    assert.ok(w.w >= 760 && w.h >= 520, 'a larger window: ' + JSON.stringify(w)); assert.ok(near(w.x + w.w / 2, 800, 2), 'in the middle'); assert.ok(w.fw, 'floating');
    assert.deepEqual(w.cats, ['Video platforms:true', 'Claude:false' /* D143 */, 'Editor:false', 'About:false']); assert.deepEqual(w.shown, ['tsP-video']);   // round 10 (D74): Video platforms replaced Tein assert.deepEqual(w.foot, ['tsCancel:Cancel', 'tsOk:Save']); assert.equal(w.boxes[0], 'Tein', 'the Tein box first (round 10, D74)');
    assert.deepEqual(await page.evaluate((ids) => ids.filter((id) => document.querySelectorAll('#tnSetPanel #' + id).length !== 1), IDS), [], 'every setting and button keeps its id, once');
    assert.match(await page.$eval('#tnSetPanel .st', (e) => e.textContent), /••beef/, 'the key shows masked'); assert.ok(!(await page.$eval('#tnSetPanel', (e) => e.innerHTML)).includes('sk_'), 'no key in the page');
    // categories by mouse and by keys
    await page.click('#tsC-editor'); await sleep(100); assert.deepEqual(await page.$$eval('#tnSetPanel [role=tabpanel]', (l) => l.filter((x) => !x.hidden).map((x) => x.id)), ['tsP-editor']);
    assert.deepEqual(await page.$$eval('#tsP-editor .sg h4', (l) => l.map((h) => h.textContent)), ['Appearance', 'Views', 'Start again']);
    await page.keyboard.press('ArrowDown'); await sleep(100); assert.equal(await page.evaluate(() => document.activeElement.id), 'tsC-about'); assert.equal(await page.$eval('#tsP-about', (e) => e.hidden), false);
    assert.match(await page.$eval('#tsP-about', (e) => e.textContent), /Based on Seedance 3D Blockout Editor by Sirio Berati \(Apache-2\.0\)/);
    await page.click('#tsC-editor'); await sleep(100);
    // Resolve's form: labels right-aligned in their own column, checkboxes, flat dropdowns with a chevron
    const f = await page.evaluate(() => { const ls = [...document.querySelectorAll('#tsP-editor .sl')].filter((l) => l.textContent), rights = ls.map((l) => Math.round(l.getBoundingClientRect().right));
      return { align: [...new Set(ls.map((l) => getComputedStyle(l).textAlign))], col: Math.max(...rights) - Math.min(...rights), boxes: ['tsFollow', 'tsLink'].map((id) => document.getElementById(id).type), sw: document.querySelectorAll('#tnSetPanel .sw').length,
        sel: [...document.querySelectorAll('#tsP-editor select')].map((s) => getComputedStyle(s).appearance + ' ' + (getComputedStyle(s).backgroundImage.includes('linear-gradient') ? 'chevron' : 'none')) }; });
    assert.deepEqual(f.align, ['right']); assert.ok(f.col <= 1, 'one label column: ' + f.col); assert.deepEqual(f.boxes, ['checkbox', 'checkbox']); assert.equal(f.sw, 0, 'no switches');
    assert.ok(f.sel.length === 4 && f.sel.every((x) => x === 'none chevron'), 'flat dropdowns with a chevron: ' + f.sel);
    // Cancel takes back what showed at once: theme, layout, follow
    const state = () => page.evaluate(() => ({ theme: document.documentElement.dataset.theme, lay: document.querySelector('#sLayout').value, follow: !!window.ED.S.follow }));
    const s0 = await state();
    await page.select('#tsTheme', 'sepia'); await page.select('#tsLayout', 'focus'); await page.click('#tsFollow'); await sleep(250);
    const s1 = await state(); assert.deepEqual(s1, { theme: 'sepia', lay: 'focus', follow: !s0.follow }, 'the changes show at once');
    assert.equal(await page.$eval('#tsFollow', (e) => e.checked), !s0.follow, 'the checkbox follows');
    await page.click('#tsCancel'); await sleep(250); assert.deepEqual(await state(), s0, 'Cancel took them all back'); assert.equal(await isOpen(page, '#tnSetPanel'), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-theme')), s0.theme, 'and the stored theme too');
    // Save keeps them
    await page.click('#tnGear'); await sleep(300); await page.click('#tsC-editor'); await page.select('#tsTheme', 'light'); await page.select('#tsLayout', 'sbs'); await sleep(150);
    await page.click('#tsOk'); await sleep(250); assert.deepEqual(await state(), { theme: 'light', lay: 'sbs', follow: s0.follow }, 'Save kept them'); assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-theme')), 'light');
    // a click outside closes it like Cancel; × and Esc too
    await page.click('#tnGear'); await sleep(300); assert.equal(await page.$eval('#tsP-editor', (e) => e.hidden), false, 'it opens on the last category'); await page.select('#tsTheme', 'black'); await sleep(100);
    await page.mouse.click(1450, 300); await sleep(250); assert.equal(await isOpen(page, '#tnSetPanel'), false, 'a click outside closes it'); assert.equal((await state()).theme, 'light', 'and takes the change back');
    await page.click('#tnGear'); await sleep(300); await page.select('#tsTheme', 'nebula'); await page.keyboard.press('Escape'); await sleep(200); assert.equal((await state()).theme, 'light', 'Esc takes it back');
    await page.click('#tnGear'); await sleep(300); await page.select('#tsTheme', 'nebula'); await page.click('#tsX'); await sleep(200); assert.equal((await state()).theme, 'light', '× takes it back');
    assert.equal(reqs.filter((u) => /settings-ui\.css/.test(u)).length, 1, 'the styles were fetched once');
    // the key buttons act at once, and Cancel does not undo them (stand-in helper, no real key)
    await page.click('#tnGear'); await sleep(300); await page.click('#tsC-video'); await sleep(100);
    await page.click('#tsTest'); await sleep(250); assert.equal(await page.$eval('#tsMsg', (e) => e.textContent), 'Connected. Nothing was charged.');
    await page.click('#tsReplace'); await sleep(150); assert.equal(await page.$eval('#tsIn', (e) => e.type), 'password', 'Replace key shows the masked field'); await page.click('#tsCancelKey'); await sleep(150);
    await page.click('#tsDel'); await sleep(100); assert.equal(await page.$eval('#tsDel', (e) => e.textContent), 'Yes, remove the key'); await page.click('#tsDel'); await sleep(300);
    assert.match(await page.$eval('#tnSetPanel .st', (e) => e.textContent), /No API key saved/); await page.click('#tsCancel'); await sleep(200);
    assert.deepEqual(await page.evaluate(() => window.__keyCalls.filter((c) => !/status$/.test(c))), ['POST /key/test', 'DELETE /key'], 'Test and Remove went to the helper at once');
    assert.deepEqual(errs, []);
    await page.close();
    // five themes at 1280 x 800: inside the viewport; text 4.5:1, controls and their edges 3:1, in every category (a filled button is told by its fill and text: its label is checked against the fill)
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id, key: { set: true, last4: 'beef', store: 'file', test: false } });
      await page.click('#tnGear'); await sleep(450); const bad = [], low = {};
      const r = await box(page, '#tnSetPanel'); if (r.x < 0 || r.y < 0 || r.r > 1280 || r.b > 800) bad.push('outside the viewport ' + JSON.stringify(r));
      for (const c of ['video', 'mcp', 'editor', 'about']) {
        await page.click('#tsC-' + c); await sleep(120);
        const got = await page.evaluate(() => { const out = [], min = {}; const note = (k, v) => { min[k] = Math.min(min[k] ?? 99, v); };
          for (const e of document.querySelectorAll('#tnSetPanel *')) { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || e.closest('[hidden]')) continue;
            const cs = getComputedStyle(e), own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            if (own && !e.matches('option')) { const fill = window.__rgb(cs.backgroundColor), bg = fill[3] > 0.5 ? window.__over(fill, window.__bg(e.parentElement)) : window.__bg(e), v = window.__ratio(window.__rgb(cs.color), bg); note('text', v); if (v < 4.5) out.push(`text "${e.textContent.trim().slice(0, 24)}" ${v.toFixed(2)}`); }
            if (e.matches('select, input:not([type=checkbox], [type=radio])')) { const v = window.__ratio(window.__rgb(cs.backgroundColor), window.__bg(e.parentElement)); note('field', v); if (v < 1.15) out.push(`field ${e.id || e.tagName} ${v.toFixed(2)}`); }   // round 7 (D52): a field is told by its fill against its box (Resolve), its edge may be quiet
            else if (e.matches('button:not(.fw-x):not(.blue):not(.snav button):not(.seg button), input')) { const bc = window.__rgb(cs.borderTopColor), v = window.__ratio(bc, window.__bg(e.parentElement)); note('control', v); if (cs.borderTopStyle !== 'none' && v < 3) out.push(`edge ${e.id || e.tagName} ${v.toFixed(2)}`); }
            if (e.matches('.fw-x')) { const v = window.__ratio(window.__rgb(cs.backgroundColor), window.__bg(e.parentElement)); note('x', v); if (v < 3) out.push('X ' + v.toFixed(2)); } }
          const sel = document.querySelector('.snav [aria-selected=true]'), v = window.__ratio(window.__bg(sel), window.__bg(sel.parentElement)); note('selected', v);
          return { out, min }; });
        bad.push(...got.out.map((x) => c + ': ' + x)); for (const [k, v] of Object.entries(got.min)) low[k] = Math.min(low[k] ?? 99, +v.toFixed(2));
      }
      nums[id] = low; if (bad.length) fails[id] = bad; await page.close();
    }
    console.log('# Settings, lowest contrast per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK53
// round 8 (D55, D61): the page bar's Camera / Look went; the header's 3D and Camera do its job. The active view button is
// filled in its view colour, its words 4.5:1 on the fill; a click and keys 1 and 3 switch
test('Camera / Look (AK53, round 8 AK69, AK75): the header\'s 3D and Camera switch the main view, the active one filled and readable, keys 1 and 3 still work, five themes', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id });
      const st = () => page.evaluate(() => { const a = document.querySelector('.tb-views button.on'), cs = a && getComputedStyle(a);
        return { pages: [...document.querySelectorAll('#shPages [data-page]')].map((x) => x.dataset.page), layout: window.ED.S.layout, on: a && a.id, ink: a ? window.__ratio(window.__rgb(cs.color), window.__bg(a)) : 0, filled: a ? window.__rgb(cs.backgroundColor)[3] > 0.9 : false }; });
      let s = await st(); const bad = [];
      if (s.pages.length) bad.push('pages ' + s.pages);   // round 9 (D65): no page buttons; Scene is the header's Scenes
      const check = (s, want) => { if (s.on !== want) bad.push('active ' + s.on + ' not ' + want); if (!s.filled || s.ink < 4.5) bad.push(`${s.on} not filled and readable (${s.ink.toFixed(2)})`); };
      await page.click('#bLcam'); await sleep(350); s = await st(); check(s, 'bLcam'); if (s.layout !== 'cam') bad.push('Camera: ' + s.layout);
      await page.click('#bL3d'); await sleep(350); s = await st(); check(s, 'bL3d'); if (s.layout !== '3d') bad.push('3D: ' + s.layout);
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', bubbles: true })); }); await sleep(400); s = await st(); if (s.on !== 'bLcam' || s.layout !== 'cam') bad.push('key 3: ' + s.on + ' ' + s.layout);
      await page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }))); await sleep(400); s = await st(); if (s.on !== 'bL3d' || s.layout !== '3d') bad.push('key 1: ' + s.on + ' ' + s.layout);
      if (errs.length) bad.push(...errs); if (bad.length) fails[id] = bad;
      await page.close();
    }
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK54
test('speed graph lane (AK54): black in Nebula, Resolve and Black, white in Light and Sepia; labels 4.5:1, lines 3:1 on it', { timeout: 240000 }, async (t) => {
  // the colours the graph draws (editor.js GC), checked against the lane's own black or white
  const src = fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8'), m = /const GC = (\{ d: \{[^}]+\},\s*l: \{[^}]+\} \});/.exec(src); assert.ok(m, 'the palette is in editor.js');
  const GC = Function('return ' + m[1])(), hex = (h) => (h.length === 4 ? [1, 2, 3].map((i) => parseInt(h[i] + h[i], 16)) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))), lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const ratio = (a, b) => { const L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]); const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const pal = {}; for (const [k, ground] of [['d', [0, 0, 0]], ['l', [255, 255, 255]]]) { pal[k] = {}; for (const c of ['lab', 'sp', 'cur', 'g1', 'cut', 'cutT', 'mute', 'spk', 'sel']) pal[k][c] = +ratio(hex(GC[k][c]), ground).toFixed(2);
    for (const c of ['lab', 'cutT', 'mute', 'spk']) assert.ok(pal[k][c] >= 4.5, `${k} ${c} ${pal[k][c]} (text)`); for (const c of ['sp', 'cur', 'g1', 'cut', 'sel']) assert.ok(pal[k][c] >= 3, `${k} ${c} ${pal[k][c]} (line)`); }
  console.log('# graph colours against their lane: ' + JSON.stringify(pal));
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id }); const bad = [], light = id === 'light' || id === 'sepia';
      await page.evaluate(() => { if (!window.ED.S.graph) document.querySelector('#bGraph').click(); window.ED.seek(0); }); await sleep(400);
      const css = await page.evaluate(() => { const gt = document.querySelector('#gtrk'), lab = document.querySelector('#tracks .lab.g'); return { lane: window.__rgb(getComputedStyle(gt).backgroundColor).slice(0, 3).join(), head: window.__rgb(getComputedStyle(lab).backgroundColor).slice(0, 3).join(), filter: getComputedStyle(gt.querySelector('canvas')).filter,
        headText: window.__ratio(window.__rgb(getComputedStyle(lab).color), window.__bg(lab)), edge: window.__ratio(window.__rgb(getComputedStyle(gt).boxShadow.match(/^(rgba?\([^)]*\))/)[1]), window.__rgb(getComputedStyle(document.querySelector('#ktrk')).backgroundColor)) }; });
      const want = light ? '255,255,255' : '0,0,0'; if (css.lane !== want || css.head !== want) bad.push(`lane ${css.lane}, head ${css.head}`); if (css.filter !== 'none') bad.push('canvas filter ' + css.filter);
      if (css.headText < 4.5) bad.push('lane head text ' + css.headText.toFixed(2));
      // from the screen: the axis label and the blue speed line, each against the lane
      const r = await page.evaluate(() => { const c = document.querySelector('#gtrk canvas').getBoundingClientRect(), y = window.ED.gY(1); return { x: Math.round(c.left), y: Math.round(c.top), w: Math.round(c.width), h: Math.round(c.height), ly: Math.round(y) }; });
      const shot = Buffer.from(await page.screenshot({ clip: { x: r.x, y: r.y, width: r.w, height: r.h } })).toString('base64');
      const px = await page.evaluate(async (b64, ly, ground) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const sx = img.width / c.width;
        const at = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data, out = []; for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]); return out; };
        const label = Math.max(...at(4, Math.max(0, ly - 12), 70, 10).map((p) => window.__ratio(p, ground)));
        const blue = at(0, 0, img.width, img.height).filter((p) => p[2] > p[0] + 60 && p[2] > p[1] + 30); const line = blue.length ? Math.max(...blue.map((p) => window.__ratio(p, ground))) : 0; void sx;
        return { label, line, blue: blue.length }; }, shot, r.ly, light ? [255, 255, 255] : [0, 0, 0]);
      if (px.label < 4.5) bad.push('axis label ' + px.label.toFixed(2)); if (px.line < 3) bad.push('speed line ' + px.line.toFixed(2) + ' (' + px.blue + ' px)');
      nums[id] = { label: +px.label.toFixed(2), line: +px.line.toFixed(2), head: +css.headText.toFixed(2), edge: +css.edge.toFixed(2) };
      // the theme changes while the graph shows: it is drawn again in the new colours at once
      if (id === 'grey') { const before = await page.evaluate(() => document.querySelector('#gtrk canvas').toDataURL()); await page.evaluate(async () => { const m = await import('/theme-ui.js'); m.applyTheme('light'); }); await sleep(300);
        if (before === await page.evaluate(() => document.querySelector('#gtrk canvas').toDataURL())) bad.push('not redrawn on a theme change'); }
      if (errs.length) bad.push(...errs); if (bad.length) fails[id] = bad;
      await page.close();
    }
    console.log('# speed graph lane per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});
