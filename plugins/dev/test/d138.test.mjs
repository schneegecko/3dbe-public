// D138 (0.12.1): the marked affiliate links (links.js), three display faults (two class names used twice, the tab bar of the side
// panel over its first heading), Settings as the editor's window on the start screen, and "Open in the editor" on a generation.
// The pure rules first, then the pages. The pages need Chrome or Edge (browser.mjs); the helper never runs: a stand-in answers. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from '../../../test/helpers.mjs';
import { AFF, AFF_NOTE, SUPPORT, affHTML, affLink } from '../../../links.js';
import { COMFY, comfyHTML } from '../platforms-ui.js';   // ADR 0021: 3DBE dev adds Higgsfield, Topview and Magnific to AFF when it loads

const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('D138 every affiliate link is https, marked as one and named; a provider without one gets no line', () => {
  assert.deepEqual(Object.keys(AFF).sort(), ['higgsfield', 'magnific', 'tein', 'topview']);
  for (const [id, a] of Object.entries(AFF)) { assert.match(a.url, /^https:\/\/[a-z0-9.-]+[/?]/, id + ' is an https address'); assert.equal(new URL(a.url).username, '', id);
    const h = affHTML(id); assert.ok(h.includes('href="' + a.url.replace(/&/g, '&amp;') + '"'), id + ' links its address'); assert.match(h, /rel="noopener sponsored"/, id + ' is rel=sponsored'); assert.match(h, /<span class="aff-k">Affiliate link<\/span>/, id + ' carries the words'); assert.ok(h.includes(AFF_NOTE), id + ' says what it does'); assert.ok(h.includes('No ' + a.label + ' account yet?')); }
  assert.equal(affHTML('openart'), '', 'OpenArt has no affiliate link yet'); assert.equal(affHTML('comfyui'), ''); assert.equal(affLink('nope'), '');
  assert.match(affLink('tein', 'Join Tein'), />Join Tein<\/a> <span class="aff-k">Affiliate link<\/span>$/);
  const c = comfyHTML(); assert.equal(COMFY.length, 2); for (const x of COMFY) { assert.match(x.url, /^https:\/\/www\.youtube\.com\/@/); assert.ok(c.includes(x.url) && c.includes(x.who)); } assert.ok(!/sponsored|aff-k/.test(c), 'the ComfyUI channels are plain links');
  assert.ok(SUPPORT.url === '' || /^https:\/\//.test(SUPPORT.url), 'the support address is empty (card hidden) or https');
});

test('D138 the pages use links.js, the README names the same addresses, and the links the editor needs stay plain', () => {
  for (const f of ['tein-ui.js', 'plugins/dev/platforms-ui.js', 'welcome.js', 'docs-ui.js']) assert.match(src(f), /from '(\.\/|\.\.\/\.\.\/)links\.js'/, f + ' reads links.js');
  const readme = src('README.md') + src('plugins/dev/README.md'); /* D152: the core's README names Tein's link, the plugin's the rest */ for (const a of Object.values(AFF)) assert.ok(readme.includes(a.url), 'README has ' + a.url); assert.match(readme, /affiliate link/i); for (const c of COMFY) assert.ok(readme.includes(c.url));
  const t = src('tein-ui.js'); assert.ok(t.includes('href="https://tein.ai/dashboard/keys"'), 'the key page is a plain link'); assert.ok(src('plugins/dev/platforms-ui.js').includes('https://www.topview.ai/api-settings'));
  assert.ok(src('page-chrome.js').includes("TEIN_URL = 'https://tein.ai/open-source/seedance-3d-blockout-editor'"), 'the credit in the page foot is unchanged');
  for (const f of ['tein-ui.js', 'welcome.js', 'docs-ui.js', 'about-ui.js', 'start.js', 'generations.js']) for (const a of Object.values(AFF)) assert.ok(!src(f).includes(a.url), f + ' does not repeat ' + a.url);   // ADR 0021: the plugin's own links live in its module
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
async function browserOr(t) {
  let launchBrowser; try { ({ launchBrowser } = await import('../../../browser.mjs')); } catch (e) { t.skip('browser.mjs: ' + e.message); return null; }
  try { return await launchBrowser(); } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
}
const ANSWERS = { '/api/info': { ok: true, pluginUi: ['/plugins/dev/platforms-ui.js?v=0.17.0'] } /* ADR 0021: the stand-in names the plugin module like the helper */, '/api/projects': [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }], '/key/status': { set: false },
  '/api/providers': { providers: ['tein', 'higgsfield', 'topview', 'magnific', 'openart'].map((id) => ({ id, label: id, auth: { set: false } })) },
  '/api/local-platforms': { comfyui: { address: 'http://127.0.0.1:8188', defaults: { address: 'http://127.0.0.1:8188' }, workflow: 'h3', workflows: ['h3'], needs: { h3: { models: [], nodes: [] } }, saved: false, process: { state: 'off' } } } };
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

for (const theme of ['nebula', 'light']) test(`D138 start screen (${theme}): Settings is the editor's window: rows stand, it can be dragged, the platforms carry their marked links`, { timeout: 120000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await open(browser, srv.url + '/index.html', { theme }); await page.waitForSelector('#tnGear', { timeout: 30000 }); await sleep(300);
    assert.equal(await page.$eval('a.pc-b', (a) => a.querySelector('.pc-t b').textContent), '3DBE', 'the brand is there under its own class');
    await page.click('#tnGear'); await page.waitForFunction(() => { const p = document.querySelector('#tnSetPanel'); return p && getComputedStyle(p).display === 'flex' && p.querySelectorAll('[data-aff-line]').length >= 4 && p.querySelector('[data-settings-css], .sr') && getComputedStyle(p.querySelector('.sr')).display === 'grid'; }, { timeout: 15000 });
    const s = await page.evaluate(() => { const p = document.querySelector('#tnSetPanel'), cs = (q) => getComputedStyle(p.querySelector(q));
      return { fw: p.classList.contains('fw'), hd: p.querySelector('.hd').classList.contains('fw-hd'), cursor: cs('.hd').cursor, sr: cs('.sr').display, bx: cs('.bx').display, sl: p.querySelector('.sl').getBoundingClientRect().right <= p.querySelector('.sv').getBoundingClientRect().left + 1, rowsBelow: [...p.querySelectorAll('#tsP-video .sg:first-child .sr')].map((r) => Math.round(r.getBoundingClientRect().top)),
        aff: [...p.querySelectorAll('[data-aff-line] a[data-aff]')].map((a) => [a.dataset.aff, a.rel, a.nextElementSibling && a.nextElementSibling.textContent]), comfy: !!p.querySelector('[data-aff-line="comfyui"]'), openart: !!p.querySelector('[data-pf="openart"] [data-aff]') }; });
    assert.deepEqual([s.fw, s.hd, s.cursor, s.sr, s.bx], [true, true, 'move', 'grid', 'block'], 'a floating window with rows in a grid and boxes as blocks'); assert.ok(s.sl, 'the label stands left of its value');
    assert.ok(s.rowsBelow.length >= 3 && s.rowsBelow.every((y, i) => !i || y > s.rowsBelow[i - 1]), 'the rows of a box stand under each other: ' + s.rowsBelow);
    assert.deepEqual(s.aff, ['tein', 'higgsfield', 'topview', 'magnific'].map((id) => [id, 'noopener sponsored', 'Affiliate link'])); assert.ok(s.comfy && !s.openart);
    const b0 = await box(page, '#tnSetPanel'); await page.mouse.move(b0.x + 200, b0.y + 16); await page.mouse.down(); await page.mouse.move(b0.x + 80, b0.y + 76, { steps: 6 }); await page.mouse.up(); await sleep(150);
    const b1 = await box(page, '#tnSetPanel'); assert.ok(Math.abs(b1.x - (b0.x - 120)) < 3 && Math.abs(b1.y - (b0.y + 60)) < 3, `dragged at its head: ${b0.x},${b0.y} -> ${b1.x},${b1.y}`);
    assert.ok(await page.evaluate(() => !!localStorage.getItem('s3dbe-win-tein-settings')), 'its place is kept, as in the editor');
    await page.keyboard.press('Escape'); await sleep(150); assert.equal(await page.$eval('#tnSetPanel', (p) => getComputedStyle(p).display), 'none', 'Esc closes it');
    await page.click('#tnGear'); await sleep(400); const b2 = await box(page, '#tnSetPanel'); assert.ok(Math.abs(b2.x - b1.x) < 3 && Math.abs(b2.y - b1.y) < 3, 'it opens where it was');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

