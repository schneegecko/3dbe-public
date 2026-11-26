// UX round 6 (spec D41 to D46, AK56 to AK62): one style system for every floating window and dropdown (Resolve's structure,
// a skin per theme), loaded on first use; Lucia's message field grows to eight lines, keeps its grip, scrolls with a thin
// themed bar and shows its hint on one line; the tinted groups of the tool row reach a measured contrast. Fork file. Needs
// Chrome or Edge (browser.mjs); scrollbars are shown here (puppeteer hides them by default). The helper only runs for
// Lucia, with the tests' stand-in Claude Code (no model, no login, no money) on a free port; every other helper call is
// answered in the page. Never the real 5811/5812.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { ROOT, startBridge } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';
import { PH, LINES } from '../lucia-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
function staticServer({ delaySkin = 0 } = {}) {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const send = () => { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); };
    if (delaySkin && p === '/ui-skin.css') setTimeout(send, delaySkin); else send(); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function browserOr(t) {
  let findChrome, puppeteer; try { ({ findChrome } = await import('../browser.mjs')); findChrome(); puppeteer = (await import('puppeteer-core')).default; } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
  try { return await puppeteer.launch({ executablePath: findChrome(), headless: 'new', ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--use-angle=default', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}
// in the page: colours as [r, g, b, a], composite, WCAG contrast, the background up the tree, a token's colour, OKLCH chroma
const TOOLS = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  window.__rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  window.__tok = (k) => { const i = document.createElement('i'); i.style.color = 'var(' + k + ')'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return window.__rgb(c); };
  window.__over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  window.__ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__bg = (e) => { const stack = []; for (let x = e; x; x = x.parentElement) { const c = window.__rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } }
    let out = window.__rgb(getComputedStyle(document.body).backgroundColor); for (const c of stack.reverse()) out = window.__over(c, out); return out; };
  window.__chroma = (p) => { const [r, gg, b] = p.slice(0, 3).map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * gg + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * gg + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * gg + 0.6299787005 * b);
    return Math.hypot(1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s); };
})()`;
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
async function openEditor(browser, srv, { width = 1280, height = 800, theme = 'nebula', bridge = null, pid = 'street-pov', motion = null } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  if (motion) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]);
  const errs = [], reqs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame() && /editor=1/.test(fr.url())) reqs.length = 0; });   // from here on: what the editor start fetches
  await page.evaluateOnNewDocument((list, bridge, pid) => { if (bridge) window.BRIDGE_URL = bridge;
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } })), B = bridge || 'http://127.0.0.1:5812';
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith(B) && !s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      if (bridge && s.startsWith(bridge + '/api/lucia')) return f(u, o);   // only Lucia reaches the helper
      if (s.endsWith('/api/projects')) return j(bridge ? [{ id: pid, name: 'Round 6', scene: 'street-pov', modified: '2026-11-21T12:00:00Z' }] : list);
      return (o && /PUT|POST/.test(o.method || '')) ? j({ ok: true }) : j({}, 404); }; }, LIST, bridge, pid);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); sessionStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(`${srv.url}/index.html?editor=1&project=${pid}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && window.TEINUI && ['#bDraftTop', '#toolStrip', '#shPages', '#spPop', '#tnGear', '#bMoves', '#ddView'].every((s) => document.querySelector(s)), { timeout: 40000 }); await sleep(500);
  await page.evaluate(TOOLS);
  return { page, errs, reqs };
}
const WINS = [
  ['help', '#help', () => window.ED.toggleHelp(true)],
  ['note', '#npop', () => document.querySelector('#bNote').click()],
  ['speed', '#spPop', () => document.querySelector('#ddSpeed').click()],
  ['settings', '#tnSetPanel', () => document.querySelector('#tnGear').click()],
  ['moves', '#mvP', () => document.querySelector('#bMoves').click()],
  ['assist', '#apanel', () => window.NT.assist('pacing')],
];
const close = (page) => page.evaluate(() => { for (const w of window.FW.windows()) if (w.open) { const el = [...document.querySelectorAll('.fw')].find((e) => e._fw && e._fw.key === w.key); if (el) el._fw.close(); } });

// ---------------------------------------------------------------- AK56, AK57, AK58
test('the style system (AK56 to AK58): tokens per theme; loaded on first use, never at the start; every window and menu carries its class and its theme skin; heads read 4.5:1 on both stops', { timeout: 300000 }, async (t) => {
  // the tokens: every theme sets the two stops of head and body; the base block defines every token
  const css = fs.readFileSync(path.join(ROOT, 'ui-skin.css'), 'utf8'), block = (sel) => { const i = css.indexOf(sel + ' {'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
  const base = block('html[data-theme]');
  for (const k of ['--w-r', '--w-edge', '--w-medge', '--w-line', '--w-hl', '--w-head-a', '--w-head-b', '--w-body-a', '--w-body-b', '--w-body-x', '--w-nav', '--w-sec', '--w-hov', '--w-thumb', '--w-msh', '--w-glow']) assert.match(base, new RegExp(k + ':'), 'base token ' + k);
  for (const { id } of THEMES) { const b = block(`html[data-theme="${id}"]`); for (const k of ['--w-head-a', '--w-head-b', '--w-body-a', '--w-body-b']) assert.match(b, new RegExp(k + ':'), id + ' sets ' + k); }
  assert.ok(fs.statSync(path.join(ROOT, 'ui-skin.css')).size <= 12 * 1024, 'ui-skin.css within 12 KiB');
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {}, skins = {};
    for (const { id } of THEMES) {
      const { page, errs, reqs } = await openEditor(browser, srv, { theme: id }); const bad = []; nums[id] = {};
      if (reqs.some((u) => /ui-skin\.css/.test(u))) bad.push('the editor start fetched ui-skin.css');
      if (await page.evaluate(() => document.documentElement.classList.contains('ui-skin'))) bad.push('skin marked as loaded at the start');
      let tok = null;
      for (const [name, sel, openIt] of WINS) {
        await page.evaluate(openIt); await sleep(250);
        await page.waitForFunction(() => document.documentElement.classList.contains('ui-skin'), { timeout: 8000 }).catch(() => {});   // round 9: under full-suite load the skin came later than the first window
        await page.waitForFunction((s) => { const e = document.querySelector(s); return e && +getComputedStyle(e).opacity >= 0.99; }, { timeout: 4000 }, sel).catch(() => {});   // past the 0.14 s fade (a busy machine is slower)
        if (!tok) skins[id] = tok = await page.evaluate(() => Object.fromEntries(['--w-head-a', '--w-head-b', '--w-body-a', '--w-body-b', '--w-edge', '--w-medge'].map((k) => [k, window.__tok(k).slice(0, 3).join()])));   // the tokens come with the skin
        const w = await page.evaluate((sel) => { const el = document.querySelector(sel), cs = getComputedStyle(el), hd = el.querySelector('.fw-hd'), hc = hd && getComputedStyle(hd), stops = ['--w-head-a', '--w-head-b'].map(window.__tok), title = hd && (hd.querySelector('b, h3') || hd), x = hd && hd.querySelector('.fw-x, .hx, .hx2, [data-a=close]');
          return { fw: el.classList.contains('fw'), hd: !!hd, op: +cs.opacity, bodyImg: cs.backgroundImage.includes('linear-gradient'), body: window.__rgb(cs.backgroundColor).slice(0, 3).join(), edge: window.__rgb(cs.borderTopColor).slice(0, 3).join(),
            headImg: hc ? hc.backgroundImage.split('linear-gradient').length - 1 : 0, title: title ? Math.min(...stops.map((s) => window.__ratio(window.__rgb(getComputedStyle(title).color), s))) : 0,
            x: x ? Math.min(...stops.map((s) => window.__ratio(window.__rgb(getComputedStyle(x).backgroundColor), s))) : 0 }; }, sel);
        if (!w.fw) bad.push(name + ': no .fw'); if (!w.hd) bad.push(name + ': no .fw-hd head'); if (w.op < 0.99) bad.push(name + ': not shown (' + w.op + ')');
        if (!w.bodyImg || w.body !== tok['--w-body-b'] || w.edge !== tok['--w-edge']) bad.push(`${name}: not the skin (body ${w.body}, edge ${w.edge})`);
        if (w.headImg < 2) bad.push(name + ': head without its gradient and line');
        if (w.title < 4.5) bad.push(`${name}: title ${w.title.toFixed(2)}`); if (w.x < 3) bad.push(`${name}: X ${w.x.toFixed(2)}`);
        nums[id][name] = +w.title.toFixed(2);
        await close(page); await sleep(200);
      }
      // menus: the View menu, the theme list, More, the export menu
      const MENUS = [['view', '#ddView', '#ddView + .pop, #ddView ~ .pop'], ['theme', '#tb .th-btn', '#thMenu'], ['more', '#tsMore', '#tsMore + .pop'], ['export', '#bExport', '#exMenu']];
      for (const [name, opener, sel] of MENUS) {
        const ok = await page.evaluate((o) => { const b = document.querySelector(o); if (!b || !b.getClientRects().length) return false; b.click(); return true; }, opener); if (!ok) { if (name !== 'more') bad.push(name + ': no opener'); continue; }
        await sleep(300);
        const m = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el || !el.getClientRects().length) return null; const cs = getComputedStyle(el), stops = ['--w-body-a', '--w-body-b'].map(window.__tok);
          const items = [...el.querySelectorAll('button, .th-opt, .cap, .h, small')].filter((e) => e.getClientRects().length && !e.closest('.seg3, .row') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
          return { cls: el.matches('.w-menu, .pop'), img: cs.backgroundImage.includes('linear-gradient'), edge: window.__rgb(cs.borderTopColor).slice(0, 3).join(), n: items.length, text: Math.min(...items.flatMap((e) => stops.map((s) => window.__ratio(window.__rgb(getComputedStyle(e).color), s)))) }; }, sel);
        if (!m) { bad.push(name + ' menu did not open'); continue; }
        if (!m.cls || !m.img || m.edge !== tok['--w-medge']) bad.push(`${name} menu: not the skin (${JSON.stringify(m)})`); if (m.n && m.text < 4.5) bad.push(`${name} menu: text ${m.text.toFixed(2)}`);
        nums[id]['menu-' + name] = +m.text.toFixed(2);
        await page.keyboard.press('Escape'); await page.evaluate(() => { if (window.ED.closePops) window.ED.closePops(); }); await page.mouse.click(640, 300); await sleep(200);
      }
      if (reqs.filter((u) => /ui-skin\.css/.test(u)).length !== 1) bad.push('ui-skin.css fetched ' + reqs.filter((u) => /ui-skin\.css/.test(u)).length + ' times');
      if (errs.length) bad.push(...errs); if (bad.length) fails[id] = bad; await page.close();
    }
    console.log('# skin tokens per theme: ' + JSON.stringify(skins));
    console.log('# lowest title / menu text per theme: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
    const a = skins.nebula, r = skins.grey; assert.notEqual(a['--w-head-a'], a['--w-head-b'], 'Nebula: a gradient in the head'); assert.equal(r['--w-head-a'], r['--w-head-b'], 'Resolve: a flat head');
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK57 (no unstyled flash), reduced motion
test('no unstyled flash: a window opened before its look is in stays transparent until it is; reduced motion turns the fade off (AK57)', { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer({ delaySkin: 700 });
  try {
    const { page, errs } = await openEditor(browser, srv, { theme: 'grey' });
    await page.evaluate(() => window.ED.toggleHelp(true)); await sleep(150);
    const early = await page.evaluate(() => ({ op: +getComputedStyle(document.querySelector('#help')).opacity, skin: document.documentElement.classList.contains('ui-skin') }));
    assert.deepEqual(early, { op: 0, skin: false }, 'transparent while the look is on its way');
    await page.waitForFunction(() => document.documentElement.classList.contains('ui-skin'), { timeout: 5000 });
    // wait out the fade (round 9: a fixed 300 ms caught it mid-way under full-suite load, opacity .83)
    await page.waitForFunction(() => +getComputedStyle(document.querySelector('#help')).opacity === 1, { timeout: 4000 }).catch(() => {});
    assert.equal(await page.evaluate(() => +getComputedStyle(document.querySelector('#help')).opacity), 1, 'shown once it is in');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#help')).animationName), 'w-in', 'with a short fade');
    assert.deepEqual(errs, []); await page.close();
    const { page: p2 } = await openEditor(browser, srv, { theme: 'nebula', motion: 'reduce' });
    await p2.evaluate(() => window.ED.toggleHelp(true)); await p2.waitForFunction(() => document.documentElement.classList.contains('ui-skin'), { timeout: 5000 }); await sleep(200);
    assert.equal(await p2.evaluate(() => getComputedStyle(document.querySelector('#help')).animationName), 'none', 'reduced motion: no fade');
    await p2.close();
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK61
test('the tool row (AK61): every tinted group 1.4 to 2.1 against the row, OKLCH chroma 0.03 to 0.10, labels 4.5:1 and icons 3:1, in five themes', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const fails = {}, nums = {};
    for (const { id } of THEMES) {
      const { page } = await openEditor(browser, srv, { width: 1712, height: 1000, theme: id });
      const got = await page.evaluate(() => { const strip = document.querySelector('#toolStrip'), ground = window.__bg(strip), out = [], n = {};
        for (const g of strip.querySelectorAll('.tg:is(.tg-keys, .tg-clean, .tg-time, .tg-notes, .tg-lu):not([hidden])')) {
          const k = g.className.replace('tg tg-', ''), bg = window.__over(window.__rgb(getComputedStyle(g).backgroundColor), ground), r = window.__ratio(bg, ground), c = window.__chroma(bg); n[k] = [+r.toFixed(2), +c.toFixed(3)];
          if (r < 1.4 || r > 2.1) out.push(`${k} surface ${r.toFixed(2)}`); if (c < 0.03 || c > 0.1) out.push(`${k} chroma ${c.toFixed(3)}`);
          for (const e of g.querySelectorAll('*')) { if (!e.getClientRects().length || e.closest('.pop, .ts-sr') || getComputedStyle(e).visibility === 'hidden') continue;
            const own = [...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()), svg = e.tagName === 'svg'; if (!own && !svg) continue;
            const b = window.__rgb(getComputedStyle(e.closest('button') || e).backgroundColor), base = b[3] > 0 ? window.__over(b, bg) : bg, v = window.__ratio(window.__rgb(getComputedStyle(e).color), base); if (v < (own ? 4.5 : 3)) out.push(`${k} ${e.id || e.closest('[id]').id} ${own ? 'text' : 'icon'} ${v.toFixed(2)}`);
            const key = own ? 'text' : 'icon'; n[key] = Math.min(n[key] ?? 99, +v.toFixed(2)); } }
        return { out, n }; });
      nums[id] = got.n; if (got.out.length) fails[id] = got.out; await page.close();
    }
    console.log('# tool row groups [surface against the row, OKLCH chroma]: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK59, AK60 (Lucia's field)
test('Lucia\'s field (AK59, AK60): grows with the text up to eight lines, then scrolls with a thin bar and no arrows; the grip drags and is kept; the hint fits on one line', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const PID = 'zz-round6-' + process.pid, pdir = path.join(ROOT, 'projects', PID), home = fs.mkdtempSync(path.join(os.tmpdir(), 'round6-'));
  fs.mkdirSync(pdir, { recursive: true }); fs.writeFileSync(path.join(pdir, 'project.json'), JSON.stringify({ v: 1, id: PID, name: 'Round 6', scene: 'street-pov', created: new Date().toISOString() }));
  const srv = await staticServer(), b = await startBridge({ LUCIA_CLAUDE: path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), LUCIA_HOME: home, LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off', ALLOW_ORIGINS: srv.url });
  try {
    const fails = {}, nums = {};
    for (const [w, h, theme] of [[1280, 800, 'nebula'], [1712, 1000, 'light']]) {
      const { page, errs } = await openEditor(browser, srv, { width: w, height: h, theme, bridge: b.base, pid: PID }); const bad = [];
      await page.click('#bAssist'); await page.waitForFunction(() => { const x = document.querySelector('#luWin'); return x && getComputedStyle(x).display === 'flex' && !x.querySelector('.st-loading'); }, { timeout: 15000 }); await sleep(300);
      const st = () => page.$eval('#luWin textarea', (x) => ({ h: Math.round(x.getBoundingClientRect().height), oy: getComputedStyle(x).overflowY, sh: x.scrollHeight, ch: x.clientHeight, bar: x.offsetWidth - x.clientWidth - 2, ph: x.placeholder }));
      const typeLines = (n) => page.$eval('#luWin textarea', (x, n) => { x.focus(); x.value = Array.from({ length: n }, (_, i) => 'Line ' + (i + 1)).join('\n'); x.dispatchEvent(new Event('input', { bubbles: true })); }, n);
      const line = await page.$eval('#luWin textarea', (x) => parseFloat(getComputedStyle(x).lineHeight)), cap = Math.ceil(LINES * line + 18 + 2);
      // the hint: the long one at the standard width, on one line; Shift+Enter still named in the title
      let s = await st(); if (s.ph !== PH[0]) bad.push('hint ' + s.ph);
      const one = await page.$eval('#luWin textarea', (x) => { const v = x.value; x.value = x.placeholder; const sh = x.scrollHeight; x.value = v; return sh; }); if (one > 40) bad.push('the hint wraps: ' + one);
      if (!/Shift\+Enter/.test(await page.$eval('#luWin textarea', (x) => x.title + ' ' + x.getAttribute('aria-label')))) bad.push('Shift+Enter not named');
      if (s.h !== 40 || s.oy !== 'hidden') bad.push('empty: ' + JSON.stringify(s));
      // it grows with the text, one line at a time, and stops at eight lines; then it scrolls
      await typeLines(3); s = await st(); if (Math.abs(s.h - Math.round(3 * line + 20)) > 2 || s.oy !== 'hidden') bad.push('3 lines: ' + JSON.stringify(s));
      await typeLines(8); s = await st(); if (Math.abs(s.h - cap) > 2 || s.oy !== 'hidden') bad.push('8 lines: ' + JSON.stringify(s) + ' cap ' + cap);
      await typeLines(12); s = await st(); if (Math.abs(s.h - cap) > 2 || s.oy !== 'auto' || s.sh <= s.ch) bad.push('12 lines: ' + JSON.stringify(s));
      if (s.bar < 1 || s.bar > 10) bad.push('scrollbar width ' + s.bar + ' (the native one is about 17 px with arrows)');
      nums[theme] = { line, cap, bar: s.bar };
      // sending empties it back to one line
      await page.keyboard.press('Enter'); await page.waitForFunction(() => !document.querySelector('#luWin .lu-send').hidden, { timeout: 20000 }); s = await st(); if (s.h !== 40) bad.push('after sending: ' + s.h);
      // the grip: drag 80 px up, the field takes it and the text grows from there; kept after a reload; double click resets
      const g = await page.$eval('#luInSplit', (x) => { const r = x.getBoundingClientRect(), cs = getComputedStyle(x, '::before'); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: parseFloat(cs.width), h: parseFloat(cs.height) }; });
      if (g.w < 36 || g.h < 4) bad.push('grip too small ' + JSON.stringify(g));
      await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y - 40, { steps: 3 }); await page.mouse.move(g.x, g.y - 80, { steps: 3 }); await page.mouse.up(); await sleep(150);
      s = await st(); if (Math.abs(s.h - 120) > 2) bad.push('dragged: ' + s.h); const kept = await page.evaluate(() => localStorage.getItem('s3dbe-lucia-in')); if (kept !== String(s.h)) bad.push('kept ' + kept);
      await typeLines(12); s = await st(); if (Math.abs(s.h - Math.max(120, cap)) > 2) bad.push('dragged, then 12 lines: ' + s.h);
      await page.$eval('#luWin textarea', (x) => { x.value = ''; x.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.ED && window.ED.lu && window.FW && document.querySelector('#bAssist img'), { timeout: 40000 }); await sleep(500);
      await page.click('#bAssist'); await page.waitForFunction(() => { const x = document.querySelector('#luWin'); return x && getComputedStyle(x).display === 'flex' && !x.querySelector('.st-loading'); }, { timeout: 15000 }); await sleep(300);
      s = await st(); if (Math.abs(s.h - 120) > 2) bad.push('after a reload: ' + s.h);
      await page.evaluate(() => document.querySelector('#luInSplit').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))); await sleep(150); s = await st(); if (s.h !== 40) bad.push('double click: ' + s.h);
      // a narrow window: a shorter hint, still on one line
      await page.evaluate(() => { const x = document.querySelector('#luWin'); x.style.width = '520px'; }); await sleep(300);
      s = await st(); const one2 = await page.$eval('#luWin textarea', (x) => { x.value = x.placeholder; const sh = x.scrollHeight; x.value = ''; return sh; }); if (s.ph === PH[0] || one2 > 40) bad.push(`narrow: "${s.ph}" ${one2}`);
      nums[theme].narrow = s.ph;
      if (errs.length) bad.push(...errs); if (bad.length) fails[theme] = bad; await page.close();
    }
    console.log('# Lucia\'s field: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await b.stop(); await srv.close(); fs.rmSync(pdir, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- AK62
test('budgets (AK62): lucia-ui.js and lucia-ops.js within 40 KiB each, ui-skin.css within 12 KiB and out of the start layer, every round 6 file marked', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size;
  for (const f of ['lucia-ui.js', 'lucia-ops.js', 'lucia-card.js']) assert.ok(size(f) <= 40 * 1024, f + ' within 40 KiB: ' + size(f));
  assert.ok(size('ui-skin.css') <= 12 * 1024, 'ui-skin.css within 12 KiB');
  const tu = fs.readFileSync(path.join(ROOT, 'theme-ui.js'), 'utf8'), ui = fs.readFileSync(path.join(ROOT, 'lucia-ui.js'), 'utf8');
  assert.match(tu, /ui-skin\.css\?v=/); assert.doesNotMatch(tu, /^import .*ui-skin/m);
  assert.match(ui, /^import \{ makeOps \} from '\.\/lucia-ops\.js';/m, 'her ops come with her window');
  console.log(`lucia-ui.js ${size('lucia-ui.js')} B, lucia-ops.js ${size('lucia-ops.js')} B, ui-skin.css ${size('ui-skin.css')} B`);
});
