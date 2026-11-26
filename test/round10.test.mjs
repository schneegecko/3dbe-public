// Round 10 (spec D74 to D80, AK91 to AK99), the core's part: the Speed graph eye is an orange icon without a circle, D81,
// and the Tein key check of the second model's review (M3). The tests of the video platforms of 3DBE dev are in its repo.
// The helper runs with its own empty secret store (STREET_POV_CONFIG_DIR, KEY_STORE=plain). Never 5811/5812, never a
// real provider, never Christian's keys or sign-ins; nothing is generated. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { startBridge, standIn, ROOT, ORIGIN } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const raw = (port, { method = 'GET', pathname = '/', headers = {}, body = null }) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, method, path: pathname, headers, agent: false }, (res) => { let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: res.statusCode, json: j, text: t }); }); }); r.on('error', bad); if (body) r.write(body); r.end(); });
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

// ---------------------------------------------------------------- AK91: who may call the new routes

// ---------------------------------------------------------------- AK92: the address rule (SSRF)

// ---------------------------------------------------------------- AK93: save, read, test the saved address only




// ================================================================ in the browser (needs Chrome or Edge, browser.mjs)
// Every helper call is answered in the page by a stand-in (window.__H); the real helper is never asked.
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
const TOOLS = `(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  window.__rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  window.__over = (top, under) => { const a = top[3]; return [0, 1, 2].map((k) => top[k] * a + under[k] * (1 - a)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; window.__L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  window.__ratio = (a, b) => { const [x, y] = [window.__L(a), window.__L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__bg = (e) => { const stack = []; for (let x = e; x; x = x.parentElement) { const c = window.__rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 0.99) break; } }
    let out = window.__rgb(getComputedStyle(document.body).backgroundColor); for (const c of stack.reverse()) out = window.__over(c, out); return out; };
})()`;
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
const KEY = 'tvkey-SECRET-0123456789';
// the stand-in helper: state in window.__H, every call in window.__calls (method, path, body)
async function openEditor(browser, srv, { width = 1600, height = 900, theme = 'nebula', approvedFor = null } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = [], reqs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame() && /editor=1/.test(fr.url())) reqs.length = 0; });
  await page.evaluateOnNewDocument((list, approvedFor) => {
    const H = window.__H = { calls: [] }; window.__calls = H.calls; window.__opened = [];
    window.open = (u) => { window.__opened.push(String(u)); return null; };
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    const provs = () => ({ default: 'tein', sending: !!H.send /* D127 */, locked: false, providers: [
      { id: 'tein', label: 'Tein', mode: 'api', unit: 'USD', plans: ['Starter', 'Plus', 'Scale'], draft: { resolution: '480p' }, finalize: ['1080p'], auth: { set: true, kind: 'key' } }] });
    const ST = { id: 'x2026', step: 'approve', prompt: '@Video1 is the blockout. A courier rides at night.', files: [], refs: [], script: [], images: null, approved: null, request: { page: 'index.html', look: 'sketch', take: { seconds: 12 }, folder: 'drafts/x2026' } };
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase(); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      const p = s.replace('http://127.0.0.1:5812', '').split('?')[0], b = o && o.body ? String(o.body) : null; H.calls.push({ m, p, b });
      if (p === '/api/projects') return j(list);
      if (p === '/api/sending') { if (m === 'POST') H.send = !!JSON.parse(b || '{}').on; return j({ on: !!H.send, locked: false }); }   // D127
      if (p === '/key/status') return j({ set: true, last4: 'beef', store: 'file', test: false });
      if (p === '/key/test') return j({ ok: true });
      if (p === '/pricing') return j({ live: false, board: { date: '2026-11-19', draft480: { Starter: 0.1, Plus: 0.09, Scale: 0.08 } } });
      if (p === '/api/info') return j({ ok: true, root: 'C:/dev/3dbe', sending: false, sendLocked: false, defaultProvider: 'tein', network: true, pluginUi: [] });
      if (p === '/api/providers') return j(provs());
      if (p === '/api/local-platforms') return j({});
      if (p === '/api/drafts') return j([]);
      if (p === '/api/drafts/x2026') return j(ST);
      if (/\/quote$/.test(p)) { const id = new URL(s).searchParams.get('provider'), pr = provs().providers.find((x) => x.id === id); return j({ provider: { id }, text: '36 credits', live: true, source: 'stand-in', problems: [], auth: pr.auth, sending: !!H.send, locked: false, quoteId: 'q1', resolution: '480p', seconds: 12 }); }
      if (/\/dry-run$/.test(p)) return j({ provider: 'tein', uploads: [], checks: [] });
      if (/\/provider$/.test(p)) return j({ provider: null });
      return /PUT|POST/.test(m) ? j({ ok: true }) : j({}, 404); };
    if (approvedFor) Object.assign(ST, { step: approvedFor.startsWith('approve:') ? 'approve' : 'send', approved: { provider: approvedFor.replace(/^approve:/, ''), prompt: ST.prompt, seconds: 12, look: 'sketch' } });   // AK10 #6
  }, LIST, approvedFor);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && window.TEINUI && ['#bDraftTop', '#toolStrip', '#shPages', '#tnGear'].every((s) => document.querySelector(s)), { timeout: 40000 }); await sleep(500);
  await page.evaluate(TOOLS);
  return { page, errs, reqs };
}
const calls = (page, re) => page.evaluate((src) => window.__calls.filter((c) => new RegExp(src).test(c.m + ' ' + c.p)), re.source);
const SHOTS = path.join(ROOT, 'docs', 'media', 'themes');

// ---------------------------------------------------------------- AK95: Settings > Video platforms

// ---------------------------------------------------------------- review M4 and L6 in Settings: the real result of a removal, a short key as "set"

// ---------------------------------------------------------------- AK96: the draft page keeps the choice, setup is in Settings

// ---------------------------------------------------------------- AK97: the Speed graph eye
test('the Speed graph eye (AK97): an orange icon without a circle, larger than the grey lane eyes, the same tooltip and pressed state, 3:1 on its lane in five themes', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { theme: id }); const bad = [];
      for (const on of [false, true]) {
        await page.evaluate((on) => { if (!!window.ED.S.graph !== on) document.querySelector('.eye[data-eye="graph"]').click(); }, on); await page.mouse.move(5, 5); await sleep(700);
        const e = await page.evaluate(() => { const g = document.querySelector('.eye[data-eye="graph"]'), o = document.querySelector('.eye[data-eye="edit"]'), cg = getComputedStyle(g), co = getComputedStyle(o), ig = g.querySelector('.ico, svg').getBoundingClientRect(), io = o.querySelector('.ico, svg').getBoundingClientRect();
          return { fill: window.__rgb(cg.backgroundColor)[3], ring: cg.boxShadow, border: parseFloat(cg.borderTopWidth) || 0, color: cg.color, ocolor: co.color, iw: ig.width, ow: io.width, title: g.title, label: g.getAttribute('aria-label'), pressed: g.getAttribute('aria-pressed'), graph: window.ED.S.graph, ratio: window.__ratio(window.__rgb(cg.color), window.__bg(g)) }; });
        if (e.fill > 0) bad.push(`${on}: a fill behind the eye`); if (e.ring !== 'none' || e.border) bad.push(`${on}: a ring ${e.ring} ${e.border}`);
        if (e.color === e.ocolor) bad.push(`${on}: same colour as the other eyes`); if (!(e.iw >= e.ow + 2)) bad.push(`${on}: icon not larger ${e.iw} vs ${e.ow}`);
        if (e.title !== 'Show or hide the speed graph (Timing)' || e.label !== 'Speed graph (Timing)' || e.pressed !== String(e.graph)) bad.push(`${on}: tooltip / aria ` + JSON.stringify(e));
        if (e.ratio < 3) bad.push(`${on}: icon ${e.ratio.toFixed(2)}:1 on its lane`);
      }
      if (id === 'nebula' || id === 'light') { const r = await page.$eval('#tracks .lab.g', (x) => { const b = x.getBoundingClientRect(); return { x: b.left, y: b.top - 30, width: Math.min(260, b.width + 40), height: b.height + 60 }; }); await page.screenshot({ path: path.join(SHOTS, `eye-round10-${id}.png`), clip: r }); }
      assert.deepEqual(bad, [], id); assert.deepEqual(errs, [], id); await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK98: screenshots Nebula and Light, text 4.5:1 in the new boxes

// ---------------------------------------------------------------- AK99: budgets, versions, marks

// ---------------------------------------------------------------- D81: four small fixes before fork.8 ships
test('D81: a grey square when paid sending is off, no dead #keyDlg CSS, CAMERA AIDS tinted more in Light, Fit view and Fit to (D141: with a length choice)', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), draft = read('draft.js'), theme = read('theme.css'), editor = read('editor.js');
  assert.match(draft, /#draft \.badge:not\(\.ok\) u\{background:var\(--d-muted\)\}/, 'badge without .ok: grey square');
  assert.match(draft, /class="arm\$\{on \? ' on' : ''\}"/, 'D127 (was the sending badge): the switch only gets .on when on');
  assert.doesNotMatch(draft.replace('(#keyDlg) is gone', ''), /keyDlg/, 'draft.js: no #keyDlg rules left');
  assert.doesNotMatch(theme, /keyDlg/, 'theme.css: no #keyDlg rules left');
  assert.match(theme, /html\[data-theme="light"\] \{ --pb-cam: #e0700a; --pb-view: #4f6f99; --pb-p: 18%;/, 'Light: CAMERA AIDS in the tool row orange at 18 %');
  assert.match(editor, /zb\('Fit view', 'Show the whole take'/); assert.match(editor, /type="checkbox"> Fit to<\/label><select id="cFitS"/);
  assert.doesNotMatch(editor, /zb\('Fit',/); assert.ok(editor.includes('fork (D81)'), 'editor.js marked');
});

// ================================================================ the second model's review (M1 to M4, L5, L6), each written red first
const TEIN_KEY = 'sk_test_' + 'e1f0'.repeat(16), TEIN_OK = 'sk_test_' + 'a0b1'.repeat(16), TEIN_OK2 = 'sk_test_' + 'c2d3'.repeat(16), TEIN_SLOW = 'sk_test_' + '5105'.repeat(16);
const leak = (s, k) => String(s).includes(k) || String(s).includes(k.slice(8, 40));
const until = async (fn, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await new Promise((ok) => setTimeout(ok, 200)); } };



test('M3: a Tein key is checked before it is saved; a refused replacement keeps the working key; concurrent saves keep one good key; the environment key wins and is named', async (t) => {
  const seen = [], tn = await standIn(async (c) => {
    const k = (c.headers.authorization || '').replace('Bearer ', ''); if (c.path !== '/v1/jobs') return; seen.push(k);
    if (k === TEIN_SLOW) { await new Promise((ok) => setTimeout(ok, 700)); return { status: 401, json: { error: { code: 'invalid_api_key', message: 'no' } } }; }
    return [TEIN_OK, TEIN_OK2].includes(k) ? { json: { data: [] } } : { status: 401, json: { error: { code: 'invalid_api_key', message: 'no' } } };
  });
  const b = await startBridge({ S3DBE_TEST: '1', TEIN_API_BASE: tn.url, TEIN_NETWORK: '1' }); t.after(async () => { await b.stop(); await tn.close(); });
  let r = await b.api('/key', 'POST', { key: TEIN_OK }); assert.equal(r.status, 200); assert.deepEqual([r.json.set, r.json.last4, r.json.checked], [true, 'a0b1', true]);
  r = await b.api('/key', 'POST', { key: TEIN_KEY }); assert.equal(r.status, 400); assert.equal(r.json.refused, true); assert.match(r.json.error, /kept/);
  assert.equal((await b.api('/key/status')).json.last4, 'a0b1', 'the working key is still there');
  assert.ok(seen.includes(TEIN_KEY), 'the candidate itself was checked');
  const [slow, good] = await Promise.all([b.api('/key', 'POST', { key: TEIN_SLOW }), new Promise((ok) => setTimeout(ok, 100)).then(() => b.api('/key', 'POST', { key: TEIN_OK2 }))]);
  assert.deepEqual([slow.status, good.status], [400, 200]); assert.equal((await b.api('/key/status')).json.last4, 'c2d3', 'one good key, nothing deleted by the refused one');
  const b2 = await startBridge({ S3DBE_TEST: '1', TEIN_API_BASE: tn.url, TEIN_NETWORK: '1', TEIN_API_KEY: TEIN_OK }); t.after(b2.stop);
  r = await b2.api('/key', 'POST', { key: TEIN_OK2 }); assert.equal(r.status, 200); assert.equal(r.json.envOverride, true); assert.equal(r.json.store, 'env'); assert.equal(r.json.last4, 'a0b1', 'the status names the key in use');
  assert.equal(seen.at(-1), TEIN_OK2, 'the candidate was checked, not the environment key');
});

// ---------------------------------------------------------------- AK10 #6 (Codex 25.11.2026): a draft approved for a provider no plugin registered
test('AK10 #6: a draft approved for a provider that is not here says "needs 3DBE dev" when it opens, it does not silently become a Tein draft', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    // the send step (an approved draft opens there)
    let { page, errs } = await openEditor(browser, srv, { approvedFor: 'gone-video' });
    await page.evaluate(() => window.ED.draft.openDraft('x2026')); await page.waitForSelector('#dProg', { timeout: 15000 }); await sleep(600);
    let text = await page.$eval('#dProg', (e) => e.parentElement.textContent.replace(/\s+/g, ' ').trim());
    assert.match(text, /approved for gone-video, which needs 3DBE dev/); assert.match(text, /cannot be sent or finalized/); assert.doesNotMatch(text, /It goes through/);
    assert.deepEqual(errs, []); await page.close();
    // the approve step: the list falls back so the draft can be approved again, and says why
    ({ page, errs } = await openEditor(browser, srv, { approvedFor: 'approve:gone-video' }));
    await page.evaluate(() => window.ED.draft.openDraft('x2026')); await page.waitForSelector('#dProvSel', { timeout: 15000 }); await sleep(600);
    text = await page.$eval('#dProv', (e) => e.textContent.replace(/\s+/g, ' ').trim());
    assert.match(text, /approved for gone-video, which needs 3DBE dev/); assert.equal(await page.$eval('#dProvSel', (e) => e.value), 'tein');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});



