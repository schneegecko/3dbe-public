// Page bar ends (credit-ui.js): version and commit left, the credit for the original right (brand/README.md). Fork file.
// The helper never runs here: /api/info is answered by a stub, every other call gets a plain 404 (never the real 5812).
// Needs Chrome or Edge (browser.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/plain; charset=utf-8' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => s.close(d)) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const FULL = '0123456789abcdef0123456789abcdef01234567';
const INFO = { ok: true, sending: false, sendLocked: true, defaultProvider: 'tein', version: PKG, commit: FULL.slice(0, 7), commitFull: FULL, commitDate: '2026-11-20T17:24:55+01:00', branch: 'main', dirty: true, node: 'v24.0.0' };
const TEIN = 'https://tein.ai/open-source/seedance-3d-blockout-editor';

async function openEditor(browser, srv, { width, height, theme = 'nebula', info = INFO }) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const asked = []; page.on('request', (r) => asked.push(r.url()));
  await page.evaluateOnNewDocument((info) => {
    const f = window.fetch; window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      const j = (b, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } }));
      if (s.endsWith('/api/projects')) return j([{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }]);
      if (s.endsWith('/api/info') && info) return j(info);
      return j({}, 404); };
  }, info);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && document.querySelector('#shVer:not([hidden]) a') && document.querySelector('#shCredit .tein'), { timeout: 30000 });
  await page.evaluate(() => document.fonts && document.fonts.ready); await sleep(300);
  return { page, errs, asked };
}
async function launch(t) {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; }
  try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}

test('page bar ends: version, commit link and changelog left, the Tein credit right with its exact link, nothing overlaps at 1280 and 1920', { timeout: 180000 }, async (t) => {
  const browser = await launch(t); if (!browser) return; const srv = await staticServer();
  try {
    for (const [width, height] of [[1280, 800], [1920, 1080]]) {
      const { page, errs, asked } = await openEditor(browser, srv, { width, height });
      const m = await page.evaluate(() => {
        const r = (e) => e.getBoundingClientRect(), bar = document.querySelector('#shPages'), btns = [...bar.querySelectorAll('button')].map(r), B = r(bar);
        const v = document.querySelector('#shVer'), c = document.querySelector('#shCredit'), links = [...v.querySelectorAll('a')], cl = c.querySelector('a'), tx = c.querySelector('.sh-tx');
        const ends = [r(v), r(c)], hit = ends.flatMap((e) => btns.filter((b) => e.right > b.left && e.left < b.right));
        return { buttons: btns.length, verText: v.textContent.trim(), verTip: links[0].title, changelog: links[0].href, ghHref: links[1] && links[1].href, ghTarget: links[1] && links[1].target, ghRel: links[1] && links[1].rel, ghSvg: !!(links[1] && links[1].querySelector('svg path')),
          credHref: cl.href, credTarget: cl.target, credRel: cl.rel, credTip: cl.title, credText: tx.innerText, logo: !!c.querySelector('.tein svg path'), signal: !!c.querySelector('.tein rect[fill="#1F18C0"]'),
          hit: hit.length, inBar: ends.every((e) => e.top >= B.top - 0.5 && e.bottom <= B.bottom + 0.5 && e.left >= B.left && e.right <= B.right), oneLine: ends.every((e) => e.height <= B.height),
          clipped: tx.scrollWidth > tx.clientWidth + 1, pages: bar.querySelectorAll('[data-page]').length, between: (() => { const t = r(bar.querySelector('#pbTools')); return ends[0].right <= t.left + 0.5 && t.right <= ends[1].left + 0.5; })() }; });
      const w = String(width);
      assert.equal(m.pages, 0, w + ': no page button (round 9, D65: Scene went to the header)'); assert.ok(m.buttons >= 4, w + ': the camera aids and View sit in the bar too (D57): ' + m.buttons);
      assert.equal(m.verText, `v${INFO.version} · ${INFO.commit} · local changes`, w);
      for (const s of [INFO.version, FULL, 'Branch main', 'Node v24.0.0', 'changelog']) assert.ok(m.verTip.includes(s), w + ': tooltip has ' + s + ': ' + m.verTip);
      assert.equal(m.changelog, srv.url + '/docs.html#changelog', w + ': changelog link (D137: the docs page)');
      assert.deepEqual([m.ghHref, m.ghTarget, m.ghRel, m.ghSvg], ['https://github.com/schneegecko/3dbe/commit/' + FULL, '_blank', 'noopener', true], w + ': commit link');
      assert.deepEqual([m.credHref, m.credTarget, m.credRel], [TEIN, '_blank', 'noopener'], w + ': credit link');
      assert.equal(m.credTip, 'Built by Tein · Seedance 3D Blockout Editor by Sirio Berati', w + ': full credit in the tooltip');
      assert.ok(m.logo && m.signal, w + ': the Tein logo with its blue block');
      assert.equal(m.credText, width >= 1800 ? 'Built by Tein · Seedance 3D Blockout Editor by Sirio Berati' : 'Built by Tein · Sirio Berati', w + ': credit text');
      assert.ok(!m.clipped, w + ': credit text not cut'); assert.equal(m.hit, 0, w + ': an end overlaps a page button'); assert.ok(m.inBar && m.oneLine, w + ': ends inside the bar, one line'); assert.ok(m.between, w + ': version, the tools, the credit in this order (D57, D65)');
      assert.ok(!asked.some((u) => /github|tein\.ai|avatars/.test(u)), w + ': no external request: ' + asked.filter((u) => !u.startsWith(srv.url)).join(' '));
      // icons only (right-click on the bar) keeps both ends; a right-click on a link leaves the browser its own menu
      assert.equal(await page.evaluate(() => document.querySelector('#shCredit a').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), true, w + ': link menu');
      assert.equal(await page.evaluate(() => document.querySelector('#shPages').classList.contains('icons')), false);
      assert.deepEqual(errs, [], w); await page.close();
    }
    // the helper is down: the version from package.json, no commit, no GitHub link
    const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, info: null });
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#shVer').textContent.trim(), document.querySelectorAll('#shVer a').length]), ['v' + PKG, 1]);
    assert.deepEqual(errs, []); await page.close();
  } finally { await browser.close(); await srv.close(); }
});

test('page bar ends: text 4.5:1 in every theme, the logo ink follows the ground (brand/README.md)', { timeout: 180000 }, async (t) => {
  const browser = await launch(t); if (!browser) return; const srv = await staticServer();
  try {
    const bad = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { width: 1920, height: 1080, theme: id });
      const m = await page.evaluate(() => {
        const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number), lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const ground = rgb(getComputedStyle(document.querySelector('#shPages')).backgroundColor);   // the panel colour under Nebula's soft glow
        const texts = ['#shVer .sh-tx', '#shCredit .sh-tx'].map((s) => ratio(rgb(getComputedStyle(document.querySelector(s)).color), ground));
        return { texts, ink: document.querySelector('#shCredit .tein path').getAttribute('fill'), theme: document.documentElement.dataset.theme };
      });
      const want = ['light', 'sepia'].includes(id) ? '#16161a' : '#f4f4f6';
      assert.equal(m.theme, id); assert.equal(m.ink, want, id + ': logo ink');
      m.texts.forEach((r, i) => { if (r < 4.5) bad[id + (i ? ' credit' : ' version')] = r.toFixed(2); });
      assert.deepEqual(errs, [], id); await page.close();
    }
    assert.deepEqual(bad, {}, 'text below 4.5:1');
  } finally { await browser.close(); await srv.close(); }
});
