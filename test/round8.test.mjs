// UX round 8 (spec D53 to D64, AK69 to AK80): Christian's areas 1 to 6 on his screenshot. The page bar keeps Scene and
// takes the camera aids and the view items in labelled groups; Camera / Look, Timing and Export leave it (keys 1 and 3, the
// Speed graph eye and "Export blockout" left of Generate do their jobs); transport orange with a round Play; the time readout
// is information; the camera's two tools in a tinted camera group; the view buttons in their badge colours; a layout keeps
// the chosen main view; Nebula's dot grid on every work surface; the fix box in the window look. Fork file. Needs Chrome or
// Edge (browser.mjs). The helper never runs: every helper call is answered in the page (never the real 5811/5812), the
// export job and the fix notes are stand-ins in the page, nothing renders, nothing is sent, nothing costs money.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.md': 'text/plain; charset=utf-8' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function browserOr(t) {
  let findChrome, puppeteer; try { ({ findChrome } = await import('../browser.mjs')); findChrome(); puppeteer = (await import('puppeteer-core')).default; } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
  try { return await puppeteer.launch({ executablePath: findChrome(), headless: 'new', args: ['--use-angle=default', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}
// in the page: colours as [r, g, b, a], composite, WCAG contrast, the background up the tree, a token's colour
const TOOLS = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  window.__rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  window.__tok = (k) => { const i = document.createElement('i'); i.style.color = 'var(' + k + ')'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return window.__rgb(c); };
  window.__over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; window.__L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  window.__ratio = (a, b) => { const [x, y] = [window.__L(a), window.__L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__bg = (e) => { const stack = []; for (let x = e; x; x = x.parentElement) { const c = window.__rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } }
    let out = window.__rgb(getComputedStyle(document.body).backgroundColor); for (const c of stack.reverse()) out = window.__over(c, out); return out; };
  window.__shown = (e) => !!e && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]');
})()`;
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
// the helper in the page: the project list; the export job answers "running, 42 %" once started (nothing renders)
async function openEditor(browser, srv, { width = 1712, height = 1000, theme = 'nebula', keep = false } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((list) => {
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    window.__exportRuns = 0;
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase(); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      if (s.endsWith('/api/projects')) return j(list);
      if (/\/job\/export$/.test(s)) { if (m === 'POST') { window.__exportRuns++; return j({ running: true, pct: 3 }); } if (m === 'DELETE') { window.__exportRuns = 0; return j({ ok: true }); } return j(window.__exportRuns ? { running: true, pct: 42 } : { running: false }); }
      return /PUT|POST/.test(m) ? j({ ok: true }) : j({}, 404); }; }, LIST);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  if (!keep) await page.evaluate((v) => { localStorage.clear(); sessionStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await ready(page);
  return { page, errs };
}
const ready = async (page) => { await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && ['#bDraftTop', '#bExport', '#toolStrip', '#shPages', '#bSplit', '#iLook', '#ddView', '#fixbar'].every((s) => document.querySelector(s)), { timeout: 40000 }); await sleep(600); await page.evaluate(TOOLS); };
const press = (page, o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);

const AIDS = ['bSplit', 'bZoom', 'bZoomReset', 'bMoves', 'bTrack', 'iLook', 'iLevel', 'iReset', 'bFrame'];   // area 1
const VIEW = ['zgrp', 'bSpace', 'cFit', 'bSimple'];   // Christian's VIEW group (zgrp = the timeline zoom, cFit sits in its label)
const KEEP = ['tsPrevK', 'tsKeyDot', 'tsNextK', 'bKey', 'bAuto', 'bAnimate', 'bDelK', 'bSmooth', 'bSimplify', 'bPlay', 'bNote', 'bRot', 'bMove'];   // never fold
const MAIN = { '3d': 'vDir', plan: 'vTop', cam: 'vCam' }, BTN = { '3d': 'bL3d', plan: 'bLplan', cam: 'bLcam' };
// where an item lives: 'tools' (tool row, shown), 'bar' (page bar, shown), 'barMore' (the page bar's More), 'toolsMore', 'gone', or 'elsewhere'
const WHERE = `window.__where = (x) => { const e = x === 'zgrp' ? document.querySelector('.zgrp') : document.getElementById(x); if (!e) return 'gone'; const n = e.tagName === 'INPUT' ? e.closest('label') || e : e;
  if (n.closest('#pbMore + .pop, .pb-more .pop')) return 'barMore'; if (n.closest('.ts-more .pop')) return 'toolsMore';
  if (n.closest('#shPages')) return window.__shown(n) && n.getBoundingClientRect().right <= innerWidth + 0.5 ? 'bar' : 'bar, not shown'; if (n.closest('#toolStrip')) return window.__shown(n) ? 'tools' : 'tools, not shown'; return 'elsewhere'; };`;

// ---------------------------------------------------------------- B8 (D62, AK76): a layout keeps the chosen main view (written before the fix)
test('layouts follow the main view (B8, AK76): 3D, Plan or Camera stays the big picture in Editor, Focus, Player and Side by side; keys 1 to 3 keep the layout; the draft dialog still shows the final shot', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const bad = [];
    const st = () => page.evaluate(() => { const v = document.querySelector('#views'), main = document.querySelector('#main'), side = document.querySelector('#side'), mr = main.getBoundingClientRect(), vr = v.getBoundingClientRect();
      return { layout: window.ED.S.layout, preset: window.ED.S.preset, main: main.firstElementChild && main.firstElementChild.id, sel: document.querySelector('#sLayout').value, side: getComputedStyle(side).display, share: +(mr.width * mr.height / (vr.width * vr.height)).toFixed(2),
        views: ['bL3d', 'bLplan', 'bLcam'].filter((id) => document.getElementById(id).classList.contains('on')), lay: [...document.querySelectorAll('#tb [data-preset]')].filter((b) => b.classList.contains('on')).map((b) => b.dataset.preset) }; });
    // the view first, then the layout; then the layout first, then the view
    for (const order of ['view-then-layout', 'layout-then-view']) for (const view of ['3d', 'plan', 'cam']) for (const preset of ['player', 'focus', 'sbs', 'editor']) {
      if (order === 'view-then-layout') { await page.click('#' + BTN[view]); await sleep(120); await page.click(`#tb [data-preset="${preset}"]`); }
      else { await page.click(`#tb [data-preset="${preset}"]`); await sleep(120); await page.click('#' + BTN[view]); }
      await sleep(350); const s = await st(), tag = `${order} ${view} + ${preset}`;
      if (s.layout !== view || s.main !== MAIN[view]) bad.push(`${tag}: main view ${s.layout} (${s.main})`);
      if (s.preset !== preset || s.sel !== preset || s.lay.join() !== preset) bad.push(`${tag}: layout ${s.preset} / ${s.sel} / ${s.lay}`);
      if (s.views.join() !== BTN[view]) bad.push(`${tag}: view buttons ${s.views}`);
      if (preset === 'player' && (s.side !== 'none' || s.share < 0.95)) bad.push(`${tag}: Player shows the main view alone (side ${s.side}, share ${s.share})`);
      if (preset !== 'player' && s.side === 'none') bad.push(`${tag}: the side views are gone`);
    }
    // keys 1 to 3 and Tab switch the main view and keep the layout
    await page.click('#tb [data-preset="player"]'); await sleep(200);
    for (const [k, code, view] of [['1', 'Digit1', '3d'], ['2', 'Digit2', 'plan'], ['3', 'Digit3', 'cam']]) { await press(page, { key: k, code }); await sleep(250); const s = await st(); if (s.layout !== view || s.main !== MAIN[view] || s.preset !== 'player') bad.push(`key ${k} in Player: ${JSON.stringify(s)}`); }
    await press(page, { key: 'Tab', code: 'Tab' }); await sleep(250); { const s = await st(); if (s.layout !== '3d' || s.preset !== 'player') bad.push('Tab in Player: ' + JSON.stringify(s)); }
    // kept across a reload: Player with Plan
    await page.click('#bLplan'); await sleep(250); await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page);
    { const s = await st(); if (s.layout !== 'plan' || s.preset !== 'player' || s.main !== 'vTop') bad.push('after a reload: ' + JSON.stringify(s)); }
    // the draft dialog (Generate) shows the final shot as before, and gives the choice back when it closes
    await page.evaluate(() => window.ED.draft.open(true)); await sleep(600);
    { const s = await st(); if (s.layout !== 'cam' || s.main !== 'vCam') bad.push('draft open: ' + JSON.stringify(s)); }
    await page.evaluate(() => window.ED.draft.close()); await sleep(300);
    { const s = await st(); if (s.layout !== 'plan' || s.preset !== 'player') bad.push('draft closed: ' + JSON.stringify(s)); }
    // tooltips and the toast say what the layouts do now
    const tips = await page.evaluate(() => [...document.querySelectorAll('#tb [data-preset]')].map((b) => b.title));
    for (const tp of tips) if (/final shot/i.test(tp)) bad.push('a layout tooltip still names the final shot: ' + tp);
    bad.push(...errs);
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- B1 to B3 (D55 to D57, AK69 to AK72)
test('page bar, header and tool row (B1 to B3, AK69 to AK72): Scene and two labelled groups below; Export blockout left of Generate; nothing important folds; the page bar has no More (round 9)', { timeout: 300000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const bad = [];
    await page.evaluate(WHERE);
    // B1: one page button, Scene; no Camera / Look, Timing or Export entry in the page bar
    const pb = await page.evaluate(() => ({ pages: [...document.querySelectorAll('#shPages [data-page]')].map((b) => b.dataset.page), text: document.querySelector('#shPages').innerText }));
    if (pb.pages.length) bad.push('page buttons ' + pb.pages);   // round 9 (D65): Scene went to the header's Scenes block
    if (/Camera \/ Look|Timing|Export/i.test(pb.text)) bad.push('the page bar still names an old page: ' + pb.text.replace(/\s+/g, ' '));
    // keys 1 and 3 do Camera / Look's job
    await press(page, { key: '3', code: 'Digit3' }); await sleep(250); if (await page.evaluate(() => window.ED.S.layout) !== 'cam') bad.push('key 3');
    await press(page, { key: '1', code: 'Digit1' }); await sleep(250); if (await page.evaluate(() => window.ED.S.layout) !== '3d') bad.push('key 1');
    // the Speed graph eye does Timing's job and stands out from the other eyes
    const eye = () => page.evaluate(() => { const g = document.querySelector('.eye[data-eye="graph"]'), o = document.querySelector('.eye[data-eye="edit"]'), cg = getComputedStyle(g), co = getComputedStyle(o);
      return { graph: window.ED.S.graph, shown: getComputedStyle(document.querySelector('#gtrk')).display !== 'none', title: g.title, label: g.getAttribute('aria-label'), w: g.getBoundingClientRect().width, ow: o.getBoundingClientRect().width, color: cg.color, ocolor: co.color, ring: cg.boxShadow !== 'none' || parseFloat(cg.borderTopWidth) > 0, pressed: g.getAttribute('aria-pressed') }; });
    let e0 = await eye();
    if (e0.title !== 'Show or hide the speed graph (Timing)') bad.push('graph eye tooltip: ' + e0.title);
    if (!(e0.w >= e0.ow + 2)) bad.push(`graph eye not larger: ${e0.w} vs ${e0.ow}`); if (e0.color === e0.ocolor) bad.push('graph eye in the same colour as the others'); if (e0.ring) bad.push('graph eye with a ring or circle (round 10, D80: an orange icon only)');
    await page.click('.eye[data-eye="graph"]'); await sleep(300); let e1 = await eye();
    if (e1.graph === e0.graph || e1.shown !== e1.graph || e1.pressed !== String(e1.graph)) bad.push('graph eye click: ' + JSON.stringify([e0, e1]));
    await page.click('.eye[data-eye="graph"]'); await sleep(300); e1 = await eye(); if (e1.graph !== e0.graph) bad.push('graph eye back');
    // B2: Export blockout in the header, directly left of Generate, one group; nowhere else
    const ex = await page.evaluate(() => { const b = document.querySelector('#bExport'), g = document.querySelector('#bDraftTop'), cs = getComputedStyle(b);
      const any = [...document.querySelectorAll('#ed button, #ed a')].filter((e) => window.__shown(e) && (/export/i.test(e.textContent) || /export|mp4/i.test(e.title)) && e.id !== 'bExport' && !e.closest('.pop, #exMenu')).map((e) => e.id || e.textContent.trim());
      return { inTb: !!b.closest('#tb'), stash: !!b.closest('#tbStash'), shown: window.__shown(b), next: b.nextElementSibling && b.nextElementSibling.id, group: b.parentElement === g.parentElement && b.parentElement !== document.querySelector('#tb'), role: b.parentElement.getAttribute('role'),
        text: b.textContent.trim(), icon: !!b.querySelector('svg'), border: parseFloat(cs.borderTopWidth), fill: window.__rgb(cs.backgroundColor)[3], any, name: b.getAttribute('aria-label') || b.title }; });
    if (!ex.inTb || ex.stash || !ex.shown) bad.push('Export not shown in the header: ' + JSON.stringify(ex)); if (ex.next !== 'bDraftTop' || !ex.group || ex.role !== 'group') bad.push('Export not left of Generate in one group: ' + JSON.stringify(ex));
    if (ex.text !== 'Export blockout' || !ex.icon) bad.push('Export label ' + ex.text); if (!(ex.border >= 1) || ex.fill > 0.2) bad.push('Export not an outlined secondary button: ' + JSON.stringify(ex));
    if (ex.any.length) bad.push('a second export entry: ' + ex.any);
    // its menu opens under it; a second click closes it
    await page.click('#bExport'); await sleep(250);
    const mn = await page.evaluate(() => { const m = document.querySelector('#exMenu'), r = m && m.getBoundingClientRect(), b = document.querySelector('#bExport').getBoundingClientRect(); return m ? { below: r.top >= b.bottom - 0.5, inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, looks: [...m.querySelectorAll('[data-look]')].map((x) => x.dataset.look) } : null; });
    if (!mn || !mn.below || !mn.inView || mn.looks.join() !== 'neutral,sketch,depth,normal') bad.push('export menu ' + JSON.stringify(mn));
    await page.click('#bExport'); await sleep(200); if (await page.evaluate(() => !!document.querySelector('#exMenu'))) bad.push('a second click leaves the export menu open');
    // the progress shows in the button itself (the job is a stand-in in the page: nothing renders)
    await page.click('#bExport'); await sleep(200); await page.click('#exMenu [data-look="neutral"]'); await sleep(1700);
    const busy = await page.evaluate(() => ({ text: document.querySelector('#bExport').textContent.trim(), cls: document.querySelector('#bExport').classList.contains('busy'), bar: document.querySelector('#shPages').innerText }));
    if (!/^Export · 42 %$/.test(busy.text) || !busy.cls) bad.push('export progress in the button: ' + JSON.stringify(busy)); if (/42 %/.test(busy.bar)) bad.push('export progress still in the page bar');
    await page.evaluate(() => { window.confirm = () => true; }); await page.click('#bExport'); await sleep(1500);   // past the next poll: an answer that lands after Stop must not bring the progress back
    if (await page.evaluate(() => document.querySelector('#bExport').textContent.trim()) !== 'Export blockout') bad.push('export stop');
    // the File menu next to Undo / Redo is the project JSON, not a second export: a file icon, its name says so
    const file = await page.evaluate(() => { const d = document.querySelector('#ddFile'); return { label: d.getAttribute('aria-label'), title: d.title, icon: !!d.querySelector('svg[data-file]') }; });
    if (file.label !== 'File' || !/project/i.test(file.title) || !file.icon) bad.push('File menu ' + JSON.stringify(file));
    // B3: the page bar: Scene, then CAMERA AIDS and VIEW, labelled; area 1 and the view items left the tool row
    const grp = await page.evaluate(() => [...document.querySelectorAll('#shPages .tg')].map((g) => ({ key: g.dataset.g, label: g.getAttribute('aria-label'), head: (g.querySelector('.pb-lbl') || {}).textContent, caps: g.querySelector('.pb-lbl') && getComputedStyle(g.querySelector('.pb-lbl')).textTransform })));
    // round 9 (D67): Fit 30 s and the length sit after VIEW as unlabelled information (group "take")
    if (JSON.stringify(grp.map((g) => [g.key, g.label, g.head, g.caps])) !== JSON.stringify([['aids', 'Camera aids', 'Camera aids', 'uppercase'], ['view', 'View', 'View', 'uppercase'], ['take', null, null, null]])) bad.push('page bar groups ' + JSON.stringify(grp));
    const order = await page.evaluate(() => { const b = document.querySelector('#shPages'), a = b.querySelector('.tg-aids').getBoundingClientRect(), v = b.querySelector('.tg-view').getBoundingClientRect(), k = b.querySelector('.tg-take').getBoundingClientRect(); return a.right <= v.left && v.right <= k.left; });
    if (!order) bad.push('page bar order: Camera aids | View | take');
    for (const [w, h] of [[1712, 1000], [1280, 800], [1024, 768]]) {
      if (w !== 1712) { await page.setViewport({ width: w, height: h }); await sleep(600); }
      const where = await page.evaluate((a, v, k) => ({ aids: a.map((x) => [x, window.__where(x)]), view: v.map((x) => [x, window.__where(x)]), keep: k.map((x) => [x, window.__where(x)]),
        spill: ['#toolStrip', '#pbTools'].map((s) => { const e = document.querySelector(s); return e ? e.scrollWidth - e.clientWidth : 'missing'; }), more: [...document.querySelectorAll('.pb-more .pop > *')].map((e) => e.id || e.className),
        ends: (() => { const r = (s) => document.querySelector(s) && document.querySelector(s).getBoundingClientRect(), t = r('#pbTools'), v = r('#shVer'), c = r('#shCredit'); return { ver: !v || !v.width || v.right <= t.left + 0.5, credit: !c || c.left >= t.right - 0.5 }; })() }), AIDS, VIEW, KEEP);
      for (const [x, wh] of [...where.aids, ...where.view]) if (wh !== 'bar' && wh !== 'barMore') bad.push(`${w}: ${x} is ${wh}`);
      for (const [x, wh] of where.keep) if (wh !== 'tools') bad.push(`${w}: ${x} (never folds) is ${wh}`);
      if (where.spill.some((s) => s !== 0 && !(s < 0))) bad.push(`${w}: spills ${where.spill}`); if (!where.ends.ver || !where.ends.credit) bad.push(`${w}: an end overlaps the groups ${JSON.stringify(where.ends)}`);
      if (w === 1712) { const inMore = [...where.aids, ...where.view].filter(([, x]) => x === 'barMore').map(([id]) => id); if (inMore.some((x) => ['bSplit', 'bTrack', 'iLook', 'bFrame'].includes(x))) bad.push('1712: Split, Track, Look through or Frame folded: ' + inMore); }
      console.log(`# ${w}: page bar More holds ${JSON.stringify(where.more)}`);
    }
    // round 9 (D69): the page bar has no More any more; at 1024 every item is in the bar and works from there
    await page.setViewport({ width: 1024, height: 768 }); await sleep(500);
    if (await page.evaluate(() => !!document.querySelector('#pbMore, #shPages .pb-more'))) bad.push('the page bar still has a More');
    const sp0 = await page.evaluate(() => document.querySelector('#bSpace').textContent); await page.click('#bSpace'); await sleep(200);
    if (await page.evaluate(() => document.querySelector('#bSpace').textContent) === sp0 && !(await page.evaluate(() => window.ED.S.mode === 'rotate'))) bad.push('Local axes did not switch in the bar');
    // tooltips name the full action and its key; at 1712 the page bar shows an icon and a short word
    await page.setViewport({ width: 1712, height: 1000 }); await sleep(600);
    const tips = await page.evaluate((ids) => ids.map((id) => { const b = document.getElementById(id); return [id, b.title, (b.querySelector('.pb-w') || {}).textContent || '', !!b.querySelector('svg'), window.__shown(b.querySelector('.pb-w'))]; }), AIDS.concat(['bSpace', 'bSimple']));
    for (const [id, title, word, icon] of tips) { if (!icon) bad.push(id + ' without an icon'); if (!word) bad.push(id + ' without a short word'); if (!title || title.length <= word.length) bad.push(`${id}: tooltip "${title}" is not the full name`); }
    for (const s of SHORTCUTS) for (const id of s.ids || []) { const tip = await page.evaluate((x) => (document.getElementById(x) || {}).title || '', id); if (!tip.includes(s.keys[0])) bad.push(id + ' tooltip lost its key: ' + tip); }
    const words = tips.filter(([id, , , , shown]) => ['bSplit', 'bTrack', 'iLook', 'bFrame'].includes(id) && !shown).map(([id]) => id); if (words.length) bad.push('1712: no word beside ' + words);
    // the camera's own tools: one tinted group with a camera head, Move and Rotate say they move the camera
    const cam = await page.evaluate(() => { const g = document.querySelector('#toolStrip .tg-tf'); return { label: g.getAttribute('aria-label'), head: !!g.querySelector('.tg-hd svg'), ids: [...g.querySelectorAll('button')].map((b) => b.id), move: document.querySelector('#bMove').title, rot: document.querySelector('#bRot').title }; });
    if (cam.label !== 'Camera' || !cam.head || cam.ids.join() !== 'bMove,bRot') bad.push('camera group ' + JSON.stringify(cam));
    if (cam.move !== 'Move the camera along the axes (W)' || cam.rot !== 'Rotate the camera (E)') bad.push('camera tooltips ' + JSON.stringify(cam));
    // right-click on the bar still switches to icons only (names stay in the tooltips) and back
    await page.evaluate(() => document.querySelector('#shPages').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 990 }))); await sleep(400);
    if (await page.evaluate(() => [...document.querySelectorAll('#shPages .pb-w, #shPages [data-page] span')].some((e) => window.__shown(e)))) bad.push('icons only still shows words');
    await page.evaluate(() => document.querySelector('#shPages').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 600, clientY: 990 }))); await sleep(400);
    bad.push(...errs);
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- A1, A2, B4 to B7 (D53, D54, D58 to D61, AK73 to AK78): looks, measured in five themes
// in the page: the fix box shown as while Claude works (only the box: nothing is sent, the editor's own code stays idle)
const FIXBOX = `(async () => { await window.uiSkin(); const b = document.getElementById('fixbar'); b.className = ''; b.style.display = 'flex'; b.querySelector('.t').textContent = 'Working out the fix · 3 notes';
  b.querySelector('.pg i').style.width = '46%'; b.querySelector('.cx').style.display = ''; const t = document.querySelector('#toolStrip').getBoundingClientRect(), q = document.querySelector('#tl').getBoundingClientRect();
  b.style.top = (t.top - b.offsetHeight - 10) + 'px'; b.style.left = (q.left + q.width / 2) + 'px'; await new Promise((ok) => setTimeout(ok, 250)); })()`;
test('looks in five themes (A1, A2, B4 to B7, AK73 to AK78): view buttons in their colours, transport orange with a round Play, the time readout as information, the camera group, Export outlined, the fix box and its Cancel pill, the graph eye, the dot grid in Nebula', { timeout: 420000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { theme: id }); const bad = [], n = {};
      const low = (k, v) => { n[k] = Math.min(n[k] ?? 99, +v.toFixed(2)); return v; };
      // B7: the active view filled in its colour (its words 4.5:1 on the fill), the others their icon in it (3:1 on the header), neutral words
      for (const [btn, v] of [['bL3d', '3d'], ['bLplan', 'plan'], ['bLcam', 'cam']]) {
        await page.click('#' + btn);   // wait out the colour transition (under full load 250 ms was not enough: alpha .98)
        await page.waitForFunction((id, v) => window.__rgb(getComputedStyle(document.getElementById(id)).backgroundColor).join() === window.__tok('--v-' + v).join(), { timeout: 4000 }, btn, v).catch(() => {});
        await sleep(300);   // the inactive buttons fade out with the same transition
        const s = await page.evaluate((btn, v) => { const tok = (k) => window.__tok(k), a = document.getElementById(btn), cs = getComputedStyle(a), fill = window.__rgb(cs.backgroundColor), head = window.__bg(document.querySelector('#tb'));
          const others = [...document.querySelectorAll('.tb-views button:not(.on)')].map((b) => ({ icon: window.__ratio(window.__rgb(getComputedStyle(b.querySelector('.ico')).color), window.__bg(b)), text: window.__ratio(window.__rgb(getComputedStyle(b).color), window.__bg(b)), same: getComputedStyle(b.querySelector('.ico')).color === getComputedStyle(b).color }));
          const tag = getComputedStyle(document.querySelector({ '3d': '#vDir', plan: '#vTop', cam: '#vCam' }[v] + ' .tag')).backgroundColor;
          return { on: a.classList.contains('on'), fill: fill.join(), want: tok('--v-' + v).join(), tag: window.__rgb(tag).join(), ink: window.__ratio(window.__rgb(cs.color), fill), others, head: head.join() }; }, btn, v);
        if (!s.on || s.fill !== s.want) bad.push(`${btn}: not filled in its colour (${s.fill} / ${s.want})`); if (s.tag !== s.want) bad.push(`${btn}: its badge has another colour (${s.tag})`);
        if (low('viewInk', s.ink) < 4.5) bad.push(`${btn}: words ${s.ink.toFixed(2)} on the fill`);
        for (const o of s.others) { if (low('viewIcon', o.icon) < 3) bad.push(`inactive view icon ${o.icon.toFixed(2)}`); if (low('viewText', o.text) < 4.5) bad.push(`inactive view words ${o.text.toFixed(2)}`); if (o.same) bad.push('an inactive view icon is not in its colour'); }
      }
      const lbl = await page.evaluate(() => { const l = document.querySelector('#tb .tb-lbl'); return { text: l.textContent, caps: getComputedStyle(l).textTransform, r: window.__ratio(window.__rgb(getComputedStyle(l).color), window.__bg(l)), before: l.nextElementSibling.classList.contains('tb-lay') }; });
      if (lbl.text !== 'Layout' || lbl.caps !== 'uppercase' || !lbl.before) bad.push('LAYOUT label ' + JSON.stringify(lbl)); if (low('layoutLabel', lbl.r) < 4.5) bad.push('LAYOUT label ' + lbl.r.toFixed(2));
      // B2: Export outlined (edge 3:1, words 4.5:1 on the header), not orange; Generate keeps its look
      const ex = await page.evaluate(() => { const b = document.querySelector('#bExport'), cs = getComputedStyle(b), g = window.__bg(b); return { edge: window.__ratio(window.__rgb(cs.borderTopColor), g), text: window.__ratio(window.__rgb(cs.color), g), orange: cs.color === getComputedStyle(document.querySelector('#bDraftTop')).color }; });
      if (low('exportEdge', ex.edge) < 3) bad.push('Export edge ' + ex.edge.toFixed(2)); if (low('exportText', ex.text) < 4.5) bad.push('Export words ' + ex.text.toFixed(2)); if (ex.orange) bad.push('Export in Generate\'s colour');
      // B4: transport icons orange 3:1; Play round, filled, the largest control in the row, its icon 4.5:1 on the fill
      const tp = await page.evaluate(() => { const p = document.querySelector('#bPlay'), cs = getComputedStyle(p), fill = window.__rgb(cs.backgroundColor), ground = window.__bg(p.parentElement), o = window.__tok('--fw-x').join();
        const icons = ['bStart', 'bB1', 'bF1'].map((x) => { const e = document.getElementById(x), c = getComputedStyle(e.querySelector('svg') || e).color; return { id: x, r: window.__ratio(window.__rgb(c), window.__bg(e)), orange: window.__rgb(c).join() === o }; });
        const others = [...document.querySelectorAll('#toolStrip button')].filter((b) => b !== p && b.getClientRects().length).map((b) => b.getBoundingClientRect().height);
        return { fill: fill.join(), o, edge: window.__ratio(fill, ground), icon: window.__ratio(window.__rgb(getComputedStyle(p.querySelector('svg')).color), fill), round: cs.borderTopLeftRadius === '50%' || parseFloat(cs.borderTopLeftRadius) >= p.offsetHeight / 2 - 1, h: p.offsetHeight, w: p.offsetWidth, tallest: Math.max(...others), icons, name: p.textContent.trim(), title: p.title }; });
      if (tp.fill !== tp.o) bad.push('Play not filled orange'); if (low('playEdge', tp.edge) < 3) bad.push('Play against its ground ' + tp.edge.toFixed(2)); if (low('playIcon', tp.icon) < 4.5) bad.push('Play icon ' + tp.icon.toFixed(2));
      if (!tp.round || tp.h <= tp.tallest || Math.abs(tp.w - tp.h) > 1) bad.push('Play not round and largest ' + JSON.stringify(tp)); if (!/Space/.test(tp.title) || !/^(Play|Pause)$/.test(tp.name)) bad.push('Play name or key ' + tp.name + ' / ' + tp.title);
      for (const i of tp.icons) { if (!i.orange) bad.push(i.id + ' not orange'); if (low('transportIcon', i.r) < 3) bad.push(i.id + ' ' + i.r.toFixed(2)); }
      // B5: the time readout reads as information
      const tm = await page.evaluate(() => { const e = document.querySelector('#tm'), cs = getComputedStyle(e); return { color: window.__rgb(cs.color).join(), label: window.__tok('--label').join(), r: window.__ratio(window.__rgb(cs.color), window.__bg(e)), bg: window.__rgb(cs.backgroundColor)[3], group: window.__rgb(getComputedStyle(e.parentElement).backgroundColor)[3], border: parseFloat(cs.borderTopWidth) || 0, cursor: cs.cursor, num: cs.fontVariantNumeric, text: e.textContent }; });
      if (tm.color !== tm.label) bad.push('time readout not in the label colour'); if (low('timeText', tm.r) < 4.5) bad.push('time readout ' + tm.r.toFixed(2));
      if (tm.bg || tm.group || tm.border || tm.cursor === 'pointer' || !/tabular-nums/.test(tm.num)) bad.push('time readout looks like a control ' + JSON.stringify(tm)); if (!/frame/.test(tm.text)) bad.push('time readout text ' + tm.text);
      // B6: the camera group tinted in the camera colour, a camera head, icons 3:1 and badges 4.5:1 on it
      const cg = await page.evaluate(() => { const g = document.querySelector('#toolStrip .tg-tf'), bg = window.__bg(g), row = window.__bg(document.querySelector('#toolStrip')), cam = window.__tok('--v-cam');
        const parts = [...g.querySelectorAll('svg, kbd')].filter((e) => e.getClientRects().length).map((e) => { const b = e.closest('button'), base = b ? window.__bg(b) : bg; return [e.tagName, window.__ratio(window.__rgb(getComputedStyle(e).color), base)]; });
        const hue = (c) => { const [r, gg, b] = c.map((x) => x / 255), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx === mn) return -1; const d = mx - mn; return (mx === r ? ((gg - b) / d + 6) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4) * 60; };
        return { surface: window.__ratio(bg, row), hue: hue(bg), camHue: hue(cam), parts, head: !!g.querySelector('.tg-hd svg') }; });
      if (!cg.head) bad.push('camera group without its head'); if (Math.abs(cg.hue - cg.camHue) > 12) bad.push(`camera group not in the camera hue (${cg.hue.toFixed(0)} vs ${cg.camHue.toFixed(0)})`);
      if (low('cameraSurface', cg.surface) < 1.15) bad.push('camera group not set apart ' + cg.surface.toFixed(2));
      for (const [tag, r] of cg.parts) if (low(tag === 'KBD' ? 'cameraBadge' : 'cameraIcon', r) < (tag === 'KBD' ? 4.5 : 3)) bad.push(`camera group ${tag} ${r.toFixed(2)}`);
      // B3: the page bar's group labels and words 4.5:1; B1: the Speed graph eye 3:1 on its lane head, off and on
      const pb = await page.evaluate(() => [...document.querySelectorAll('#shPages .pb-lbl, #shPages .pb-w')].filter(window.__shown).map((e) => window.__ratio(window.__rgb(getComputedStyle(e).color), window.__bg(e))));
      for (const r of pb) if (low('barText', r) < 4.5) bad.push('page bar text ' + r.toFixed(2));
      for (const on of [false, true]) {
        await page.evaluate((on) => { if (!!window.ED.S.graph !== on) document.querySelector('.eye[data-eye="graph"]').click(); }, on); await sleep(800);   // past the buttons' colour transition, also under load
        const ey = await page.evaluate(() => { const e = document.querySelector('.eye[data-eye="graph"]'), cs = getComputedStyle(e), head = window.__bg(e.parentElement), fill = window.__rgb(cs.backgroundColor);
          return { ring: window.__ratio(window.__rgb(cs.color), fill[3] > 0.5 ? fill : head), edge: window.__ratio(fill[3] > 0.5 ? fill : window.__rgb(cs.color), head) }; });
        if (low('graphEye', Math.min(ey.ring, ey.edge)) < 3) bad.push(`graph eye (${on ? 'on' : 'off'}) ${JSON.stringify(ey)}`);
      }
      // A2: the fix box wears the window look; Cancel an orange pill with an X, 3:1 against the box, words 4.5:1
      await page.evaluate(FIXBOX);
      const fx = await page.evaluate(() => { const b = document.querySelector('#fixbar'), cs = getComputedStyle(b), cx = b.querySelector('.cx'), cc = getComputedStyle(cx), x = getComputedStyle(cx, '::before'), pill = window.__rgb(cc.backgroundColor);
        const stops = ['--w-body-a', '--w-body-b'].map(window.__tok);
        return { img: cs.backgroundImage.includes('linear-gradient'), edge: window.__rgb(cs.borderTopColor).join(), wedge: window.__tok('--w-edge').join(), radius: parseFloat(cs.borderTopLeftRadius), shadow: cs.boxShadow !== 'none',
          pill: Math.min(...stops.map((s) => window.__ratio(pill, s))), text: window.__ratio(window.__rgb(cc.color), pill), round: parseFloat(cc.borderTopLeftRadius) >= cx.offsetHeight / 2 - 1, orange: pill.join() === window.__tok('--fw-x').join(), xIcon: x.content !== 'none' && x.maskImage !== 'none' && parseFloat(x.width) >= 8, word: cx.textContent.trim() }; });
      if (!fx.img || fx.edge !== fx.wedge || fx.radius < 8 || fx.radius > 12 || !fx.shadow) bad.push('fix box not in the window look ' + JSON.stringify(fx));
      if (!fx.orange || !fx.round || !fx.xIcon || fx.word !== 'Cancel') bad.push('Cancel not an orange pill with an X ' + JSON.stringify(fx));
      if (low('cancelPill', fx.pill) < 3) bad.push('Cancel against the box ' + fx.pill.toFixed(2)); if (low('cancelText', fx.text) < 4.5) bad.push('Cancel words ' + fx.text.toFixed(2));
      // A1: the dot grid on the work surfaces in Nebula only, .18, never on the views
      const dots = await page.evaluate(() => { const has = (s) => { const e = document.querySelector(s); return !!e && /rgba\(170, 190, 255, 0\.18\)/.test(getComputedStyle(e).backgroundImage); };
        return { work: ['#insp', '#shLib', '#tl', '#ktrk', '#tracks .lab:not(.g)'].map((s) => [s, has(s)]), views: ['#views', '#vDir', '#vTop', '#vCam', '#main', '#gtrk'].filter(has) }; });
      for (const [s, on] of dots.work) if (on !== (id === 'nebula')) bad.push(`dot grid on ${s}: ${on}`); if (dots.views.length) bad.push('dot grid on a view: ' + dots.views);
      if (errs.length) bad.push(...errs); nums[id] = n; if (bad.length) fails[id] = bad; await page.close();
    }
    console.log('# lowest contrast per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- budgets and marks (D64, AK79, AK80)
test('budgets and marks (AK79, AK80): the start layer within 150 KiB, ui-skin.css within 12 KiB, the cache keys bumped, version 0.1.5-fork.6, every changed spot in Sirio\'s files marked, the render script untouched', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size, read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const files = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'], start = files.reduce((n, f) => n + size(f), 0) + size('brand/lucia-si_48.png');
  console.log(`# start layer with Lucia's avatar (2x): ${start} B of 153600 (${153600 - start} B free); ` + files.map((f) => f + ' ' + size(f)).join(', ') + `; ui-skin.css ${size('ui-skin.css')} B`);
  assert.ok(start <= 150 * 1024, 'start layer ' + start); assert.ok(size('ui-skin.css') <= 12 * 1024, 'ui-skin.css ' + size('ui-skin.css'));
  assert.match(read('theme-ui.js'), /CSS_V = '21'/); assert.match(read('theme-ui.js'), /SKIN_V = '3'/); assert.match(read('shell.js'), /CSS_V = '14'/);   // round 10
  for (const f of ['build.html', 'generations.html']) { assert.match(read(f), /theme\.css\?v=19/); assert.match(read(f), /theme-pages\.css\?v=19/); }
  assert.match(read('package.json'), /"version": "0\.18\.0"/); assert.match(read('tein-ui.js'), /0\.18\.0/);   // round 11 (was round 10) moved on assert.match(read('CHANGELOG.md'), /## 0\.1\.5-fork\.6 - 2026-11-21/);
  const ed = read('editor.js'); for (const k of ['fork (D54)', 'fork (D55)', 'fork (D62)']) assert.ok(ed.includes(k), 'editor.js marks ' + k);
  assert.match(read('draft.js'), /fork \(D62\)/);
  const th = read('theme.css'); for (const k of ['--v-3d', '--v-plan', '--v-cam', '--t-dots']) assert.ok(th.includes(k + ':'), 'theme.css token ' + k);
  assert.match(th, /rgba\(170, 190, 255, \.18\) 0 1\.1px/, 'the work surfaces\' dot grid (D53)');
  // the render page (index.html?render, render.mjs) never gets the shell: its pixel test is theme.test.mjs "render page" (ADR 0005, AK6)
  const render = read('render.mjs'); for (const f of ['shell', 'tools-ui', 'windows-ui', 'credit-ui', 'ui-skin', 'export-ui']) assert.doesNotMatch(render, new RegExp(f + '\\.(js|css)'), 'render.mjs loads no fork file: ' + f);
  // the page bar knows only Scene; the old ids of Camera / Look, Timing and Export are gone from the shell
  assert.doesNotMatch(read('shell.js'), /camlook|data-page="(timing|export)"|'Export Blockouts'/);
});
