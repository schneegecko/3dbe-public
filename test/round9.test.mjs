// UX round 9 (spec D65 to D73, AK81 to AK90): Christian's bottom bar and header. The page bar loses Scene and its More: CAMERA
// AIDS (tinted in the camera colour) and VIEW (blue-grey) as two blocks, Fit 30 s and the length as information, all inline
// from 1712 down to 1024 px; the two reset arrows get their own icons. The header gets a violet block Scenes | Generations |
// Inspector, the Settings gear is a cog with an orange dot only when no provider is connected, the right end reads
// Export blockout, Generate, Settings. Every page has the 3DBE logo as its favicon. Fork file. Needs Chrome or Edge
// (browser.mjs). The helper never runs: every helper call is answered in the page (never the real 5811/5812); nothing
// renders, nothing is sent, nothing costs money.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.md': 'text/plain; charset=utf-8' };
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
// in the page: colours, composite, WCAG contrast, the background up the tree, a token's colour, hue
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
  window.__hue = (c) => { const [r, gg, b] = c.map((x) => x / 255), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); if (mx - mn < 0.004) return -1; const d = mx - mn; return (mx === r ? ((gg - b) / d + 6) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4) * 60; };
  window.__sat = (c) => { const v = c.slice(0, 3).map((x) => x / 255); return Math.max(...v) - Math.min(...v); };
})()`;
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
// the helper in the page: the project list, Tein's key status and the providers' sign-in state (window.__prov: 'tein', 'higgs', 'none', 'down')
async function openEditor(browser, srv, { width = 1712, height = 1000, theme = 'nebula', prov = 'tein', url = '/index.html?editor=1&project=street-pov' } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((list, prov) => {
    window.__prov = prov;
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase(); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      if (window.__prov === 'down') return Promise.reject(new TypeError('Failed to fetch'));
      if (s.endsWith('/api/projects')) return j(list);
      if (s.endsWith('/key/status')) return j(window.__prov === 'tein' ? { set: true, last4: 'abcd', store: 'file' } : { set: false });
      if (s.endsWith('/api/providers')) return j({ default: 'tein', sending: false, locked: true, providers: [
        { id: 'other', auth: { set: window.__prov === 'higgs', kind: 'oauth' } }, { id: 'keyed', auth: { set: false, kind: 'key' } }, { id: 'tein', auth: { set: window.__prov === 'tein', kind: 'key' } }] });
      return /PUT|POST/.test(m) ? j({ ok: true }) : j({}, 404); }; }, LIST, prov);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); sessionStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + url, { waitUntil: 'domcontentloaded' });
  if (url.includes('editor=1')) await ready(page);
  return { page, errs };
}
const ready = async (page) => { await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && window.TEINUI && ['#bDraftTop', '#bExport', '#toolStrip', '#shPages', '#bSplit', '#iLook', '#ddView', '#bGens', '#bScenes', '#shCredit'].every((s) => document.querySelector(s)), { timeout: 40000 }); await sleep(700); await page.evaluate(TOOLS); };
const press = (page, o) => page.evaluate((x) => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...x })); }, o);
// a colour that may still be in a transition: wait until two reads 120 ms apart agree
const settle = (page, fn, ...args) => page.waitForFunction(async (src, a) => { const f = new Function('return ' + src)(); const x = JSON.stringify(f(...a)); await new Promise((ok) => setTimeout(ok, 120)); return x === JSON.stringify(f(...a)); }, { timeout: 4000, polling: 60 }, fn.toString(), args).catch(() => {});

const AIDS = ['bSplit', 'bZoom', 'bZoomReset', 'bMoves', 'bTrack', 'iLook', 'iLevel', 'iReset', 'bFrame'];
const VIEW = ['zgrp', 'bSpace', 'bSimple'];   // display only (D67)
const TAKE = ['cFit', 'len'];   // Fit 30 s and the length readout: information about the take, untinted
const WIDTHS = [[1712, 1000], [1440, 900], [1280, 800], [1024, 768]];

// ---------------------------------------------------------------- D65, D69 (AK81, AK85): no Scene, no More, everything inline at four widths
test('page bar (D65, D67, D69, AK81, AK83, AK85): no Scene and no More; CAMERA AIDS, VIEW, Fit 30 s and the length inline between version and credit at 1712, 1440, 1280 and 1024 px; words first, then a shorter readout; S, the edge tab and the header\'s Scenes still fold the scene panel', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const bad = [], steps = {};
    for (const [w, h] of WIDTHS) {
      if (w !== 1712) { await page.setViewport({ width: w, height: h }); await sleep(700); }
      const m = await page.evaluate((aids, view, take) => {
        const r = (e) => e.getBoundingClientRect(), bar = document.querySelector('#shPages'), B = r(bar), tools = document.querySelector('#pbTools'), T = r(tools);
        const node = (x) => { const e = x === 'zgrp' ? bar.querySelector('.zgrp') : document.getElementById(x); return !e ? null : e.tagName === 'INPUT' ? e.closest('label') || e : e; };
        const shownLen = window.__shown(document.querySelector('#len')) ? document.querySelector('#len') : document.querySelector('#pbLenS');
        const items = [...aids, ...view, ...take].map((x) => { const n = x === 'len' ? shownLen : node(x); return { x, n }; });
        const boxes = items.map(({ x, n }) => ({ x, ok: !!n && !!n.closest('#shPages') && window.__shown(n), r: n && r(n) }));
        const over = []; for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) { const a = boxes[i].r, b = boxes[k].r; if (a && b && a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top && b.bottom > a.top) over.push(boxes[i].x + '/' + boxes[k].x); }
        const v = r(document.querySelector('#shVer')), c = r(document.querySelector('#shCredit'));
        return { pages: bar.querySelectorAll('[data-page]').length, more: !!document.querySelector('#pbMore, #shPages .pb-more'), text: bar.innerText.replace(/\s+/g, ' '),
          missing: boxes.filter((b) => !b.ok).map((b) => b.x), over, spill: tools.scrollWidth - tools.clientWidth, barSpill: bar.scrollWidth - bar.clientWidth,
          outside: boxes.filter((b) => b.r && (b.r.left < T.left - 0.5 || b.r.right > T.right + 0.5 || b.r.top < B.top - 0.5 || b.r.bottom > B.bottom + 0.5)).map((b) => b.x),
          ends: { ver: !v.width || v.right <= T.left + 0.5, credit: c.width > 0 && c.left >= T.right - 0.5 && c.right <= B.right + 0.5, creditCut: (() => { const tx = document.querySelector('#shCredit .sh-tx'); return tx.scrollWidth > tx.clientWidth + 1; })() },
          words: aids.map((x) => window.__shown(document.getElementById(x).querySelector('.pb-w'))), cls: tools.className, len: shownLen.textContent, lenFull: shownLen.id === 'len',
          labels: [...bar.querySelectorAll('.pb-lbl')].filter(window.__shown).map((e) => e.textContent) }; }, AIDS, VIEW, TAKE);
      steps[w] = m.cls;
      if (m.pages) bad.push(`${w}: a page button is still in the bar`); if (m.more) bad.push(`${w}: the page bar has a More`); if (/\bScene\b/.test(m.text.replace(/Scenes/, ''))) bad.push(`${w}: "Scene" in the bar: ${m.text}`);
      if (m.missing.length) bad.push(`${w}: not shown in the bar: ${m.missing}`); if (m.over.length) bad.push(`${w}: overlap ${m.over}`); if (m.outside.length) bad.push(`${w}: outside the tools box ${m.outside}`);
      if (m.spill > 0 || m.barSpill > 0) bad.push(`${w}: spills ${m.spill} / ${m.barSpill}`); if (!m.ends.ver || !m.ends.credit || m.ends.creditCut) bad.push(`${w}: an end overlaps or is cut ${JSON.stringify(m.ends)}`);
      if (!/\d+\.\d\d s/.test(m.len)) bad.push(`${w}: readout ${m.len}`);
      if (w === 1712) { const need = ['bSplit', 'bTrack', 'iLook', 'bFrame'].filter((x) => !m.words[AIDS.indexOf(x)]); if (need.length) bad.push('1712: no word beside ' + need); if (!m.lenFull || !/^length .* base speed /.test(m.len)) bad.push('1712: readout shortened: ' + m.len); if (m.labels.join() !== 'Camera aids,View') bad.push('1712: labels ' + m.labels); }
    }
    console.log('# fit steps per width: ' + JSON.stringify(steps));
    // words fold before the readout shortens (D69)
    const order = (c) => { const n = (c.match(/pb-c(\d)/g) || []).map((x) => +x.slice(4)); return n.length ? Math.max(...n) : 0; };
    if (!(order(steps[1712]) <= order(steps[1440]) && order(steps[1440]) <= order(steps[1280]) && order(steps[1280]) <= order(steps[1024]))) bad.push('fit steps do not grow as the width shrinks ' + JSON.stringify(steps));
    // the scene panel: S, the edge tab and the header's Scenes; the header button says its state
    await page.setViewport({ width: 1712, height: 1000 }); await sleep(600);
    const lib = () => page.evaluate(() => ({ hidden: document.querySelector('#shLib').hidden, pressed: document.querySelector('#bScenes').getAttribute('aria-pressed'), fold: document.querySelector('#shFold').getAttribute('aria-expanded') }));
    const l0 = await lib(); if (l0.pressed !== String(!l0.hidden) || l0.fold !== String(!l0.hidden)) bad.push('scene panel state ' + JSON.stringify(l0));
    await press(page, { key: 's', code: 'KeyS' }); await sleep(250); let l1 = await lib(); if (l1.hidden === l0.hidden || l1.pressed !== String(!l1.hidden)) bad.push('key S ' + JSON.stringify([l0, l1]));
    await page.click('#bScenes'); await sleep(250); l1 = await lib(); if (l1.hidden !== l0.hidden || l1.pressed !== String(!l1.hidden)) bad.push('header Scenes ' + JSON.stringify([l0, l1]));
    await page.click('#shFold'); await sleep(250); l1 = await lib(); if (l1.hidden === l0.hidden || l1.pressed !== String(!l1.hidden)) bad.push('edge tab ' + JSON.stringify([l0, l1]));
    await page.click('#shFold'); await sleep(250);
    // the readout is information like the time readout: label colour, no fill, no pointer, the full line in its tooltip
    const rd = await page.evaluate(() => { const e = document.querySelector('#len'), cs = getComputedStyle(e); return { color: window.__rgb(cs.color).join(), label: window.__tok('--label').join(), cursor: cs.cursor, num: cs.fontVariantNumeric, fill: window.__rgb(cs.backgroundColor)[3], tint: window.__rgb(getComputedStyle(e.parentElement).backgroundColor)[3] }; });
    if (rd.color !== rd.label || rd.cursor === 'pointer' || !/tabular/.test(rd.num) || rd.fill || rd.tint) bad.push('readout is not plain information ' + JSON.stringify(rd));
    await page.setViewport({ width: 1024, height: 768 }); await sleep(700);
    const sh = await page.evaluate(() => { const s = document.querySelector('#pbLenS'), l = document.querySelector('#len'); return { short: window.__shown(s) ? s.textContent : null, title: s.title, full: l.textContent }; });
    if (sh.short && (!/^\d+\.\d\d s · \d+\.\d\dx$/.test(sh.short) || !sh.title.includes(sh.full.replace(/^length /, '').split(' · ')[0]))) bad.push('short readout ' + JSON.stringify(sh));
    // a click still works at 1024 (Local axes switches)
    const sp0 = await page.evaluate(() => document.querySelector('#bSpace').textContent); await page.click('#bSpace'); await sleep(250);
    if (await page.evaluate(() => document.querySelector('#bSpace').textContent) === sp0 && !(await page.evaluate(() => window.ED.S.mode === 'rotate'))) bad.push('Local axes did not switch at 1024');
    bad.push(...errs);
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- D68 (AK84): no icon twice, the resets told apart
test('camera aids and view icons (D68, AK84): every icon in the two blocks is different, Reset framing and Reset camera have their own icons, each tooltip names the item and its key', { timeout: 180000 }, async (t) => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const bad = [];
    const ic = await page.evaluate(() => [...document.querySelectorAll('#shPages .tg-aids button, #shPages .tg-view button')].filter((b) => b.querySelector('svg')).map((b) => ({ id: b.id, svg: b.querySelector('svg').innerHTML.replace(/\s+/g, ' ').trim(), tag: b.querySelector('svg').dataset.ico || '', title: b.title, word: (b.querySelector('.pb-w') || {}).textContent || '' })));
    const seen = {}; for (const i of ic) { if (seen[i.svg]) bad.push(`${i.id} has the same icon as ${seen[i.svg]}`); seen[i.svg] = i.id; }
    const zr = ic.find((i) => i.id === 'bZoomReset'), rc = ic.find((i) => i.id === 'iReset');
    if (!zr || zr.tag !== 'reset-framing') bad.push('Reset framing icon ' + JSON.stringify(zr)); if (!rc || rc.tag !== 'reset-camera') bad.push('Reset camera icon ' + JSON.stringify(rc));
    if (zr && zr.word !== 'Reset framing') bad.push('Reset framing word ' + zr.word); if (rc && rc.word !== 'Reset camera') bad.push('Reset camera word ' + rc.word);
    for (const i of ic.filter((x) => x.word)) if (!i.title.toLowerCase().includes(i.word.toLowerCase())) bad.push(`${i.id}: tooltip "${i.title}" does not name "${i.word}"`);
    for (const s of SHORTCUTS) for (const id of s.ids || []) { const i = ic.find((x) => x.id === id); if (i && !i.title.includes('(' + s.keys[0] + ')')) bad.push(`${id}: tooltip "${i.title}" lacks its key ${s.keys[0]}`); }
    if (rc && !/\(0\)/.test(rc.title)) bad.push('Reset camera tooltip without its key 0');
    // the reset buttons still do their jobs: Reset camera is upstream's handler (key 0 too)
    const k0 = await page.evaluate(() => typeof document.querySelector('#iReset').onclick === 'function' || !!document.querySelector('#iReset').getAttribute('onclick'));
    if (!k0) bad.push('Reset camera lost its handler');
    // the header's block has no icon twice either, and none of the two blocks below
    const hd = await page.evaluate(() => [...document.querySelectorAll('#tb .tb-scn button')].map((b) => b.querySelector('svg') && b.querySelector('svg').innerHTML.replace(/\s+/g, ' ').trim()));
    for (const s of hd) if (!s || seen[s]) bad.push('a header block icon repeats a bar icon or is missing');
    if (new Set(hd).size !== hd.length) bad.push('header block icons repeat');
    bad.push(...errs);
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- D66, D67, D70, D71 (AK82, AK83, AK86, AK87): tints and the gear dot in five themes
test('looks in five themes (D66, D67, D70, D71, AK82, AK83, AK86, AK87): CAMERA AIDS weakly camera-tinted, VIEW blue-grey, both weaker than the tool row\'s groups; the header block violet; words 4.5:1 and icons 3:1 on them; the orange gear dot 3:1', { timeout: 420000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { theme: id, prov: 'none' }); const bad = [], n = {};
      const low = (k, v) => { n[k] = Math.min(n[k] ?? 99, +v.toFixed(2)); return v; };
      await settle(page, () => getComputedStyle(document.querySelector('#shPages .tg-aids')).backgroundColor + getComputedStyle(document.querySelector('#tb .tb-scn')).backgroundColor);
      const m = await page.evaluate(() => {
        const bar = window.__bg(document.querySelector('#shPages')), head = window.__bg(document.querySelector('#tb'));
        const blk = (sel, ground) => { const g = document.querySelector(sel), bg = window.__bg(g);
          const parts = [...g.querySelectorAll('.pb-lbl, .pb-w, .lb, button, label, .zgrp > .muted, svg')].filter(window.__shown).map((e) => { const svg = e.tagName.toLowerCase() === 'svg', c = window.__rgb(getComputedStyle(e).color), b = window.__bg(e.closest('button, label') || e);
            return [svg ? 'icon' : 'text', window.__ratio(c, b), e.id || e.className.baseVal || e.className || e.tagName]; });
          return { bg, hue: window.__hue(bg), sat: window.__sat(bg), surface: window.__ratio(bg, ground), parts, radius: parseFloat(getComputedStyle(g).borderTopLeftRadius) }; };
        const row = window.__bg(document.querySelector('#toolStrip')), tf = window.__bg(document.querySelector('#toolStrip .tg-tf'));
        return { aids: blk('#shPages .tg-aids', bar), view: blk('#shPages .tg-view', bar), scn: blk('#tb .tb-scn', head), camHue: window.__hue(window.__tok('--v-cam')), rowSurface: window.__ratio(tf, row), rowSat: Math.abs(window.__sat(tf) - window.__sat(row)), barSat: window.__sat(bar) }; });
      // CAMERA AIDS: the camera hue, set apart from the bar but weaker than the tool row's camera group
      if (Math.abs(m.aids.hue - m.camHue) > 18) bad.push(`aids hue ${m.aids.hue.toFixed(0)} vs camera ${m.camHue.toFixed(0)}`);
      if (low('aidsSurface', m.aids.surface) < 1.05 && m.aids.sat < 0.04) bad.push('aids not set apart ' + m.aids.surface.toFixed(2));
      if (!(m.aids.surface < m.rowSurface || Math.abs(m.aids.sat - m.barSat) < m.rowSat)) bad.push(`aids tint not weaker than the tool row (${m.aids.surface.toFixed(2)} / ${m.rowSurface.toFixed(2)})`);
      // VIEW: blue-grey (hue 195 to 235, low saturation), another colour than CAMERA AIDS
      if (!(m.view.hue >= 195 && m.view.hue <= 235)) bad.push('view hue ' + m.view.hue.toFixed(0)); if (m.view.bg.join() === m.aids.bg.join()) bad.push('the two blocks share a colour');
      if (Math.abs(m.view.hue - m.aids.hue) < 60) bad.push('view and aids hues too close');
      // the header block: violet (hue 245 to 320: on Sepia's warm ground a plum), its own colour
      if (!(m.scn.hue >= 245 && m.scn.hue <= 320)) bad.push('header block hue ' + m.scn.hue.toFixed(0));
      for (const [k, b] of [['aids', m.aids], ['view', m.view], ['scn', m.scn]]) {
        if (b.radius > 3.5) bad.push(`${k}: corners ${b.radius} px (flat look, 3 px)`);
        for (const [kind, r, what] of b.parts) if (low(k + (kind === 'icon' ? 'Icon' : 'Text'), r) < (kind === 'icon' ? 3 : 4.5)) bad.push(`${k} ${kind} ${what} ${r.toFixed(2)}`);
      }
      n.hues = [m.aids.hue, m.view.hue, m.scn.hue].map((x) => Math.round(x));
      // the gear dot: orange, only when no provider is connected, 3:1 against the header
      const dot = await page.evaluate(() => { const d = document.querySelector('#tnGear .tn-dot'), g = document.querySelector('#tnGear'); return { shown: window.__shown(d), color: d && window.__rgb(getComputedStyle(d).backgroundColor).join(), want: window.__tok('--fw-x').join(), r: d ? window.__ratio(window.__rgb(getComputedStyle(d).backgroundColor), window.__bg(g)) : 0, title: g.title }; });
      if (!dot.shown || dot.color !== dot.want) bad.push('no orange dot without a provider ' + JSON.stringify(dot)); if (low('dot', dot.r) < 3) bad.push('dot ' + dot.r.toFixed(2));
      if (!/no provider is connected/i.test(dot.title)) bad.push('gear tooltip ' + dot.title);
      if (errs.length) bad.push(...errs); nums[id] = n; if (bad.length) fails[id] = bad; await page.close();
    }
    console.log('# lowest contrast per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- D70 to D72 (AK86 to AK88): the header
test('header (D70 to D72, AK86 to AK88): Scenes | Generations | Inspector with icon and word; gear cog, no green dot, orange dot only without a provider; right to left Settings, Generate, Export blockout, then fps, theme, help, the block; the centre stays between; 40 px, no spill at four widths', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv, { prov: 'tein' }); const bad = [];
    // the block: three buttons, each icon + word; the real jobs in the tooltips
    const blk = await page.evaluate(() => { const g = document.querySelector('#tb .tb-scn'); return { role: g.getAttribute('role'), label: g.getAttribute('aria-label'), btns: [...g.querySelectorAll('button')].map((b) => ({ id: b.id, word: (b.querySelector('.lb') || {}).textContent, shown: window.__shown(b.querySelector('.lb')), icon: !!b.querySelector('svg'), title: b.title, label: b.getAttribute('aria-label') })) }; });
    if (blk.role !== 'group' || !blk.label) bad.push('block role ' + JSON.stringify(blk));
    if (JSON.stringify(blk.btns.map((b) => [b.id, b.word])) !== JSON.stringify([['bScenes', 'Scenes'], ['bCast', 'Cast'] /* D119 */, ['bGens', 'Generations'], ['bInsp', 'Inspector']])) bad.push('block buttons ' + JSON.stringify(blk.btns));
    for (const b of blk.btns) { if (!b.shown || !b.icon) bad.push(b.id + ' without icon and word at 1712'); if (!b.title.startsWith(b.word)) bad.push(b.id + ' tooltip ' + b.title); }
    const tip = Object.fromEntries(blk.btns.map((b) => [b.id, b.title])); if (!/\(S\)/.test(tip.bScenes || '')) bad.push('Scenes tooltip without S'); if (!/\(I\)/.test(tip.bInsp || '')) bad.push('Inspector tooltip without I'); if (!/generat/i.test(tip.bGens || '') || !/gallery|page/i.test(tip.bGens || '')) bad.push('Generations tooltip ' + tip.bGens);
    // Inspector shows and hides the right-hand panel and says so
    const ins = () => page.evaluate(() => ({ on: getComputedStyle(document.querySelector('#insp')).display !== 'none', pressed: document.querySelector('#bInsp').getAttribute('aria-pressed') }));
    const i0 = await ins(); await page.click('#bInsp'); await sleep(400); const i1 = await ins(); if (i1.on === i0.on || i1.pressed !== String(i1.on)) bad.push('Inspector ' + JSON.stringify([i0, i1])); await page.click('#bInsp'); await sleep(300);
    // Generations opens the gallery page (not clicked here: it leaves the editor)
    if (!(await page.evaluate(() => String(document.querySelector('#bGens').onclick).includes('generations.html')))) bad.push('Generations does not open the gallery');
    // the gear: a cog, no sun; connected: no dot at all (the green one is gone)
    const gear = await page.evaluate(() => { const g = document.querySelector('#tnGear'), s = g.querySelector('svg'); return { cog: s && s.dataset.ico, dots: [...g.querySelectorAll('u, .tn-dot')].filter(window.__shown).length, label: (g.querySelector('.lb') || {}).textContent, title: g.title }; });
    if (gear.cog !== 'cog') bad.push('gear icon ' + gear.cog); if (gear.dots) bad.push('a dot while connected'); if (gear.label !== 'Settings') bad.push('label while connected ' + gear.label);
    for (const [prov, dot, label] of [['higgs', false, 'Settings'], ['none', true, 'Settings'], ['down', true, 'Settings'], ['tein', false, 'Settings']]) {   // D139: always "Settings", the dot says what is missing
      await page.evaluate((p) => { window.__prov = p; return window.TEINUI.read(true); }, prov); await sleep(250);
      const g = await page.evaluate(() => { const g = document.querySelector('#tnGear'); return { dot: window.__shown(g.querySelector('.tn-dot')), green: [...g.querySelectorAll('u')].filter(window.__shown).length, label: (g.querySelector('.lb') || {}).textContent, title: g.title }; });
      if (g.dot !== dot || g.green) bad.push(`${prov}: dot ${g.dot} (want ${dot}) ${JSON.stringify(g)}`); if (g.label !== label) bad.push(`${prov}: label ${g.label}`);
      if (dot && !/no provider is connected|not running/i.test(g.title)) bad.push(`${prov}: tooltip ${g.title}`);
    }
    // order, right to left, and the centre in between, at four widths
    for (const [w, h] of WIDTHS) {
      if (w !== 1712) { await page.setViewport({ width: w, height: h }); await sleep(600); }
      const o = await page.evaluate(() => { const r = (s) => { const e = typeof s === 'string' ? document.querySelector(s) : s; return e && window.__shown(e) ? e.getBoundingClientRect() : null; }, tb = document.querySelector('#tb');
        const seq = ['#tnGear', '#bDraftTop', '#bExport', '#fps', '#tb .th-sw', '#bHelp', '#tb .tb-scn'].map((s) => [s, r(s)]);
        const centre = ['#tb .tb-views', '#tb .tb-lay', '#ddView'].map(r), left = r('#ddFile') || r('#bRedo');
        return { seq: seq.map(([s, x]) => [s, x && Math.round(x.left), x && Math.round(x.right)]), h: tb.getBoundingClientRect().height, spill: tb.scrollWidth - tb.clientWidth, last: [...tb.children].filter(window.__shown).pop().id,
          centre: centre.every(Boolean) && centre[0].left >= left.right && centre[2].right <= seq[6][1].left, right: Math.round(innerWidth - seq[0][1].right) }; });
      // upstream hides fps below 1600 px (editor.js); the others keep their order
      const seq = o.seq.filter(([s, l]) => !(s === '#fps' && l == null && w < 1600));
      for (let i = 1; i < seq.length; i++) { const [s, l, rr] = seq[i], [s0, l0] = seq[i - 1]; if (l == null || l0 == null) bad.push(`${w}: ${l == null ? s : s0} not shown`); else if (rr > l0 + 0.5) bad.push(`${w}: ${s} is not left of ${s0}`); }
      if (o.h !== 40) bad.push(`${w}: header ${o.h} px`); if (o.spill > 0) bad.push(`${w}: header spills ${o.spill}`); if (o.last !== 'tnHost') bad.push(`${w}: last item ${o.last}`);
      if (!o.centre) bad.push(`${w}: the centre group is not between left and right`); if (o.right > 12) bad.push(`${w}: Settings ${o.right} px from the right edge`);
    }
    bad.push(...errs);
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- D73 (AK89): the favicon on every page
test('favicon (D73, AK89): the 3DBE logo on the start screen, the editor, the build view and the gallery; the render page untouched', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const bad = [];
    for (const [name, url] of [['start', '/index.html'], ['editor', '/index.html?editor=1&project=street-pov'], ['build', '/build.html?project=street-pov'], ['generations', '/generations.html']]) {
      const { page } = await openEditor(browser, srv, { url });
      await page.waitForFunction(() => document.querySelector('link[rel~="icon"]'), { timeout: 20000 }).catch(() => {});
      const ic = await page.evaluate(async () => Promise.all([...document.querySelectorAll('link[rel~="icon"]')].map(async (l) => { const r = await fetch(l.href); const b = await r.blob(); const img = new Image(); img.src = URL.createObjectURL(b); await img.decode().catch(() => {}); return { href: l.getAttribute('href'), ok: r.ok, type: b.type, w: img.naturalWidth, sizes: l.getAttribute('sizes') }; })));
      if (!ic.length) bad.push(name + ': no favicon link');
      for (const i of ic) if (!i.ok || !/image/.test(i.type) || !i.w || !/favicon/.test(i.href)) bad.push(name + ': favicon ' + JSON.stringify(i));
      if (!ic.some((i) => i.sizes === '32x32') || !ic.some((i) => i.sizes === '16x16')) bad.push(name + ': 32 and 16 px ' + JSON.stringify(ic));
      await page.close();
    }
    // the files: 32 and 16 px PNGs from the header logo, an .ico fallback at the root; index.html (also the render page) carries no static link
    const png = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
    assert.deepEqual(png('brand/favicon-32.png'), [32, 32]); assert.deepEqual(png('brand/favicon-16.png'), [16, 16]);
    const ico = fs.readFileSync(path.join(ROOT, 'favicon.ico')); assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], 'favicon.ico is an icon file'); assert.ok(ico.readUInt16LE(4) >= 2, 'two sizes in favicon.ico');
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /rel="icon"/, 'index.html (the render page too) stays without a static link');
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'render.mjs'), 'utf8'), /favicon-/, 'render.mjs untouched');
    assert.deepEqual(bad, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- budgets and marks (AK90)
test('budgets and marks (AK90): the start layer within 150 KiB, ui-skin.css untouched within 12 KiB, the cache keys bumped, version 0.1.5-fork.7, the changed spots in Sirio\'s files marked, no More and no Scene page left in the code', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size, read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const files = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'], start = files.reduce((n, f) => n + size(f), 0) + size('brand/lucia-si_48.png');
  console.log(`# start layer with Lucia's avatar (2x): ${start} B of 153600 (${153600 - start} B free); ` + files.map((f) => f + ' ' + size(f)).join(', ') + `; ui-skin.css ${size('ui-skin.css')} B`);
  assert.ok(start <= 150 * 1024, 'start layer ' + start); assert.ok(size('ui-skin.css') <= 12 * 1024, 'ui-skin.css ' + size('ui-skin.css'));
  assert.match(read('theme-ui.js'), /CSS_V = '21'/); assert.match(read('theme-ui.js'), /SKIN_V = '3'/); assert.match(read('shell.js'), /CSS_V = '14'/);   // round 10
  for (const f of ['build.html', 'generations.html']) { assert.match(read(f), /theme\.css\?v=19/); assert.match(read(f), /theme-pages\.css\?v=19/); assert.match(read(f), /rel="icon"[^>]*favicon-32\.png/); }
  assert.match(read('package.json'), /"version": "0\.17\.1"/); assert.match(read('tein-ui.js'), /0\.17\.1/);   // round 11 (was round 10) assert.match(read('CHANGELOG.md'), /## 0\.1\.5-fork\.7 - 2026-11-21/);
  assert.match(read('tein-ui.js'), /fork \(D71\)/, 'tein-ui.js marks the gear change');
  const th = read('theme.css'); for (const k of ['--pb-cam', '--pb-view', '--tb-scn']) assert.ok(th.includes(k + ':'), 'theme.css token ' + k);
  assert.doesNotMatch(read('tools-ui.js'), /pbMore|'More: the camera aids/, 'no More in the page bar');
  assert.doesNotMatch(read('shell.js'), /data-page="\$\{|label: 'Scene'/, 'no Scene page button');
  const render = read('render.mjs'); for (const f of ['shell', 'tools-ui', 'windows-ui', 'credit-ui', 'ui-skin', 'export-ui']) assert.doesNotMatch(render, new RegExp(f + '\\.(js|css)'), 'render.mjs loads no fork file: ' + f);
});
