// D138 (0.12.1): the marked affiliate links (links.js), three display faults (two class names used twice, the tab bar of the side
// panel over its first heading), Settings as the editor's window on the start screen, and "Open in the editor" on a generation.
// The pure rules first, then the pages. The pages need Chrome or Edge (browser.mjs); the helper never runs: a stand-in answers. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';
import { AFF, AFF_NOTE, SUPPORT, affHTML, affLink } from '../links.js';

const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');



test('D138 one class, one meaning: the brand is not .bx, a row of the Scenes tab is not .scn; a generation opens the editor without Generate', () => {
  const pc = src('page-chrome.js'); assert.ok(!/\.bx(-t)?( img| b| i)?[{:]/.test(pc) && !/class="bx/.test(pc), 'page-chrome.js leaves .bx (the box of every panel, theme.css) alone'); assert.match(pc, /class="pc-b"/);
  const ed = src('editor.js'); assert.ok(!/(?<![\w-])\.scn(?![\w-])/.test(ed) && !ed.includes('class="scn"'), 'editor.js leaves .scn (the root of the scene library, scenes-ui.js) alone'); assert.equal(ed.split('class="scrow"').length - 1, 2);
  assert.match(src('scenes-ui.js'), /\n\.scn\{/, 'the scene library still owns .scn');
  assert.match(ed, /#insp \.tabs\{display:flex;gap:6px;top:-10px!important;margin:-10px 0 0!important/);
  const g = src('generations.js'); assert.match(g, /<a class="btn go" id="gnEd" href="\$\{esc\(editorUrl\(g, root, false\)\)\}"[^>]*>Open in the editor<\/a>/); assert.ok(!g.includes('at this draft'));
  assert.match(g, /location\.href = editorUrl\(\{ \.\.\.g, id: n\.id \}, root\)/, '"Generate again" still opens Generate at the new draft'); assert.match(g, /\(draft \? '&draft=' \+ g\.id : ''\)/);
});

// ---------------------------------------------------------------- the pages
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// the helper in the page, the core alone: Tein, no plugin module
const ANSWERS = { '/api/info': { ok: true, pluginUi: [] }, '/api/projects': [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }], '/key/status': { set: false },
  '/api/providers': { providers: [{ id: 'tein', label: 'tein', auth: { set: false } }] }, '/api/local-platforms': {} };
async function open(browser, url, { theme = 'nebula', width = 1600, height = 900 } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.evaluateOnNewDocument((ans) => { const f = window.fetch; window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o); const p = new URL(s).pathname;
    return Promise.resolve(p in ans ? new Response(JSON.stringify(ans[p]), { headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } })); }; }, ANSWERS);
  const root = url.split('/').slice(0, 3).join('/'); await page.goto(root + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return { page, errs };
}
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom }; });
async function browserOr(t) {
  let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; }
  try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}

test('D138 editor: the tab bar of the side panel does not cover the first heading, and a scene row stays a row once the scene library has loaded its styles', { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await open(browser, srv.url + '/index.html?editor=1&project=street-pov');
    await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && document.querySelector('#insp .tabs button') && document.querySelector('#tnGear'), { timeout: 30000 }); await sleep(500);
    const tabs = async (i) => { await page.evaluate((n) => document.querySelectorAll('#insp .tabs button')[n].click(), i); await sleep(120); };
    for (const [i, sel, name] of [[3, '#iLayers h4', 'Layers'], [1, '#iScenes h4', 'Scenes']]) { await tabs(i); const bar = await box(page, '#insp .tabs'), h = await box(page, sel), ins = await box(page, '#insp');
      assert.ok(Math.abs(bar.y - ins.y) < 1.5, name + ': the bar sits at the top edge of the panel'); assert.ok(h.y >= bar.b - 0.5, `${name}: the heading starts under the bar (${h.y} >= ${bar.b})`); }
    await page.evaluate(() => document.querySelector('.sh-all').click()); await page.waitForFunction(() => [...document.styleSheets].some((ss) => { try { return [...ss.cssRules].some((r) => r.selectorText === '.scn'); } catch (e) { return false; } }), { timeout: 15000 });
    await page.keyboard.press('Escape'); await sleep(200); await tabs(1);
    const row = await page.evaluate(() => { const r = document.querySelector('#iScenes .scrow'); if (!r) return null; const cs = getComputedStyle(r), k = [...r.children].map((c) => c.getBoundingClientRect()); return { display: cs.display, dir: cs.flexDirection, oneLine: k.every((b) => b.top < k[0].bottom && b.bottom > k[0].top), leftToRight: k.every((b, i) => !i || b.left >= k[i - 1].right - 1), n: k.length }; });
    assert.ok(row, 'the Scenes tab has rows'); assert.deepEqual([row.display, row.dir, row.oneLine, row.leftToRight], ['flex', 'row', true, true], 'name, time and the two buttons in one line: ' + JSON.stringify(row)); assert.ok(row.n >= 3);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});
