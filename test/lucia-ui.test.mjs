// Lucia-SI in the editor (ADR 0013; spec AK31, AK32, AK34 page side, AK36, AK37, AK49 and AK55 for her window): the button, the window
// that loads on the first click, the chat against the real helper with the stand-in Claude Code (no model, no login, no
// money), her ops applied with the editor's functions as ONE undo step, Stop, New chat, history after a reload, the
// signed-out message, contrast in five themes, and the size budget. Needs Chrome or Edge (browser.mjs).
// A throwaway project (projects/zz-lucia-ui-<n>) is made and removed; every other helper call of the page is answered in
// the page, so no real project file is written. Never the real 5811/5812.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { ROOT, startBridge } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';
import { SIGNED_OUT } from '../lucia-ui.js';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), PID = 'zz-lucia-ui-' + process.pid;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
function staticServer() {
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { if (s.closeAllConnections) s.closeAllConnections(); s.close(d); }) })));
}
// contrast (WCAG), as in theme.test.mjs; the background is the first one up the tree that is not transparent
const RATIO = `window.__ratio = (a, b) => { const rgb = (s) => String(s).match(/rgba?\\(([^)]+)\\)/)[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, L = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]);
  const [x, y] = [L(rgb(a)), L(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__over = (top, under) => { const p = (s) => String(s).match(/rgba?\\(([^)]+)\\)/)[1].split(/[ ,/]+/).filter(Boolean).map(Number), a = p(top), b = p(under), al = a.length > 3 ? a[3] : 1; return 'rgb(' + [0, 1, 2].map((i) => Math.round(a[i] * al + b[i] * (1 - al))).join(', ') + ')'; };
  window.__bg = (e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; const m = c.match(/rgba?\\(([^)]+)\\)/); const p = m ? m[1].split(/[ ,/]+/).filter(Boolean).map(Number) : [0, 0, 0, 0]; if (p.length < 4 || p[3] > 0.5) return c; } return 'rgb(0, 0, 0)'; };`;

let browser = null, srv = null, b = null, env = null, home = null, page = null, errs = [], reqs = [], why = '';
const pdir = path.join(ROOT, 'projects', PID);
async function openEditor({ width = 1600, height = 900, theme = 'nebula', fresh = true, at = null } = {}) {
  if (page) await page.close(); page = await browser.newPage(); await page.setViewport({ width, height }); errs = []; reqs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  await page.evaluateOnNewDocument((bridge, pid) => { window.BRIDGE_URL = bridge;
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u);
      if (s === bridge + '/api/lucia' && window.__luInfo) return f(u, o).then((r) => r.json()).then((x) => j({ ...x, ...window.__luInfo }));   // a test may change what the helper offers
      if (!s.startsWith(bridge) || s.startsWith(bridge + '/api/lucia')) return f(u, o);   // only Lucia reaches the helper
      return s.endsWith('/api/projects') ? j([{ id: pid, name: 'Lucia UI test', scene: 'street-pov', modified: '2026-11-20T12:00:00Z' }]) : (o && /PUT|POST/.test(o.method || '')) ? j({ ok: true }) : j({}, 404); }; }, b.base, PID);
  if (fresh) { await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' }); await page.evaluate((t) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': t })) localStorage.setItem(k, v); }, theme); reqs = []; }
  await page.goto(at ? srv.url + at : `${srv.url}/index.html?editor=1&project=${PID}`, { waitUntil: 'domcontentloaded' });   // at: a project's own page (D98)
  await page.waitForFunction(() => window.ED && window.ED.lu && window.NT && window.FW && document.querySelector('#bAssist img') && document.querySelector('#bDraftTop'), { timeout: 40000 }); await sleep(600);
  await page.evaluate(RATIO);
}
const openLucia = async () => { await page.click('#bAssist'); await page.waitForFunction(() => { const w = document.querySelector('#luWin'); return w && getComputedStyle(w).display === 'flex' && !w.querySelector('.st-loading'); }, { timeout: 15000 }); await sleep(150); };
const say = async (text) => { await page.$eval('#luWin textarea', (t, v) => { t.value = v; t.focus(); }, text); await page.keyboard.press('Enter'); };
const answered = (n) => page.waitForFunction((k) => document.querySelectorAll('#luWin .lu-l').length >= k && !document.querySelector('#luWin .lu-send').hidden, { timeout: 20000 }, n);
const lastAnswer = () => page.evaluate(() => { const e = [...document.querySelectorAll('#luWin .lu-l')].pop(); return ({ text: e.querySelector('.lu-tx').textContent, acts: [...e.querySelectorAll('.lu-acts li')].map((l) => [l.className, l.textContent]), changes: [...e.querySelectorAll('.lu-ch li')].map((l) => l.textContent), undo: !!e.querySelector('.lu-undo'), error: (e.querySelector('.st-error') || {}).textContent || null, note: (e.querySelector('.lu-note') || {}).textContent || null }); });
const sceneState = () => page.evaluate(() => ({ hist: window.ED.hist.length, notes: window.NT.list().map((n) => n.id + ':' + n.text).sort(), cuts: window.ED.lu.cutsShown().map((c) => c.t), speed: JSON.stringify(window.speedKeys.get().blocks), keys: JSON.stringify(window.camKeys.list()) }));
const shown = (sel) => page.$eval(sel, (e) => getComputedStyle(e).display !== 'none' && !e.classList.contains('fw-min'));
const box = (sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
const overlap = (p, q) => p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b;
const chipText = () => page.$eval('#luWin .lu-chip', (e) => e.textContent.trim());
const pickME = async (m, e) => { await page.click('#luWin .lu-chip'); await page.click(`#luWin .lu-menu [data-m="${m}"]`); await page.click(`#luWin .lu-menu [data-e="${e}"]`); await sleep(80); };
const card = () => page.evaluate(() => { const d = document.querySelector('dialog.holo-dialog'); return d ? { open: d.open, ...d.holo.state(), values: d.holo.values, side: d.querySelector('.holo-card').dataset.side, focus: document.activeElement.className, flights: d.querySelector('.holo-fly').getAnimations().filter((a) => a.playState === 'running').length,
  srcs: [...d.querySelectorAll('video')].map((v) => v.getAttribute('src')), hidden: [...d.querySelectorAll('.holo-face')].map((f) => f.getAttribute('aria-hidden')) } : null; });

describe('Lucia in the editor', { timeout: 420000 }, () => {   // round 9: under full-suite load it took 288 to 310 s since round 8, alone about 210 to 255 s
  before(async () => {
    let launchBrowser; try { ({ launchBrowser } = await import('../browser.mjs')); browser = await launchBrowser(); } catch (e) { why = 'no Chrome: ' + e.message; return; }
    fs.mkdirSync(pdir, { recursive: true }); fs.writeFileSync(path.join(pdir, 'project.json'), JSON.stringify({ v: 1, id: PID, name: 'Lucia UI test', scene: 'street-pov', created: new Date().toISOString() }));
    srv = await staticServer(); home = fs.mkdtempSync(path.join(os.tmpdir(), 'lucia-ui-'));
    env = { LUCIA_CLAUDE: FAKE, LUCIA_HOME: home, LUCIA_OP_MS: '6000', LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off', ALLOW_ORIGINS: srv.url }; b = await startBridge(env);
    await openEditor();
  });
  after(async () => { if (browser) await browser.close(); if (b) await b.stop(); if (srv) await srv.close(); fs.rmSync(pdir, { recursive: true, force: true }); if (home) fs.rmSync(home, { recursive: true, force: true }); });

  test('the button shows her avatar; her code loads only on the first click (AK31, AK36)', async (t) => { if (why) return t.skip(why);
    assert.equal(await page.$eval('#bAssist', (e) => e.textContent.trim()), 'Lucia');
    assert.match(await page.$eval('#bAssist img', (e) => e.getAttribute('src') + ' ' + e.getAttribute('srcset')), /brand\/lucia-si_32\.png \S*brand\/lucia-si_48\.png 2x/);
    assert.ok(!reqs.some((u) => /lucia-ui\.js/.test(u)), 'no Lucia code at the start'); assert.ok(!reqs.some((u) => /\/api\/lucia/.test(u)), 'and no call to her routes');
    assert.deepEqual(reqs.filter((u) => /lucia/i.test(u.split(PID).join(''))).map((u) => u.replace(srv.url + '/', '')), ['brand/lucia-si_32.png'], 'at the start only her avatar (1x screen)');
    assert.equal(await page.$('#luWin'), null); const n0 = reqs.length;
    await openLucia();
    const mods = reqs.slice(n0).filter((u) => /\.m?js(\?|$)/.test(u)).map((u) => u.replace(srv.url + '/', '').replace(/\?.*/, ''));
    assert.deepEqual(mods, ['lucia-ui.js', 'lucia-ops.js'], 'the click loads her window and her scene ops (round 6: split for room); windows-ui.js and state-ui.js are the ones already loaded');
    assert.ok(reqs.slice(n0).some((u) => u.startsWith(b.base + '/api/lucia')), 'and only then she talks to the helper');
    await page.click('#luWin .lu-x'); await sleep(100); assert.equal(await shown('#luWin'), false); await page.click('#bAssist'); await sleep(200); assert.equal(await shown('#luWin'), true);
    assert.equal(reqs.filter((u) => /lucia-ui\.js/.test(u)).length, 1, 'loaded once');
    assert.ok(await page.$eval('#luWin .lu-log', (e) => !!e.querySelector('.st-empty')), 'the empty state');
    assert.ok(!reqs.some((u) => /lucia-card|brand\/idle|brand\/vio_/.test(u)), 'her card and its clips are not loaded with her window (AK38)'); assert.deepEqual(errs, []); });

  test('one floating window: the helpers on the left, the chat on the right, kept clear of Generate (AK31)', async (t) => { if (why) return t.skip(why);
    const w = await box('#luWin'); assert.ok(Math.abs(w.w - 760) <= 2 && Math.abs(w.h - 560) <= 2, 'about 760 x 560: ' + JSON.stringify(w)); assert.ok(w.x >= 0 && w.y >= 0 && w.r <= 1600 && w.b <= 900);
    assert.ok(!overlap(w, await box('#bDraftTop')), 'Generate stays free');
    const items = await page.$$eval('#luWin .lu-side [data-k]', (l) => l.map((b) => b.dataset.k)); assert.deepEqual(items, ['review', 'write', 'preview', 'pacing', 'tour', 'frames', 'history']);
    await page.click('#luWin [data-k="pacing"]'); await sleep(200); assert.equal(await shown('#apanel'), true); assert.match(await page.$eval('#apanel .ph b', (e) => e.textContent), /Pacing/);
    const [za, zl] = await page.evaluate(() => ['#apanel', '#luWin'].map((s) => +getComputedStyle(document.querySelector(s)).zIndex)); assert.ok(za > zl, 'the result panel comes to the front');
    await page.click('#apanel .hx2'); await sleep(100); assert.equal(await shown('#luWin'), false, 'D36: the click in the result panel closed her window'); await page.click('#bAssist'); await sleep(150);
    assert.equal(await page.$$eval('#luWin > .fw-grip', (g) => g.length), 1, 'a grip to size it');
    await page.click('#luWin .lu-min'); await sleep(150); assert.equal(await shown('#luWin'), false); assert.equal(await page.$eval('.fw-bubble img', (i) => new URL(i.src).pathname), '/brand/lucia-si_48.png');
    await page.click('.fw-bubble'); await sleep(150); assert.equal(await shown('#luWin'), true);
    await page.click('#luWin .lu-head b'); await page.keyboard.press('Escape'); await sleep(150); assert.equal(await shown('#luWin'), false, 'Esc closes it');
    await page.click('#bAssist'); await sleep(150); assert.equal(await shown('#luWin'), true);
    await page.$eval('#luWin textarea', (x) => { x.value = 'kept'; x.focus(); }); await page.keyboard.press('Escape'); await sleep(150); assert.equal(await shown('#luWin'), false, 'Esc in the chat field closes it too');
    await page.click('#bAssist'); await sleep(150); assert.equal(await shown('#luWin'), true); assert.equal(await page.$eval('#luWin textarea', (x) => x.value), 'kept', 'the text is still there'); await page.$eval('#luWin textarea', (x) => { x.value = ''; });
    assert.deepEqual(errs, []); });

  test('the chat streams, shows what she does, and keeps the conversation (AK32)', async (t) => { if (why) return t.skip(why);
    await page.evaluate(() => { window.__tx = 0; new MutationObserver((rs) => { for (const r of rs) if (r.target.classList && r.target.classList.contains('lu-tx')) window.__tx++; }).observe(document.querySelector('#luWin .lu-log'), { childList: true, subtree: true }); });
    await say('hello'); await answered(1);
    assert.ok(await page.evaluate(() => window.__tx) >= 4, 'the answer arrives in pieces: ' + (await page.evaluate(() => window.__tx)) + ' updates');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#luWin .lu-u .lu-b')].pop().textContent), 'hello'); const a = await lastAnswer(); assert.equal(a.text, 'Hello from Lucia.'); assert.equal(a.error, null);
    await page.$eval('#luWin textarea', (x) => { x.value = 'first'; x.focus(); }); await page.keyboard.down('Shift'); await page.keyboard.press('Enter'); await page.keyboard.up('Shift');
    assert.equal(await page.$$eval('#luWin .lu-u', (l) => l.length), 1, 'Shift+Enter does not send'); await page.$eval('#luWin textarea', (x) => { x.value = ''; });
    // typing in her field fires no editor shortcut (K would set a key, N open a note, Space play)
    const k0 = await page.evaluate(() => JSON.stringify(window.camKeys.list())); await page.focus('#luWin textarea'); await page.keyboard.type('kn c'); await sleep(150);
    assert.deepEqual([await page.$eval('#luWin textarea', (x) => x.value), await page.evaluate(() => JSON.stringify(window.camKeys.list())) === k0, await shown('#npop'), await page.evaluate(() => window.ED.S.playing)], ['kn c', true, false, false]);
    await page.$eval('#luWin textarea', (x) => { x.value = ''; });
    const h = await b.api(`/api/lucia/${PID}/history`); assert.deepEqual(h.json.messages.map((m) => m.role), ['user', 'lucia']);
    assert.equal(await chipText(), 'Sonnet · medium', 'the default');
    await pickME('opus', 'high'); await say('hello'); await answered(2); const hh = (await b.api(`/api/lucia/${PID}/history`)).json; assert.deepEqual([hh.model, hh.effort, hh.messages.at(-2).effort], ['opus', 'high', 'high']); await pickME('sonnet', 'medium'); });

  test('the chip: model and effort by keyboard, only the levels the model takes, kept per project (AK40)', async (t) => { if (why) return t.skip(why);
    const act = () => page.evaluate(() => { const a = document.activeElement; return a.dataset.m || a.dataset.e || a.className; }), open = () => page.$eval('#luWin .lu-menu', (m) => !m.hidden);
    await page.focus('#luWin .lu-chip'); await page.keyboard.press('Enter'); await sleep(100); assert.equal(await open(), true); assert.equal(await act(), 'sonnet', 'the menu opens on the chosen model');
    assert.deepEqual(await page.$$eval('#luWin .lu-menu [role=menuitemradio]', (l) => l.map((x) => (x.dataset.m || x.dataset.e) + ':' + x.getAttribute('aria-checked'))), ['sonnet:true', 'opus:false', 'low:false', 'medium:true', 'high:false', 'xhigh:false', 'max:false']);
    await page.keyboard.press('ArrowDown'); assert.equal(await act(), 'opus'); await page.keyboard.press('Enter'); await sleep(100); assert.equal(await chipText(), 'Opus · medium'); assert.equal(await open(), true, 'a model keeps the menu open for the effort');
    for (let i = 0; i < 9 && (await act()) !== 'xhigh'; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(100);
    assert.deepEqual([await chipText(), await open(), await act()], ['Opus · xhigh', false, 'lu-chip'], 'an effort closes it, the focus goes back to the chip');
    await page.keyboard.press('ArrowDown'); await sleep(80); assert.equal(await open(), true, 'Arrow down on the chip opens it'); await page.keyboard.press('End'); assert.equal(await act(), 'max'); await page.keyboard.press('Home'); assert.equal(await act(), 'sonnet'); await page.keyboard.press('ArrowUp'); assert.equal(await act(), 'max', 'wraps');
    await page.keyboard.press('Escape'); await sleep(100); assert.deepEqual([await open(), await shown('#luWin'), await act()], [false, true, 'lu-chip'], 'Esc closes the menu, not her window');
    await page.click('#luWin .lu-chip'); await sleep(80); await page.mouse.click(5, 450); await sleep(80); assert.equal(await open(), false, 'a click elsewhere closes it');
    assert.equal(await shown('#luWin'), false, 'D36: and her window too'); await page.click('#bAssist'); await sleep(200);
    const n = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('hello'); await answered(n + 1); assert.equal((await b.api(`/api/lucia/${PID}/history`)).json.messages.at(-2).effort, 'xhigh', 'the turn ran at xhigh');
    // kept per project across a reload; and the menu offers only what the helper says the model takes
    await openEditor({ fresh: false }); await page.evaluate(() => { window.__luInfo = { efforts: { sonnet: ['low', 'medium', 'high'], opus: ['low', 'medium', 'high', 'xhigh', 'max'] } }; }); await openLucia();
    assert.equal(await chipText(), 'Opus · xhigh', 'kept for this project'); assert.equal(await page.evaluate((k) => localStorage.getItem(k), 's3dbe-lucia-me-' + PID), 'opus xhigh');
    await page.click('#luWin .lu-chip'); await page.click('#luWin [data-m="sonnet"]'); await sleep(80);
    assert.deepEqual(await page.$$eval('#luWin .lu-menu [data-e]', (l) => l.map((x) => x.dataset.e)), ['low', 'medium', 'high'], 'Sonnet here takes three levels'); assert.equal(await chipText(), 'Sonnet · medium', 'xhigh is not one of them: back to medium');
    await page.keyboard.press('Escape'); await page.evaluate(() => { delete window.__luInfo; }); assert.deepEqual(errs, []); });

  test('Compact: held 2 s by mouse, finger or keys; let go earlier and nothing happens; a boundary line; Context n % (AK41)', async (t) => { if (why) return t.skip(why);
    const lines = () => page.$$eval('#luWin .lu-bd', (l) => l.map((x) => x.textContent)), bubbles = () => page.$$eval('#luWin .lu-u', (l) => l.length), ctx = () => page.$eval('#luWin .lu-ctx', (e) => e.textContent);
    const compacted = (k) => page.waitForFunction((n) => { const l = document.querySelectorAll('#luWin .lu-bd'); return l.length >= n && !/Compacting/.test(l[l.length - 1].textContent) && !document.querySelector('#luWin .lu-send').hidden; }, { timeout: 30000 }, k);
    // D116: under the full test load the page took the press late, so 2.2 s of the test's clock were less than its 2 s hold; wait until it fired
    const heldUntilFired = async () => { await page.waitForFunction(() => document.querySelector('#luWin .lu-cmp').classList.contains('holding'), { timeout: 15000 }); await page.waitForFunction(() => !document.querySelector('#luWin .lu-cmp').classList.contains('holding'), { timeout: 15000 }); };
    { const n = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('hello'); await answered(n + 1); } assert.equal(await ctx(), 'Context 6 %', '12,503 of 200,000 tokens');
    const c = await box('#luWin .lu-cmp'), mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 }, l0 = (await lines()).length, u0 = await bubbles(), h0 = (await b.api(`/api/lucia/${PID}/history`)).json.messages.length;
    await page.mouse.move(mid.x, mid.y); await page.mouse.down(); await sleep(300);
    assert.deepEqual(await page.$eval('#luWin .lu-cmp', (e) => [e.classList.contains('holding'), e.textContent.trim(), getComputedStyle(e.querySelector('.lu-ring .f')).transitionDuration]), [true, 'Hold …', '2s'], 'the ring fills while held');
    await sleep(1000); await page.mouse.up(); await sleep(1500);
    assert.deepEqual([(await lines()).length, (await b.api(`/api/lucia/${PID}/history`)).json.messages.length], [l0, h0], 'released after 1.3 s: nothing'); assert.equal(await page.$eval('#luWin .lu-cmp', (e) => e.textContent.trim()), 'Compact');
    await page.mouse.down(); await heldUntilFired(); await page.mouse.up(); await compacted(l0 + 1);
    assert.equal((await lines()).at(-1), 'Conversation compacted · 4.3k → 1.1k tokens'); assert.equal(await bubbles(), u0, 'no bubble of the user, the line says it'); assert.equal(await ctx(), 'Context <1 %', 'the summary is all that is left');
    const hm = (await b.api(`/api/lucia/${PID}/history`)).json.messages.slice(-2); assert.deepEqual([hm[0].text, hm[0].compact, hm[1].compact.post], ['/compact', true, 1079]);
    await page.focus('#luWin .lu-cmp'); await page.keyboard.down('Space'); await heldUntilFired(); await page.keyboard.up('Space'); await compacted(l0 + 2); assert.equal((await lines()).length, l0 + 2, 'Space held 2 s');
    await page.focus('#luWin .lu-cmp'); await page.keyboard.down('Enter'); await sleep(900); await page.keyboard.up('Enter'); await sleep(1500); assert.equal((await lines()).length, l0 + 2, 'Enter let go early: nothing');
    await page.touchscreen.touchStart(mid.x, mid.y); await heldUntilFired(); await page.touchscreen.touchEnd(); await compacted(l0 + 3); assert.equal((await lines()).length, l0 + 3, 'a finger held 2 s');
    // locked while she answers
    const n = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('slow'); await page.waitForFunction(() => /Thinking/.test(([...document.querySelectorAll('#luWin .lu-l .lu-tx')].pop() || {}).textContent || ''), { timeout: 15000 });
    assert.equal(await page.$eval('#luWin .lu-cmp', (e) => e.disabled), true, 'locked while she answers'); await page.click('#luWin .lu-stop'); await answered(n + 1); assert.equal(await page.$eval('#luWin .lu-cmp', (e) => e.disabled), false);
    // a typed /compact does the same; after a reload the lines and the context are still there
    await say('/compact'); await compacted(l0 + 4); assert.equal(await bubbles(), u0 + 1, 'only the "slow" bubble is new');
    const before = await lines(); await openEditor({ fresh: false }); await openLucia(); assert.deepEqual(await lines(), before, 'the lines come back from the history'); assert.equal(await ctx(), 'Context <1 %');
    assert.deepEqual(errs, []); });

  test('her changes are made with the editor\'s functions, as one undo step with an Undo in the chat (AK34)', async (t) => { if (why) return t.skip(why);
    const s0 = await sceneState(), n0 = await page.$$eval('#luWin .lu-l', (l) => l.length);
    await say(['call add_note {"lane":"camera","a":3.2,"b":4,"text":"Too wide here"}', 'call add_cut {"at":5}', 'call set_speed {"a":6,"b":8,"speed":0.5}', 'call change_camera {"a":1,"b":2.5,"dolly":1.5}', 'call get_scene {}'].join('\n')); await answered(n0 + 1);
    const a = await lastAnswer(), s1 = await sceneState();
    assert.deepEqual(a.changes, ['Lucia adds a note at 3.2 s (Camera fixes)', 'Lucia adds a cut at 5 s', 'Lucia sets slow motion ×0.5 6–8 s', 'Lucia changes the camera 1–2.5 s (dolly in 1.5 m)']); assert.ok(a.undo, 'with an Undo');
    // with Fit 30 s on, the slow motion after it makes the rest play faster: the cut made at 5 s plays at 4.99 s afterwards
    const cutAt = await page.evaluate(() => { const c = window.ED.lu.cutsShown().map((x) => Math.round(window.ED.P.playOf(x.t) * 100) / 100); return c.find((x) => Math.abs(x - 5) < 0.1); });
    assert.ok(cutAt != null, 'a cut near 5 s');
    assert.deepEqual(a.acts.map((x) => x[0]), ['ok', 'ok', 'ok', 'ok', 'ok']); assert.match(a.acts[0][1], /Lucia adds a note at 3\.2 s/); assert.match(a.acts[4][1], /Lucia reads the scene/);
    assert.equal(s1.hist, s0.hist + 1, 'one undo step for the whole answer'); assert.equal(s1.notes.length, s0.notes.length + 1); assert.equal(s1.cuts.length, s0.cuts.length + 1); assert.notEqual(s1.speed, s0.speed); assert.notEqual(s1.keys, s0.keys);
    assert.match(a.text, /"editorOpen":true/, 'get_scene asked the open editor'); assert.ok(a.text.includes(`"cuts":[${cutAt}]`), 'and saw the new cut');
    assert.match(a.text, /"speed":\[[^\]]*\{"a":6,"b":8,"speed":0\.5\}/, 'and the slow motion'); assert.match(a.text, /"cameraKeys":\[\{"at":1\.0\d\}/, 'and the new camera keys');
    assert.ok(await page.evaluate(() => window.NT.list().some((n) => n.by === 'lucia' && n.text === 'Too wide here')));
    await page.evaluate(() => [...document.querySelectorAll('#luWin .lu-l')].pop().querySelector('.lu-undo').click()); await sleep(300); const s2 = await sceneState();
    assert.deepEqual([s2.notes, s2.cuts, s2.speed, s2.keys], [s0.notes, s0.cuts, s0.speed, s0.keys], 'Undo takes the whole answer back'); assert.equal(s2.hist, s0.hist);
    assert.equal(await page.evaluate(() => { const u = [...document.querySelectorAll('#luWin .lu-l')].pop().querySelector('.lu-undo'); return [u.disabled, u.textContent].join(); }), 'true,Undone');
    await page.evaluate(() => window.ED.redo()); await sleep(200); const s3 = await sceneState(); assert.deepEqual([s3.notes, s3.cuts, s3.speed, s3.keys], [s1.notes, s1.cuts, s1.speed, s1.keys], 'and Redo brings it back');
    await page.evaluate(() => window.ED.undo()); await sleep(200);
    // Ctrl+Z in the editor undoes an answer the same way
    await say('call add_note {"lane":"prompt","a":1,"b":2,"text":"She runs"}\ncall delete_cut {"at":5}\ncall add_cut {"at":7.01}'); await answered(n0 + 2);
    const s4 = await sceneState(); assert.equal(s4.hist, s0.hist + 1); assert.equal(s4.notes.length, s0.notes.length + 1);
    assert.ok((await lastAnswer()).changes.includes('Lucia adds a cut at 7 s'), 'the list names where the cut went (on a frame), not what she asked for');
    assert.match((await lastAnswer()).text, /ERROR There is no cut near 5 s/, 'a change that cannot be made comes back to her in words');
    await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.down('Control'); await page.keyboard.press('KeyZ'); await page.keyboard.up('Control'); await sleep(300);
    const s5 = await sceneState(); assert.deepEqual([s5.notes, s5.cuts], [s0.notes, s0.cuts], 'Ctrl+Z took the whole answer back');
    assert.deepEqual(errs, []); });

  test('a hand edit while she answers closes her undo step; her later changes get their own Undo (AK34)', async (t) => { if (why) return t.skip(why);
    const s0 = await sceneState(), n0 = await page.$$eval('#luWin .lu-l', (l) => l.length);
    await say('call add_cut {"at":4}\nwait 2500\ncall add_cut {"at":9}'); await page.waitForFunction((k) => window.ED.lu.cutsShown().length > k, { timeout: 15000 }, s0.cuts.length);
    await page.evaluate(() => document.querySelector('#bSlow').click());   // by hand, while her answer still runs: slow motion at the playhead
    await answered(n0 + 1); const s1 = await sceneState(), a = await lastAnswer();
    assert.equal(s1.cuts.length, s0.cuts.length + 2); assert.notEqual(s1.speed, s0.speed); assert.equal(s1.hist, s0.hist + 3, 'her first part, the hand edit, her second part: three steps');
    const blocks = await page.evaluate(() => [...[...document.querySelectorAll('#luWin .lu-l')].pop().querySelectorAll('.lu-ch')].map((c) => [c.querySelector('b').textContent, c.querySelectorAll('li').length, !!c.querySelector('.lu-undo')]));
    assert.deepEqual(blocks, [['One change', 1, true], ['One change after your own edit', 1, true]], 'two lists, each with its own Undo'); assert.equal(a.changes.length, 2);
    const undoBtn = (i) => page.evaluate((k) => { const u = [...document.querySelectorAll('#luWin .lu-l')].pop().querySelectorAll('.lu-undo')[k]; u.click(); return [u.disabled, u.textContent].join(); }, i);
    assert.equal(await undoBtn(1), 'true,Undone', 'her part after the hand edit is undone alone'); await sleep(200); const s2 = await sceneState();
    assert.equal(s2.cuts.length, s0.cuts.length + 1); assert.equal(s2.speed, s1.speed, 'the hand edit stays'); assert.equal(s2.hist, s0.hist + 2);
    assert.equal(await undoBtn(0), 'false,Undo', 'her first part waits: the hand edit came after it'); await sleep(200); assert.equal((await sceneState()).cuts.length, s0.cuts.length + 1);
    await page.evaluate(() => window.ED.undo()); await sleep(200); const s3 = await sceneState(); assert.equal(s3.speed, s0.speed, 'Ctrl+Z takes the hand edit back'); assert.equal(s3.cuts.length, s0.cuts.length + 1);
    assert.equal(await undoBtn(0), 'true,Undone', 'now her first part can go too'); await sleep(200); const s4 = await sceneState();
    assert.deepEqual([s4.cuts, s4.speed, s4.keys, s4.notes], [s0.cuts, s0.speed, s0.keys, s0.notes]); assert.equal(s4.hist, s0.hist);
    assert.deepEqual(errs, []); });

  test('Stop, the signed-out message, New chat, and the conversation after a reload (AK32)', async (t) => { if (why) return t.skip(why);
    const n0 = await page.$$eval('#luWin .lu-l', (l) => l.length);
    await say('slow'); await page.waitForFunction(() => /Thinking/.test(([...document.querySelectorAll('#luWin .lu-l .lu-tx')].pop() || {}).textContent || ''), { timeout: 15000 });
    assert.equal(await page.$eval('#luWin .lu-stop', (s) => s.hidden), false); await page.click('#luWin .lu-stop'); await answered(n0 + 1); assert.equal((await lastAnswer()).note, 'Stopped.');
    await say('auth'); await answered(n0 + 2); const a = await lastAnswer(); assert.equal(a.error, SIGNED_OUT); assert.equal(a.text, '');
    assert.equal(SIGNED_OUT, 'Claude Code is not signed in on this computer. Open a terminal, type claude, then /login.');
    const before = await page.$$eval('#luWin .lu-m', (l) => l.length);
    await openEditor({ fresh: false }); await openLucia();
    assert.equal(await page.$$eval('#luWin .lu-m', (l) => l.length), before, 'the same conversation after a reload'); assert.match(await page.$eval('#luWin .lu-log', (e) => e.textContent), /Hello from Lucia\./);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#luWin .lu-l')].pop().querySelector('.st-error').textContent), SIGNED_OUT);
    await page.click('#luWin .lu-new'); await sleep(300); assert.ok(await page.$eval('#luWin .lu-log', (e) => !!e.querySelector('.st-empty') && !e.querySelector('.lu-m')));
    assert.deepEqual((await b.api(`/api/lucia/${PID}/history`)).json.messages, []); assert.deepEqual(errs, []); });

  test('the helper restarts: the open chat goes on and the conversation is still there (AK32)', async (t) => { if (why) return t.skip(why);
    const n0 = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('hello'); await answered(n0 + 1);
    const port = b.port; await b.stop(); b = null; await sleep(500); b = await startBridge(env, { port });   // same port, same Lucia folder; its events count from 1 again
    await sleep(3500);   // the page's stream comes back on its own (retry 2 s)
    await say('hello'); await answered(n0 + 2); assert.equal((await lastAnswer()).text, 'Hello from Lucia.', 'the answer of the new helper reaches the page');
    assert.deepEqual((await b.api(`/api/lucia/${PID}/history`)).json.messages.map((m) => m.role), ['user', 'lucia', 'user', 'lucia'], 'one conversation across the restart');
    assert.deepEqual(errs, []); });

  test('D36: a click outside closes every floating window, hers too; her answer runs on and shows when she opens again; a drag from inside and a dropdown do not; Esc still does (AK49)', async (t) => { if (why) return t.skip(why);
    // round 3 (D25) kept the windows open on a click in the work area; Christian's round 5 choice is the opposite
    const tap = (sel) => page.$eval(sel, (e) => e.click());
    for (let i = 0; i < 6 && (await page.evaluate(() => window.FW.windows().some((w) => w.open))); i++) { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Escape'); await sleep(120); }
    // a spot in the 3D views that no window covers (looked for again whenever windows open)
    const free = () => page.evaluate(() => { const v = document.querySelector('#views').getBoundingClientRect();
      for (let y = v.top + 20; y < v.bottom - 10; y += 15) for (let x = v.left + 20; x < v.right - 10; x += 15) { const e = document.elementFromPoint(x, y); if (e && e.closest('#views') && !e.closest('.fw, .pop, .vbar, .vhd, button, input, select')) return { x, y, el: e.tagName + (e.id ? '#' + e.id : '') }; } return null; });
    let spot = await free(); assert.ok(spot, 'a free spot in the work area');
    // her answer goes on while her window is closed by a click outside; opened again, the answer is there
    await tap('#bAssist'); await sleep(200); assert.equal(await shown('#luWin'), true);
    const n0 = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('call get_scene {}\nwait 2500\ncall get_scene {}');
    await page.waitForFunction(() => !document.querySelector('#luWin .lu-stop').hidden, { timeout: 15000 }); spot = await free();
    await page.mouse.click(spot.x, spot.y); await sleep(200); assert.equal(await shown('#luWin'), false, 'a click in the work area closes her window (' + spot.el + ')');
    assert.equal((await b.api(`/api/lucia/${PID}`)).json.running, true, 'her turn still runs');
    await answered(n0 + 1); await tap('#bAssist'); await sleep(200); assert.equal(await shown('#luWin'), true);
    const a = await lastAnswer(); assert.match(a.text, /^Tool results:/, 'her answer arrived while the window was closed'); assert.equal(a.acts.length, 2);
    // every window open at once (opened by their own buttons, no pointer), one click in the work area closes them all
    await page.evaluate(() => window.ED.toggleHelp(true)); await tap('#luWin [data-k="pacing"]'); await tap('#bNote'); await tap('#tnGear'); await tap('#ddSpeed'); await tap('#bMoves'); await sleep(400);
    const all = ['help', 'assist', 'note', 'tein-settings', 'speed', 'moves', 'lucia'];
    assert.deepEqual(await page.evaluate(() => window.FW.windows().filter((w) => w.open).map((w) => w.key).sort()), [...all].sort(), 'all open');
    spot = await free(); assert.ok(spot, 'a spot no window covers'); await page.mouse.click(spot.x, spot.y); await sleep(250);
    assert.deepEqual(await page.evaluate(() => window.FW.windows().filter((w) => w.open).map((w) => w.key)), [], 'one click outside closed every window');
    assert.equal(await page.$eval('#spPop', (e) => e.classList.contains('open')), false, 'Speed / timing too');
    // a click inside another window closes the first one, the clicked one stays
    await page.evaluate(() => window.ED.toggleHelp(true)); await tap('#ddSpeed'); await sleep(200);
    const inHelp = await page.evaluate(() => { const r = document.querySelector('#help').getBoundingClientRect(); for (let y = r.top + 50; y < r.bottom - 8; y += 12) for (let x = r.left + 8; x < r.right - 8; x += 12) { const e = document.elementFromPoint(x, y); if (e && e.closest('#help') && !e.closest('button, input, a, kbd')) return { x, y }; } return null; });
    await page.mouse.click(inHelp.x, inHelp.y); await sleep(150);
    assert.deepEqual([await shown('#help'), await page.$eval('#spPop', (e) => e.classList.contains('open'))], [true, false], 'a click in the help closes Speed / timing, the help stays');
    // a drag that starts inside and ends outside does not close
    spot = await free(); await page.mouse.move(inHelp.x, inHelp.y); await page.mouse.down(); await page.mouse.move(spot.x, spot.y, { steps: 6 }); await page.mouse.up(); await sleep(150);
    assert.equal(await shown('#help'), true, 'dragged from inside to outside: still open');
    // a window's own button toggles it: the pointer-down there is the button's, so the next click closes it and does not open it again.
    // Round 8: Speed / timing sits further left in the tool row (the camera aids left it), under the centred 800 px help at
    // 1600 px: the help goes to the left edge and narrower first, so the button is free to click (only the test does this)
    await page.$eval('#help', (e) => { e.style.left = '16px'; e.style.right = 'auto'; e.style.width = '520px'; e.style.maxWidth = '520px'; }); await sleep(100);
    assert.equal(await page.evaluate(() => { const r = document.querySelector('#ddSpeed').getBoundingClientRect(); return !!document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2).closest('#ddSpeed'); }), true, 'Speed / timing free to click, the help still open');
    await page.click('#ddSpeed'); await sleep(150); assert.equal(await page.$eval('#spPop', (e) => e.classList.contains('open')), true, 'its button opens it');
    assert.equal(await shown('#help'), false, 'and the click on that button closed the help, which it is outside of');
    await page.click('#bHelp'); await sleep(150); assert.deepEqual([await shown('#help'), await page.$eval('#spPop', (e) => e.classList.contains('open'))], [true, false], 'Help opens the help and closes Speed / timing');
    await page.click('#bHelp'); await sleep(150); assert.equal(await shown('#help'), false, 'a second click on Help closes it (Speed / timing lifts itself over its own button, so the help shows this)');
    // dropdown menus: open beside a window, closed by an outside click as before
    await tap('#ddSpeed'); await sleep(100);
    const viewMenu = () => page.evaluate(() => document.querySelector('#ddView').parentElement.querySelector('.pop').classList.contains('open'));
    await tap('#ddView'); await sleep(150); assert.equal(await viewMenu(), true); assert.equal(await page.$eval('#spPop', (e) => e.classList.contains('open')), true, 'opening a dropdown by its button leaves the window');
    spot = await free(); await page.mouse.click(spot.x, spot.y); await sleep(150); assert.deepEqual([await viewMenu(), await page.$eval('#spPop', (e) => e.classList.contains('open'))], [false, false], 'an outside click closes both');
    // Esc closes the front window, one per press
    await page.evaluate(() => window.ED.toggleHelp(true)); await tap('#ddSpeed'); await sleep(150); await page.evaluate(() => document.activeElement && document.activeElement.blur());
    for (let i = 0; i < 4 && (await page.evaluate(() => window.FW.windows().some((w) => w.open))); i++) { await page.keyboard.press('Escape'); await sleep(120); }
    assert.deepEqual(await page.evaluate(() => window.FW.windows().filter((w) => w.open).map((w) => w.key)), [], 'Esc closed them, one per press');
    assert.deepEqual(errs, []); });

  test('her message field: a grip at its top edge drags it taller, one line up to half her window, by mouse and keys, kept after a reload (AK55)', async (t) => { if (why) return t.skip(why);
    if (!(await shown('#luWin'))) await openLucia();
    assert.deepEqual(await page.$eval('#luWin form.lu-in > .fw-split', (h) => [h.id, h.getAttribute('role'), h.getAttribute('aria-orientation'), h.tabIndex, h.getAttribute('aria-label')]), ['luInSplit', 'separator', 'horizontal', 0, 'Message field height']);
    const ta = () => page.$eval('#luWin textarea', (x) => Math.round(x.getBoundingClientRect().height)), half = () => page.$eval('#luWin', (x) => Math.round(x.clientHeight / 2));
    await page.evaluate(() => { localStorage.removeItem('s3dbe-lucia-in'); document.querySelector('#luInSplit').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }); await sleep(150);
    assert.equal(await ta(), 40, 'one line to start with');
    const grip = async (dy) => { const g = await box('#luInSplit'), x = g.x + g.w / 3, y = g.y + g.h / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy / 2, { steps: 4 }); await page.mouse.move(x, y + dy, { steps: 4 }); await page.mouse.up(); await sleep(150); };
    await grip(-80); assert.ok(Math.abs(await ta() - 120) <= 2, 'dragged up 80 px: ' + (await ta())); assert.equal(await shown('#luWin'), true, 'the drag did not close her window');
    const log = await box('#luWin .lu-log'), inn = await box('#luWin .lu-in'); assert.ok(Math.abs(log.b - inn.y) <= 2, 'the chat above makes room');
    await grip(-2000); assert.equal(await ta(), await half(), 'at most half her window');
    await grip(3000); assert.equal(await ta(), 40, 'at least one line');
    await page.focus('#luInSplit'); await page.keyboard.press('ArrowUp'); await sleep(120); assert.equal(await ta(), 56, 'Arrow up: 16 px taller');
    await page.keyboard.down('Shift'); await page.keyboard.press('ArrowUp'); await page.keyboard.up('Shift'); await sleep(120); assert.equal(await ta(), 120, 'Shift: 64 px');
    await page.keyboard.press('End'); await sleep(120); assert.equal(await ta(), await half()); await page.keyboard.press('Home'); await sleep(120); assert.equal(await ta(), 40);
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await sleep(150); assert.equal(await ta(), 120);
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-lucia-in')), '120', 'kept in the browser');
    // a smaller window keeps it within half
    const w0 = await box('#luWin'); await page.evaluate(() => { const w = document.querySelector('#luWin'); w.style.height = '220px'; }); await sleep(250); assert.equal(await ta(), await half(), 'a smaller window: half of it'); assert.ok((await ta()) < 120);
    await page.evaluate((h) => { document.querySelector('#luWin').style.height = h + 'px'; }, w0.h); await sleep(150);
    await openEditor({ fresh: false }); await openLucia(); assert.equal(await ta(), 120, 'the height survives a reload');
    await page.evaluate(() => { document.querySelector('#luInSplit').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }); await sleep(150); assert.equal(await ta(), 40, 'double click: back to one line');
    assert.deepEqual(errs, []); });

  test('her card: loads on the avatar click, flies out, tilts, turns to Vio, plays clips, flies back; the front shows the scene (AK38, AK39)', async (t) => { if (why) return t.skip(why);
    if (!(await page.$('#luWin')) || !(await shown('#luWin'))) await openLucia();
    assert.ok(!reqs.some((u) => /lucia-card|brand\/idle|brand\/vio_/.test(u)), 'nothing of the card before the click');
    const n0 = reqs.length; await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); let c = await card();
    assert.equal(c.flights, 1, 'it flies out of the avatar'); const got = reqs.slice(n0).map((u) => u.replace(srv.url + '/', '').replace(/\?.*/, ''));
    assert.deepEqual(got.filter((u) => /\.m?js$/.test(u)), ['lucia-card.js'], 'one module, on this click'); assert.ok(got.includes('brand/idle/lucia-si_idle_poster.jpg') && got.includes('brand/vio_wings_192.webp'));
    await sleep(900); c = await card(); assert.deepEqual([c.open, c.back, c.side, c.focus, c.still], [true, false, 'front', 'holo-close', false]);
    assert.match(c.srcs[0], /\/brand\/idle\/lucia-si_\w+\.webm$/, 'her side plays a clip'); assert.equal(c.srcs[1], null, 'Vio\'s side does not, while hidden'); assert.deepEqual(c.hidden, [null, 'true']);
    assert.ok(reqs.slice(n0).some((u) => /brand\/idle\/lucia-si_\w+\.webm/.test(u)) && !reqs.slice(n0).some((u) => /_256|\.mp4/.test(u)), 'full-size WebM only');
    // the numbers are the scene's (AK39)
    const sc = await page.evaluate(() => { const L = window.ED.lu.LEN(); return { shots: String(window.ED.lu.shots().length), cuts: String(window.ED.lu.cutsShown().map((x) => window.ED.P.playOf(x.t)).filter((x) => x > 0.01 && x < L - 0.01).length), notes: String(window.NT.list().length), len: String(Math.round(L * 10) / 10) }; });
    assert.deepEqual(c.values.stats.map((s) => s.value), [sc.shots, sc.cuts, sc.notes, sc.len]);
    assert.deepEqual(await page.$$eval('.holo-dialog .front .hc-knob b', (l) => l.map((x) => x.textContent)), [sc.shots, sc.cuts, sc.notes, sc.len], 'on the card');
    assert.equal(await page.$eval('.holo-dialog .front .hc-mana b', (e) => e.textContent), String(c.values.level)); assert.equal(await page.$$eval('.holo-dialog .hc-level span.on', (l) => l.length), c.values.level);
    // idle clips at random, never the one just played (only Lucia's glance may repeat)
    const seq = await page.evaluate(async () => { const d = document.querySelector('dialog.holo-dialog'), v = d.querySelector('.front video'), out = [d.holo.state().clips[0]]; for (let i = 0; i < 25; i++) { v.dispatchEvent(new Event('ended')); out.push(d.holo.state().clips[0]); } return out; });
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) assert.equal(seq[i], 'lucia-si_break_glance', 'repeated ' + seq[i]); assert.ok(new Set(seq).size >= 4, 'at random: ' + seq.join(' '));
    // tilt and glare follow the pointer
    const st = await box('.holo-dialog .holo-stage'); await page.mouse.move(st.x + st.w / 2, st.y + st.h / 2); await page.mouse.move(st.x + st.w * 0.9, st.y + st.h * 0.1, { steps: 5 }); await sleep(400);
    const v = await page.$eval('.holo-dialog .holo-card', (e) => ({ rx: +e.style.getPropertyValue('--rx'), ry: +e.style.getPropertyValue('--ry'), glare: +e.style.getPropertyValue('--glare') }));
    assert.ok(v.rx > 5 && v.ry > 5 && v.glare > 0.5, 'tilted towards the top right corner and lit: ' + JSON.stringify(v));
    // a click turns it to Vio; her clips play there, Lucia's stop; the arrow keys turn it back
    await page.mouse.click(st.x + st.w / 2, st.y + st.h / 2); await sleep(900); c = await card();
    assert.deepEqual([c.back, c.side, c.turns, c.hidden], [true, 'back', 1, ['true', null]]); assert.equal(c.srcs[0], null); assert.match(c.srcs[1], /\/brand\/idle\/vio_\w+\.webm$/);
    assert.ok(Math.abs(await page.$eval('.holo-dialog .holo-card', (e) => +e.style.getPropertyValue('--turn')) - 180) < 20, 'turned half way round');
    // fork (D122): Vio's five links stand on her side only; a click opens one in a new tab and does not turn the card; her side hidden, they cannot be reached
    const lk = await page.evaluate(() => { const d = document.querySelector('dialog.holo-dialog'); window.__lk = []; d.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a.hc-link'); if (a) { e.preventDefault(); window.__lk.push(a.href); } }, true);   // the test opens no outside page
      return { back: [...d.querySelectorAll('.back a.hc-link')].map((a) => [a.title, a.target, a.rel, new URL(a.href).protocol]), front: d.querySelectorAll('.front a').length, inert: [d.querySelector('.front').inert, d.querySelector('.back').inert], over: d.querySelector('.back').scrollHeight - d.querySelector('.back').clientHeight }; });
    assert.deepEqual(lk.back.map((x) => x[0]), ['Spotify', 'Instagram', 'YouTube', 'TikTok', 'vio-lucia.de']); assert.ok(lk.back.every((x) => x[1] === '_blank' && /noopener/.test(x[2]) && x[3] === 'https:'), JSON.stringify(lk.back));
    assert.deepEqual([lk.front, lk.inert, lk.over], [0, [true, false], 0], "no link on Lucia's side, her side out of reach, nothing of Vio's side cut off");
    let lb = await box('.holo-dialog .back a.hc-link'); await page.mouse.move(lb.x + lb.w / 2, lb.y + lb.h / 2); await sleep(500); lb = await box('.holo-dialog .back a.hc-link'); await page.mouse.click(lb.x + lb.w / 2, lb.y + lb.h / 2); await sleep(900); c = await card();
    assert.deepEqual([await page.evaluate(() => window.__lk), c.back, c.turns], [['https://open.spotify.com/artist/3Stnr0hGK5Oj2JuLXsGaU0'], true, 1], "the link opened and the card stayed on Vio's side");
    await page.mouse.move(5, 5); await page.keyboard.press('ArrowLeft'); await sleep(800); c = await card(); assert.deepEqual([c.back, c.turns], [false, 0], 'Arrow left turns it back');
    assert.deepEqual(await page.evaluate(() => [document.querySelector('.holo-dialog .back').inert, document.activeElement.className]), [true, 'holo-close'], "turned back: Vio's links are out of reach, focus is on Close and not on a hidden link");
    await page.keyboard.press('ArrowRight'); await sleep(800); assert.equal((await card()).back, true, 'Arrow right to Vio');
    // Esc flies it back into the avatar; the focus returns there; her window stays open
    const gone = () => page.waitForFunction(() => !document.querySelector('dialog.holo-dialog'), { timeout: 15000 }).catch(() => {});   // D116 round 2: wait for the fly-back to end, not a fixed 900 ms (under load it was still flying)
    await page.keyboard.press('Escape'); await sleep(150); assert.equal((await card()).flights, 1, 'flying back'); await gone();
    assert.equal(await card(), null, 'gone'); assert.equal(await page.evaluate(() => document.activeElement.className), 'lu-avb'); assert.equal(await shown('#luWin'), true, 'Esc was the card\'s, not her window\'s');
    // the scene changes, the card opened again shows it (AK39); a backdrop click closes it; so does Close
    await page.evaluate(() => window.NT.setList(window.NT.list().concat({ id: 'cardtest', a: 1, b: 2, type: 'camera', text: 'card test', done: false })));
    await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(900); c = await card(); assert.equal(c.values.stats[2].value, String(+sc.notes + 1), 'one note more');
    assert.ok(c.values.done[3], 'and the Notes step is done'); await page.mouse.click(8, 8); await gone(); assert.equal(await card(), null, 'a backdrop click closes it');
    await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(700); await page.click('.holo-dialog .holo-close'); await gone(); assert.equal(await card(), null, 'Close closes it');
    await page.evaluate(() => window.NT.setList(window.NT.list().filter((n) => n.id !== 'cardtest')));
    // reduced motion: no flight, no tilt, no video; the faces simply swap
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); const n1 = reqs.length;
    await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(300); c = await card();
    assert.deepEqual([c.still, c.flights, c.srcs, c.playing], [true, 0, [null, null], [false, false]]); assert.ok(!reqs.slice(n1).some((u) => /\.webm/.test(u)), 'no clip is fetched');
    await page.mouse.move(st.x + st.w * 0.9, st.y + st.h * 0.1, { steps: 3 }); await sleep(300); assert.equal(await page.$eval('.holo-dialog .holo-card', (e) => e.style.getPropertyValue('--rx')), '', 'no tilt');
    await page.mouse.click(st.x + st.w / 2, st.y + st.h / 2); await sleep(100); c = await card(); assert.deepEqual([c.back, c.srcs], [true, [null, null]], 'turned at once, still the poster');
    assert.equal(await page.$eval('.holo-dialog .front', (e) => getComputedStyle(e).visibility), 'hidden');
    await page.keyboard.press('Escape'); await sleep(100); assert.equal(await card(), null, 'closes at once'); await page.emulateMediaFeatures([]);
    assert.deepEqual(errs, []); });

  test('her card: a clip that cannot load gives way to another clip, after three in a row to her picture, never an empty frame (D98)', async (t) => { if (why) return t.skip(why);
    if (!(await page.$('#luWin')) || !(await shown('#luWin'))) await openLucia();
    await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(900);
    const src = () => page.$eval('.holo-dialog .front video', (v) => v.getAttribute('src'));
    const s0 = await src(); assert.match(s0 || '', /\/brand\/idle\/lucia-si_\w+\.webm$/, 'a clip plays');
    await page.$eval('.holo-dialog .front video', (v) => v.dispatchEvent(new Event('error'))); await sleep(100);
    const s1 = await src(); assert.match(s1 || '', /\/brand\/idle\/lucia-si_\w+\.webm$/, 'one failed clip: the next one'); assert.notEqual(s1, s0, 'another clip');
    await page.$eval('.holo-dialog .front video', (v) => { v.dispatchEvent(new Event('error')); v.dispatchEvent(new Event('error')); }); await sleep(100);
    assert.equal(await src(), null, 'three in a row: no clip, the poster shows');
    assert.equal(await page.$eval('.holo-dialog .front video', (v) => new URL(v.poster).pathname), '/brand/idle/lucia-si_idle_poster.jpg');
    await page.click('.holo-dialog .holo-close'); await sleep(900); assert.equal(await card(), null); });

  test('on a project\'s own page (projects/<id>/index.html) her picture, her card and its clips load from the editor root, not from the project folder (D98)', async (t) => { if (why) return t.skip(why);
    const P2 = 'follow-of-the-strato-caster', bad = []; await openEditor({ at: `/projects/${P2}/index.html?editor=1&project=${P2}` });
    page.on('response', (r) => { if (r.status() >= 400 && /brand\//.test(r.url())) bad.push(r.status() + ' ' + r.url()); });
    await openLucia(); assert.ok(await page.$eval('#luWin .lu-av', (i) => i.complete && i.naturalWidth > 0), 'her avatar shows');
    await page.click('#luWin .lu-avb'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(1500);
    const v = await page.$eval('.holo-dialog .front video', (e) => ({ poster: e.poster, src: e.currentSrc, rs: e.readyState }));
    assert.equal(new URL(v.poster).pathname, '/brand/idle/lucia-si_idle_poster.jpg'); assert.match(new URL(v.src).pathname, /^\/brand\/idle\/lucia-si_\w+\.webm$/); assert.ok(v.rs >= 2, 'the clip plays');
    assert.ok(await page.$eval('.holo-dialog .hc-edition.gem', (i) => i.complete && i.naturalWidth > 0), 'Vio\'s eye gem shows');
    assert.deepEqual(bad, [], 'nothing from brand/ is missing');
    await page.click('.holo-dialog .holo-close'); await sleep(900); await openEditor(); });

  test('reads in all five themes at 1280 px and keeps clear of Generate (AK37)', async (t) => { if (why) return t.skip(why);
    for (const theme of THEMES.map((x) => x.id || x)) { await openEditor({ width: 1280, height: 720, theme }); await openLucia();
      { const n = await page.$$eval('#luWin .lu-l', (l) => l.length); await say('call add_note {"lane":"camera","a":2,"b":3,"text":"Theme check"}'); await answered(n + 1); }   // live: activity line, change list, Undo
      const w = await box('#luWin'); assert.ok(w.x >= 0 && w.y >= 0 && w.r <= 1280 && w.b <= 720, theme + ' inside the viewport'); assert.ok(!overlap(w, await box('#bDraftTop')), theme + ': Generate stays free');
      const m = await page.evaluate(() => { const q = (s) => document.querySelector('#luWin ' + s), txt = (s) => { const e = q(s); return window.__ratio(getComputedStyle(e).color, window.__bg(e)); }, edge = (s, side = 'Top') => { const e = q(s); return window.__ratio(getComputedStyle(e)['border' + side + 'Color'], window.__bg(e.parentElement)); };
        return { title: txt('.lu-head b'), sub: txt('.lu-sub'), helper: txt('.lu-side button span'), cap: txt('.lu-cap'), user: txt('.lu-u .lu-b'), answer: txt('.lu-l .lu-tx'), field: txt('textarea'), send: txt('.lu-send'), chip: txt('.lu-chip'), newBtn: txt('.lu-new'),
          activity: txt('.lu-l:last-child .lu-acts li'), change: txt('.lu-l:last-child .lu-ch li'), changeHead: txt('.lu-l:last-child .lu-ch b'), undo: txt('.lu-l:last-child .lu-undo'), compact: txt('.lu-cmp'), context: txt('.lu-ctx'),
          fieldFill: (() => { const p = (s) => String(s).match(/rgba?\(([^)]+)\)/)[1].split(/[ ,/]+/).filter(Boolean).map(Number), a = p(getComputedStyle(q('.lu-in')).backgroundColor), b = p(window.__bg(q('.lu-in').parentElement)), al = a.length > 3 ? a[3] : 1; return window.__ratio(getComputedStyle(q('textarea')).backgroundColor, 'rgb(' + [0, 1, 2].map((k) => a[k] * al + b[k] * (1 - al)).join(',') + ')'); })(),   // her strip is translucent: composite it btnEdge: edge('.lu-new'), chipEdge: edge('.lu-chip'), compactEdge: edge('.lu-cmp'), undoEdge: edge('.lu-l:last-child .lu-undo'), winEdge: window.__ratio(getComputedStyle(q('.lu-head').parentElement).borderTopColor, window.__bg(document.querySelector('#tl'))),
          xEdge: window.__ratio(getComputedStyle(q('.lu-x')).backgroundColor, window.__bg(q('.lu-head'))), xGlyphEdge: window.__ratio(getComputedStyle(q('.lu-x')).color, getComputedStyle(q('.lu-x')).backgroundColor), gripEdge: window.__ratio(getComputedStyle(q('#luInSplit'), '::before').backgroundColor, window.__bg(q('.lu-in'))) }; });
      assert.ok(await page.$eval('#luWin .lu-x', (x) => x.getBoundingClientRect().width >= 24 && x.getBoundingClientRect().height >= 24 && x.tabIndex === 0), theme + ': her X at least 24 px, focusable');
      // the menu's chosen items and the boundary line (D29, D30)
      await page.click('#luWin .lu-chip'); await sleep(80);
      Object.assign(m, await page.evaluate(() => { const q = (s) => document.querySelector('#luWin ' + s), txt = (s) => window.__ratio(getComputedStyle(q(s)).color, window.__bg(q(s))); return { menuOn: txt('.lu-menu [aria-checked=true]'), menuOff: txt('.lu-menu [aria-checked=false]'), menuCap: txt('.lu-menu .lu-cap'), menuEdge: window.__ratio(getComputedStyle(q('.lu-menu')).borderTopColor, window.__bg(q('.lu-log'))) }; }));
      await page.keyboard.press('Escape'); await page.evaluate(() => { const d = document.createElement('div'); d.className = 'lu-bd'; d.innerHTML = '<span>Conversation compacted · 4.3k → 1.1k tokens</span>'; document.querySelector('#luWin .lu-log').appendChild(d); });
      m.boundary = await page.evaluate(() => { const e = document.querySelector('#luWin .lu-bd'); return window.__ratio(getComputedStyle(e).color, window.__bg(e)); });
      for (const [k, v] of Object.entries(m)) assert.ok(v >= (k === 'fieldFill' ? 1.15 : /Edge$/.test(k) ? 3 : 4.5), `${theme}: ${k} ${v.toFixed(2)}`);   // round 7 (D52): her field is told by its fill against its strip (Resolve), not by a 3:1 edge
      // her card keeps its own palette, but Close and its focus ring stand out 3:1 from what is around them (sampled from a screenshot)
      await page.focus('#luWin .lu-avb'); await page.keyboard.press('Enter'); await page.waitForSelector('dialog.holo-dialog[open]'); await sleep(1000);
      const shot = await page.screenshot({ encoding: 'base64' });
      const k = await page.evaluate(async (b64) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
        const sx = img.width / innerWidth, px = (x, y) => { const d = g.getImageData(Math.round(x * sx), Math.round(y * sx), 1, 1).data; return `rgb(${d[0]}, ${d[1]}, ${d[2]})`; };
        const btn = document.querySelector('.holo-dialog .holo-close'), r = btn.getBoundingClientRect(), cs = getComputedStyle(btn), ring = (o) => { const a = []; for (let i = 0; i <= 8; i++) { const x = r.left - o + ((r.width + 2 * o) * i) / 8; a.push(px(x, r.top - o), px(x, r.bottom + o)); } a.push(px(r.left - o, r.top + r.height / 2), px(r.right + o, r.top + r.height / 2)); return a; };
        const fill = cs.backgroundColor, edgeC = window.__over(cs.borderTopColor, fill), shadow = (cs.boxShadow.match(/rgba?\([^)]+\)/) || ['rgb(0, 0, 0)'])[0], outer = ring(12);
        const worst = (f) => Math.min(...outer.map(f));
        return { focused: btn.matches(':focus-visible'), outline: cs.outlineColor + ' ' + cs.outlineWidth + ' ' + cs.outlineStyle, closeText: window.__ratio(cs.color, fill), closeEdge: worst((o) => Math.max(window.__ratio(edgeC, o), window.__ratio(fill, o))),
          ringEdge: window.__ratio(cs.outlineColor, shadow), ringOutEdge: worst((o) => Math.max(window.__ratio(cs.outlineColor, o), window.__ratio(shadow, o))) }; }, shot);
      assert.ok(k.focused, theme + ': Close has the focus ring (opened by keyboard)'); assert.equal(k.outline, 'rgb(255, 255, 255) 2px solid');
      for (const key of ['closeText', 'closeEdge', 'ringEdge', 'ringOutEdge']) assert.ok(k[key] >= (key === 'closeText' ? 4.5 : 3), `${theme}: card ${key} ${k[key].toFixed(2)}`);
      console.log(`${theme}: card Close text ${k.closeText.toFixed(1)}, edge ${k.closeEdge.toFixed(1)}, focus ring ${k.ringEdge.toFixed(1)} / ${k.ringOutEdge.toFixed(1)}`);
      await page.keyboard.press('Escape'); await sleep(800); }
    assert.deepEqual(errs, []); });
});

test('size budget (D27, AK36): everything the editor start fetches from the fork layer within 150 KiB (D27, raised in round 8), Lucia\'s own module apart', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size;
  // every fork file the editor start fetches, the page bar ends (credit-ui.js, after the first paint) included
  const start = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'].reduce((n, f) => n + size(f), 0), lucia = size('lucia-ui.js'), ops = size('lucia-ops.js');
  const av1 = size('brand/lucia-si_32.png'), av2 = size('brand/lucia-si_48.png'), k = (n) => `${n} bytes (${(n / 1024).toFixed(1)} KiB)`;
  console.log(`fork layer at the start: ${k(start)}; with her avatar ${k(start + av1)} on a 1x screen, ${k(start + av2)} on a 2x screen; Lucia's window, loaded on the first click: ${k(lucia)} and her ops ${k(ops)}`);
  assert.ok(start + av1 <= 150 * 1024, 'start layer and her avatar (1x) within 150 KiB'); assert.ok(start + av2 <= 150 * 1024, 'start layer and her avatar (2x) within 150 KiB'); assert.ok(lucia <= 40 * 1024, 'Lucia within her own 40 KB'); assert.ok(ops <= 40 * 1024, 'her ops (round 6) within their own 40 KB');
  for (const [f, n] of [['brand/lucia-si_32.png', 32], ['brand/lucia-si_48.png', 48]]) { const p = fs.readFileSync(path.join(ROOT, f)); assert.equal(p.toString('latin1', 1, 4), 'PNG', f + ' stays a PNG'); assert.deepEqual([p.readUInt32BE(16), p.readUInt32BE(20)], [n, n], f + ' keeps ' + n + ' px'); }
  const ed = fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8'); assert.match(ed, /import\('\.\/lucia-ui\.js\?v='/, 'the editor loads her only with a dynamic import'); assert.doesNotMatch(ed, /^import .*lucia-ui/m);
  // the page bar ends are counted above and load after the first paint, so they never hold it up
  const credit = size('credit-ui.js'), sh = fs.readFileSync(path.join(ROOT, 'shell.js'), 'utf8');
  console.log(`of that, the page bar ends after the first paint: ${k(credit)}`);
  assert.ok(credit <= 8 * 1024, 'page bar ends within 8 KiB');
  // round 5: Settings' styles load on its first open, the other pages' theme rules outside the editor only; each with its own limit
  const scss = size('settings-ui.css'), pages = size('theme-pages.css'), tein = fs.readFileSync(path.join(ROOT, 'tein-ui.js'), 'utf8'), tu = fs.readFileSync(path.join(ROOT, 'theme-ui.js'), 'utf8');
  console.log(`loaded later: settings-ui.css ${k(scss)} (Settings, first open), theme-pages.css ${k(pages)} (start screen, build, generations)`);
  assert.ok(scss <= 12 * 1024, 'settings-ui.css within 12 KiB'); assert.ok(pages <= 8 * 1024, 'theme-pages.css within 8 KiB');
  const skin = size('ui-skin.css'); console.log(`loaded on first use: ui-skin.css ${k(skin)} (windows and menus, round 6)`); assert.ok(skin <= 12 * 1024, 'ui-skin.css within 12 KiB'); assert.match(tu, /ui-skin\.css\?v=/);
  assert.match(tein, /settings-ui\.css\?v=/); assert.match(tu, /editor=1/, 'theme-ui.js leaves theme-pages.css out of the editor'); assert.match(sh, /import\('\.\/credit-ui\.js'\)/); assert.doesNotMatch(sh, /^import .*credit-ui/m);
});
