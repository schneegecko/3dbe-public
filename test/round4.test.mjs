// UX round 4, editor part (spec D31 to D34, AK42 to AK47): focus on floating windows, Timing and the speed graph lane, lane
// heights, the one tool row, Export Blockouts. Fork file. Needs Chrome or Edge (browser.mjs). The helper never runs here:
// its project list is answered, every other call gets a plain 404 (never the real 5812).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';
import { LANES, LANE_SIZES, laneSize } from '../windows-ui.js';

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
  await page.evaluate(TOOLS);
  return { page, errs };
}
const ready = async (page) => { await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && ['#bDraftTop', '#toolStrip', '#shPages', '#fwSplitTl', '#bResetLayout', '#spPop', '#fwLane-ktrk', '.zgrp'].every((s) => document.querySelector(s)), { timeout: 30000 }); await sleep(500); };
const press = (page, o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
async function drag(page, sel, dx, dy) {
  const b = await box(page, sel), x = b.x + Math.min(30, b.w / 2), y = b.y + b.h / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up(); await sleep(150);
}
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
// in the page: any CSS colour (rgb, color(srgb …), color-mix, a token) as [r, g, b, a]; composite and WCAG contrast
const TOOLS = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  window.__rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  window.__tok = (k) => { const i = document.createElement('i'); i.style.color = 'var(' + k + ')'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
  window.__over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  window.__ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__bg = (e) => { const st = []; for (let x = e; x; x = x.parentElement) { const c = window.__rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] >= 0.99) break; } } let o = window.__rgb(getComputedStyle(document.body).backgroundColor); for (const c of st.reverse()) o = window.__over(c, o); return o; };   // round 8: a group may be transparent
})()`;

// ---------------------------------------------------------------- AK42
test('focus on floating windows (AK42): a deep shadow, the rest dims a little, the dim takes no clicks and never covers a window', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const nums = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id });
      // the help, a window on the page layer
      await page.evaluate(() => window.ED.toggleHelp(true)); await page.waitForFunction(() => { const d = document.querySelector('#fwDim'); return d && d.classList.contains('on') && +getComputedStyle(d).opacity > 0.99; }, { timeout: 5000 }).catch(() => {});   // the fade (0.18 s); a busy machine is slower
      const h = await page.evaluate(() => { const d = document.querySelector('#fwDim'), w = document.querySelector('#help'), cs = getComputedStyle(d), r = w.getBoundingClientRect();
        const v = document.querySelector('#views').getBoundingClientRect(), hit = document.elementFromPoint(v.left + 20, v.bottom - 20), sh = getComputedStyle(w).boxShadow, blur = Math.max(...[...sh.matchAll(/px (-?[\d.]+)px (-?[\d.]+)px/g)].map((m) => +m[2]));
        const dim = window.__rgb(cs.backgroundColor), panel = window.__rgb(window.__tok('--t-panel')), ink = window.__rgb(window.__tok('--t-ink')), muted = window.__rgb(window.__tok('--t-muted')), dp = window.__over(dim, panel);
        return { on: d.classList.contains('on'), op: +cs.opacity, pe: cs.pointerEvents, sameParent: d.parentElement === w.parentElement, z: [+cs.zIndex, +getComputedStyle(w).zIndex], next: d.nextElementSibling === w,
          front: !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('#help'), hit: hit && !hit.closest('.fw-dim') && !!hit.closest('#views'), blur,
          ink: window.__ratio(window.__over(dim, ink), dp), muted: window.__ratio(window.__over(dim, muted), dp), drop: Math.max(window.__ratio(panel, dp), window.__ratio(ink, window.__over(dim, ink))), alpha: dim[3] }; });
      assert.ok(h.on && h.op > 0.99, id + ': the dim shows'); assert.equal(h.pe, 'none', id + ': the dim takes no clicks'); assert.ok(h.hit, id + ': a click in the views reaches the views');
      assert.ok(h.sameParent && h.next && h.z[0] < h.z[1], id + ': right under the window ' + JSON.stringify(h.z)); assert.ok(h.front, id + ': the window is in front of the dim');
      assert.ok(h.blur >= 40, id + ': a deep, soft shadow (blur ' + h.blur + ' px)');
      assert.ok(h.ink >= 4.5 && h.muted >= 3, id + `: the work area stays readable under the dim (text ${h.ink.toFixed(2)}, muted ${h.muted.toFixed(2)})`);
      assert.ok(h.drop >= 1.3, id + ': the dim is visible (the brighter of panel and text against itself dimmed: ' + h.drop.toFixed(2) + ')');
      nums[id] = { alpha: +h.alpha.toFixed(2), blur: h.blur, text: +h.ink.toFixed(2), muted: +h.muted.toFixed(2), drop: +h.drop.toFixed(2) };
      // Speed / timing on its own: a window nested in the editor; the dim goes into its stacking context, right under it
      await page.evaluate(() => window.ED.toggleHelp(false)); await sleep(50); await page.click('#ddSpeed'); await sleep(100); await page.waitForFunction(() => { const d = document.querySelector('#fwDim'); return d && d.classList.contains('on') && +getComputedStyle(d).opacity > 0.99; }, { timeout: 5000 }).catch(() => {});   // the fade (0.18 s); a busy machine is slower
      const s = await page.evaluate(() => { const d = document.querySelector('#fwDim'), w = document.querySelector('#spPop'), r = w.getBoundingClientRect(); return { on: d.classList.contains('on'), next: d.nextElementSibling === w, z: [+getComputedStyle(d).zIndex, +getComputedStyle(w).zIndex], front: !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('#spPop') }; });
      assert.ok(s.on && s.next && s.z[0] < s.z[1] && s.front, id + ': Speed / timing above its dim ' + JSON.stringify(s));
      // two windows: the dim stays under the lower one, both stay in front of it
      await page.evaluate(() => window.ED.toggleHelp(true)); await sleep(300);
      assert.equal(await page.evaluate(() => document.querySelector('#fwDim').nextElementSibling.id), 'spPop', id + ': under the lowest window');
      // the last one closes: the dim goes
      await press(page, { key: 'Escape', code: 'Escape' }); await press(page, { key: 'Escape', code: 'Escape' });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#fwDim')).visibility === 'hidden', { timeout: 5000 }).catch(() => {});   // the fade ends (0.18 s); a busy machine is slower
      assert.deepEqual(await page.evaluate(() => { const d = document.querySelector('#fwDim'), cs = getComputedStyle(d); return [d.classList.contains('on'), cs.visibility, window.FW.windows().filter((w) => w.open).length]; }), [false, 'hidden', 0], id + ': gone with the last window');
      assert.deepEqual(errs, [], id);
      await page.close();
    }
    console.log('# dim and shadow per theme: ' + JSON.stringify(nums));
    // every floating window gets the shadow, also one that sets its own (Lucia's #luWin sets 0 18px 50px)
    const { page } = await openEditor(browser, srv, { width: 1280, height: 800 });
    const own = await page.evaluate(async () => { const { makeFloating } = await import('./windows-ui.js'); const st = document.createElement('style'); st.textContent = '#tw{position:fixed;left:40px;top:40px;width:300px;height:200px;box-shadow:0 1px 2px red}'; document.head.append(st);
      const el = document.createElement('div'); el.id = 'tw'; el.innerHTML = '<div class="fw-head">x</div>'; document.body.append(el); makeFloating(el, 'tw', { close: () => el.remove() }); await new Promise((ok) => setTimeout(ok, 200)); return getComputedStyle(el).boxShadow; });
    assert.match(own, /90px 22px/, 'the window shadow wins over a window\'s own (round 5: the larger halo, D36): ' + own);
    // reduced motion: no fade
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#fwDim')).transitionDuration.split(',')[0].trim()), '0s');
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK43
// round 8 (D55): the page bar's Timing went; the Speed graph eye is its one control, marked so it stands out
test('Timing (AK43, round 8 AK69): the Speed graph eye turns the speed graph on and off, shows the state, stands out from the other eyes', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    const st = () => page.evaluate(() => ({ graph: window.ED.S.graph, pressed: document.querySelector('.eye[data-eye="graph"]').getAttribute('aria-pressed'), eyeOff: document.querySelector('.eye[data-eye="graph"]').classList.contains('off'), shown: getComputedStyle(document.querySelector('#gtrk')).display !== 'none' }));
    const g0 = (await st()).graph;
    await page.click('.eye[data-eye="graph"]'); await sleep(350);
    assert.deepEqual(await st(), { graph: !g0, pressed: String(!g0), eyeOff: g0, shown: !g0 }, 'the eye turns it ' + (g0 ? 'off' : 'on'));
    await page.click('.eye[data-eye="graph"]'); await sleep(350);
    assert.deepEqual(await st(), { graph: g0, pressed: String(g0), eyeOff: !g0, shown: g0 }, 'and back');
    await page.evaluate(() => document.querySelector('#bGraph').click()); await sleep(350);
    assert.deepEqual(await st(), { graph: !g0, pressed: String(!g0), eyeOff: g0, shown: !g0 }, 'the eye and the graph switch share one state');
    assert.equal(await page.evaluate(() => document.querySelector('#shPages [data-page="timing"]')), null, 'no Timing in the page bar');
    assert.equal(await page.evaluate(() => document.querySelector('.eye[data-eye="graph"]').title), 'Show or hide the speed graph (Timing)');
    assert.deepEqual(errs, []);
    await page.close();
    // round 5 (D39): the lane is black or white now, no tint; its contrast is tested in round5.test.mjs (AK54)
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK44
test('lane heights (AK44): a handle at each lane head\'s lower edge, drag, keys, double click, All lanes, kept; the canvases follow, one update per frame', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { width: 1600, height: 900 });
    const hs = await page.evaluate((ids) => ids.map((id) => { const h = document.getElementById('fwLane-' + id), lane = document.getElementById(id); return [id, !!h && h.parentElement === lane.previousElementSibling && h.classList.contains('fw-lane'), h && h.getAttribute('role'), h && h.getAttribute('aria-orientation')]; }), Object.keys(LANES));
    for (const [id, inHead, role, o] of hs) { assert.ok(inHead, id + ': handle in its lane head'); assert.equal(role, 'separator', id); assert.equal(o, 'horizontal', id); }
    const h = (id) => page.evaluate((x) => document.getElementById(x).getBoundingClientRect().height, id);
    // the handle sits at the head's lower edge, on screen
    const hb = await box(page, '#fwLane-ktrk'), lb = await box(page, '#lEdit'); assert.ok(near(hb.b, lb.b + 2, 1) && hb.h <= 8, 'at the lower edge: ' + JSON.stringify([hb, lb]));
    // drag: taller, the keys centred in it, stored; a click on the handle never selects the layer
    const k0 = await h('ktrk'); assert.equal(k0, 24);
    await page.evaluate(() => window.ED.setKeyHere()); await sleep(200);
    const tl0 = await h('tl');
    await drag(page, '#fwLane-ktrk', 0, 30);
    assert.ok(near(await h('ktrk'), 54, 1), 'Camera lane 24 -> ' + await h('ktrk')); assert.ok(near(await h('tl'), tl0 + 30, 2), 'the timeline grows with it');
    assert.equal((await page.evaluate(() => window.FW.layout().lanes)).ktrk, 54);
    const kd = await page.evaluate(() => { const l = document.querySelector('#ktrk').getBoundingClientRect(), d = [...document.querySelectorAll('#ktrk .kd')].map((e) => e.getBoundingClientRect()); return d.map((r) => Math.abs((r.top + r.bottom) / 2 - (l.top + l.bottom) / 2)); });
    assert.ok(kd.length && kd.every((v) => v <= 1.5), 'keys centred in the taller lane: ' + JSON.stringify(kd));
    // bounds: the key lane never below 24 px (hit target, AK9) nor above 96
    await drag(page, '#fwLane-ktrk', 0, -300); assert.equal(await h('ktrk'), 24, 'minimum');
    await drag(page, '#fwLane-ktrk', 0, 400); assert.equal(await h('ktrk'), 96, 'maximum');
    // double click: back to the default and forgotten
    { const b = await box(page, '#fwLane-ktrk'); await page.mouse.click(b.x + 30, b.y + b.h / 2, { clickCount: 2 }); } await sleep(200);
    assert.equal(await h('ktrk'), 24); assert.equal((await page.evaluate(() => window.FW.layout().lanes)).ktrk, undefined);
    // keys on the handle: down taller, Shift a bigger step, Home the minimum; the timeline never moves its playhead
    const pt = await page.evaluate(() => window.ED.S.pt);
    await page.focus('#fwLane-strk'); await page.keyboard.press('ArrowDown'); await sleep(120); assert.equal(await h('strk'), 40);
    await page.keyboard.down('Shift'); await page.keyboard.press('ArrowDown'); await page.keyboard.up('Shift'); await sleep(120); assert.equal(await h('strk'), 96, 'clamped to the maximum');
    await page.keyboard.press('Home'); await sleep(120); assert.equal(await h('strk'), LANES.strk[1]);
    assert.equal(await page.evaluate(() => +document.querySelector('#fwLane-strk').getAttribute('aria-valuenow')), LANES.strk[1]);
    assert.equal(await page.evaluate(() => window.ED.S.pt), pt, 'the arrows never reached the timeline');
    // the speed graph: its canvas is drawn again at the new size, without a reload
    await page.evaluate(() => { if (!window.ED.S.graph) document.querySelector('#bGraph').click(); }); await sleep(300);
    await drag(page, '#fwLane-gtrk', 0, 60);
    const gc = await page.evaluate(() => { const t = document.querySelector('#gtrk'), c = t.querySelector('canvas'), pr = Math.min(devicePixelRatio || 1, 2); return { lane: t.clientHeight, canvas: c.height / pr }; });
    assert.ok(near(gc.lane, 210, 1) && near(gc.canvas, gc.lane, 1), 'graph canvas follows: ' + JSON.stringify(gc));
    // one size update per animation frame while dragging: ten moves in one frame, one apply
    const per = await page.evaluate(async () => { const hd = document.querySelector('#fwLane-ttrk'), r = hd.getBoundingClientRect(), E = window.ED, on = E.onResize; let n = 0; E.onResize = (...a) => { n++; return on(...a); };
      const ev = (type, y) => hd.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 7, clientX: r.left + 20, clientY: y }));
      await new Promise((ok) => requestAnimationFrame(ok)); const f0 = window.FW.stats.frames;
      ev('pointerdown', r.top + 3); for (let i = 1; i <= 10; i++) ev('pointermove', r.top + 3 + i * 2);
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); ev('pointerup', r.top + 23); E.onResize = on;
      return { applies: n, frames: window.FW.stats.frames - f0, h: document.querySelector('#ttrk').getBoundingClientRect().height }; });
    assert.equal(per.applies, 1, 'one size update for ten moves in one frame: ' + JSON.stringify(per)); assert.equal(per.h, 44);
    // View · All lanes: large, small, medium; the pressed one is marked
    const sizes = () => page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, document.getElementById(id).getBoundingClientRect().height])), ['ktrk', 'strk', 'gtrk', 'qtrk']);
    await page.click('#ddView'); await sleep(150); await page.click('#bLanesL'); await sleep(250);
    let sz = await sizes(); assert.equal(sz.ktrk, laneSize('ktrk', LANE_SIZES.large)); assert.equal(sz.gtrk, laneSize('gtrk', LANE_SIZES.large)); assert.equal(sz.qtrk, laneSize('qtrk', LANE_SIZES.large));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#fwLanes button')].map((b) => b.getAttribute('aria-pressed'))), ['false', 'false', 'true']);
    // kept across a reload
    await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page); await page.evaluate(() => { if (!window.ED.S.graph) document.querySelector('#bGraph').click(); }); await sleep(300);
    sz = await sizes(); assert.equal(sz.ktrk, laneSize('ktrk', LANE_SIZES.large), 'kept after a reload'); assert.equal(sz.gtrk, laneSize('gtrk', LANE_SIZES.large));
    await page.click('#ddView'); await sleep(150); await page.click('#bLanesS'); await sleep(250); sz = await sizes();
    assert.equal(sz.ktrk, 24, 'small keeps the 24 px hit target'); assert.equal(sz.gtrk, laneSize('gtrk', LANE_SIZES.small));
    await page.click('#bLanesM'); await sleep(250); sz = await sizes(); assert.equal(sz.ktrk, 24); assert.equal(sz.gtrk, 150); assert.deepEqual((await page.evaluate(() => window.FW.layout().lanes)), {});
    // Reset layout forgets them too
    await page.click('#bLanesL'); await sleep(200); await page.click('#bResetLayout'); await sleep(250);
    assert.equal(await h('ktrk'), 24); assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-layout')), null);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK45
test('one tool row (AK45): one row at 1712 and 1280, the rest in More, every id kept, groups tinted and readable in five themes, the views taller', { timeout: 300000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  // every id of the old tool strip and transport row (dc517ca)
  const IDS = ['bRot', 'bMove', 'bSpace', 'tsPrevK', 'tsKeyDot', 'tsNextK', 'bKey', 'bAuto', 'bAnimate', 'bDelK', 'ddKeys', 'bSplit', 'bZoom', 'bZoomReset', 'bMoves', 'bTrack', 'iLook', 'iLevel', 'iReset', 'bFrame', 'tsChips', 'tsAuto', 'tsTrack',
    'tr', 'bStart', 'bPrevK', 'bB1', 'bPlay', 'bF1', 'bNextK', 'tm', 'ddSpeed', 'sSlow', 'bSlow', 'nFrz', 'bFrz', 'bNote', 'bFix', 'bAssist', 'bHold', 'bRamp', 'bFast', 'cFit', 'len', 'bCamC', 'bGraph', 'bSimple'];
  const KEEP = ['tsPrevK', 'tsKeyDot', 'tsNextK', 'bKey', 'bAuto', 'bAnimate', 'bDelK', 'bSmooth', 'bSimplify', 'bPlay', 'bNote'];
  try {
    const row = (page) => page.evaluate((keep) => {
      const s = document.querySelector('#toolStrip'), R = s.getBoundingClientRect(), mid = (r) => (r.top + r.bottom) / 2;
      const items = [...s.querySelectorAll('.tg > *, #tsMore')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 1);
      return { h: R.height, spill: s.scrollWidth - s.clientWidth, off: items.filter((e) => { const r = e.getBoundingClientRect(); return Math.abs(mid(r) - mid(R)) > 3 || r.right > innerWidth + 0.5 || r.left < -0.5; }).map((e) => e.id || e.className),
        more: [...document.querySelectorAll('.ts-more .pop > *')].map((e) => e.id || e.className || e.tagName.toLowerCase()), keep: keep.filter((id) => { const e = document.getElementById(id), r = e && e.getBoundingClientRect(); return !e || !e.getClientRects().length || r.width < 2 || !!e.closest('.pop'); }) };
    }, KEEP);
    const { page, errs } = await openEditor(browser, srv, { width: 1712, height: 1000, theme: 'grey' });
    const ids = await page.evaluate((l) => l.filter((id) => document.querySelectorAll('#' + id).length !== 1), IDS); assert.deepEqual(ids, [], 'every id still exists, once');
    for (const s of SHORTCUTS) for (const id of s.ids || []) { const tip = await page.evaluate((x) => (document.getElementById(x) || {}).title || '', id); assert.ok(tip.includes(s.keys[0]), id + ' keeps its shortcut in the tooltip: ' + tip); }
    let r = await row(page); console.log('# 1712: More holds ' + JSON.stringify(r.more));
    assert.ok(r.h <= 40 && r.spill <= 0, '1712: one row ' + JSON.stringify(r)); assert.deepEqual(r.off, [], '1712: nothing off the row'); assert.deepEqual(r.keep, [], '1712: Clean up, keys, Play and + Note in the row');
    assert.deepEqual(r.more, [], '1712: the tool row folds nothing (round 8: Zoom, Local axes, Fit 30 s and length sit in the page bar, D57)');
    // the views gain the old transport row: dc517ca measured 551 px here (header 40, strip 32, transport 50)
    const v = await page.evaluate(() => document.querySelector('#views').getBoundingClientRect().height); console.log('# 1712 x 1000: views ' + v + ' px (551 at dc517ca)');
    assert.ok(v >= 551 + 40, 'views ' + v);
    // playing never refits the row (the time readout changes every frame, its box does not; Play and Pause are one width)
    const moves = await page.evaluate(async () => { let n = 0; const mo = new MutationObserver((l) => { n += l.filter((m) => m.target.id !== 'tm' && m.target.id !== 'bPlay').length; });
      mo.observe(document.querySelector('#toolStrip'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
      document.querySelector('#bPlay').click(); await new Promise((ok) => setTimeout(ok, 2000)); document.querySelector('#bPlay').click(); await new Promise((ok) => setTimeout(ok, 300)); mo.disconnect(); return n; });
    assert.equal(moves, 0, 'no refit while playing');
    // Local axes and Zoom sit in the page bar (round 8, D57), Local axes with its word; it still switches from there
    assert.ok(await page.evaluate(() => { const b = document.querySelector('#shPages #bSpace'); return !!b && /axes/.test(b.textContent); }), 'Local axes in the page bar, with its word');
    // narrower: one row, nothing that matters folds; the rest of the room is the page bar's (round8.test.mjs)
    for (const [w, hh] of [[1280, 800], [1024, 768]]) {
      await page.setViewport({ width: w, height: hh }); await sleep(500); r = await row(page);
      for (let i = 0; i < 20 && r.spill > 0; i++) { await sleep(250); r = await row(page); }   // the refit follows the resize; under the full suite it can come later than 500 ms (0.3.0: seen once at 1024)
      assert.ok(r.h <= 40 && r.spill <= 0, w + ': one row ' + JSON.stringify(r)); assert.deepEqual(r.off, [], w + ': nothing off the row'); assert.deepEqual(r.keep, [], w + ': Clean up, keys, Play and + Note stay');
      assert.ok(r.more.every((x) => ['bAssist', 'dd'].includes(x)), w + ': at most Lucia and Speed / timing in More ' + JSON.stringify(r.more));
      console.log(`# ${w}: tool row More holds ` + JSON.stringify(r.more));
    }
    assert.deepEqual(errs, []);
    await page.close();
    // five themes at 1280: each group on its tint (keys, Clean up yellow, timing orange, notes green, Lucia violet), text 4.5:1, icons 3:1
    const fails = {}, tints = {};
    for (const { id } of THEMES) {
      const { page } = await openEditor(browser, srv, { width: 1280, height: 800, theme: id });
      const got = await page.evaluate(() => {
        const out = [], hue = {}, panel = window.__rgb(window.__tok('--t-panel'));
        for (const g of document.querySelectorAll('#toolStrip .tg:not([hidden])')) {
          const k = g.className.replace('tg tg-', ''), bg = window.__bg(g); hue[k] = bg.slice(0, 3);
          for (const e of g.querySelectorAll('*')) {
            if (!e.getClientRects().length || e.closest('.pop') || e.closest('.ts-sr') || getComputedStyle(e).visibility === 'hidden') continue;
            const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), svg = e.tagName === 'svg';
            if (!own && !svg) continue; const behind = getComputedStyle(e.closest('button') || e).backgroundColor, b = window.__rgb(behind), base = b[3] > 0.5 ? b : bg;
            const r = window.__ratio(window.__rgb(getComputedStyle(e).color), base); if (r < (own ? 4.5 : 3)) out.push(`${k} ${e.id || e.closest('[id]').id} ${own ? 'text' : 'icon'} ${r.toFixed(2)}`);
          }
        }
        return { out, hue, panel: panel.slice(0, 3) }; });
      const same = ['keys', 'clean', 'time', 'notes', 'lu'].filter((k) => got.hue[k] && got.hue[k].join() === got.panel.join());
      if (same.length) got.out.push('not tinted: ' + same.join(', '));
      if (got.out.length) fails[id] = got.out; tints[id] = got.hue;
      await page.close();
    }
    console.log('# group surfaces per theme (rgb): ' + JSON.stringify(tints));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK46
// round 8 (D56): the one export entry is "Export blockout" in the header, left of Generate; its menu opens below it
test('Export blockout (AK46, round 8 AK70): one entry, in the header left of Generate; the menu opens below it, a second click closes it; no title over a description', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {};
    for (const { id } of THEMES) for (const [w, h] of [[1712, 1000], [1280, 800]]) {
      const { page, errs } = await openEditor(browser, srv, { width: w, height: h, theme: id });
      const top = await page.evaluate(() => { const shown = (e) => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0;
        return { label: document.querySelector('#bExport').getAttribute('aria-label'), next: document.querySelector('#bExport').nextElementSibling.id, page: !!document.querySelector('#shPages [data-page="export"]'),
          shown: [...document.querySelectorAll('#tb button, #toolStrip button, #shPages button')].filter((b) => shown(b) && b.id !== 'bExport' && (/export/i.test(b.textContent) || /export video|mp4/i.test(b.title))).map((b) => b.id) }; });
      assert.equal(top.label, 'Export blockout'); assert.equal(top.next, 'bDraftTop', 'left of Generate'); assert.equal(top.page, false, 'not in the page bar'); assert.deepEqual(top.shown, [], 'no second export entry');
      await page.click('#bExport'); await sleep(250);
      const m = await page.evaluate(() => { const menu = document.querySelector('#exMenu'), r = menu.getBoundingClientRect(), item = document.querySelector('#bExport').getBoundingClientRect();
        const hits = [...menu.querySelectorAll('button')].map((b) => { const rg = document.createRange(); rg.selectNodeContents(b.firstChild); const a = rg.getBoundingClientRect(), s = b.querySelector('small').getBoundingClientRect();
          return { look: b.dataset.look, overlap: !(a.bottom <= s.top || s.bottom <= a.top || a.right <= s.left || s.right <= a.left), inside: s.bottom <= b.getBoundingClientRect().bottom + 0.5 }; });
        return { hits, below: r.top >= item.bottom - 0.5, inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
      const bad = m.hits.filter((x) => x.overlap || !x.inside).map((x) => x.look); if (!m.below || !m.inView) bad.push('placed ' + JSON.stringify(m));
      await page.click('#bExport'); await sleep(200);
      if (await page.evaluate(() => !!document.querySelector('#exMenu'))) bad.push('a second click leaves it open');
      if (bad.length) fails[id + ' ' + w] = bad;
      assert.deepEqual(errs, [], id + ' ' + w);
      await page.close();
    }
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});
