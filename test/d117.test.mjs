// D117: the timeline that feels like an editing program (timeline-edit.js, spec docs/specs/spec-timeline-resolve.md).
// First the maths without a browser (grid, snapping, move, trim, split, nudge, edit points, ruler steps, take window),
// then the gestures and keys in a real page. The page tests talk to no helper: every request that does not go to the
// test's own static server is refused, so no project file and no note is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './helpers.mjs';

const M = await import('../timeline-edit.js');
// results are kept to the millisecond, like every time in the project files
const F = 1 / 24, near = (a, b, m) => assert.ok(Math.abs(a - b) < 6e-4, (m || '') + ' ' + a + ' ≠ ' + b);

// ---------------------------------------------------------------- pure: grid and time code
test('D117 pure: frames and time code (seconds:frames at 24 fps)', () => {
  near(M.fr(1.02), 1 + 0 * F); near(M.fr(1.03), 1 + 1 * F); near(M.fr(0.5), 0.5);
  assert.equal(M.tc(0), '0:00'); assert.equal(M.tc(12), '12:00'); assert.equal(M.tc(12.5), '12:12'); assert.equal(M.tc(29 + 23 * F), '29:23');
  assert.equal(M.tc(30), '30:00'); assert.equal(M.tc(1 - 0.001), '1:00', 'rounds to the nearest frame');
  assert.equal(M.tc(-5 * F, true), '-0:05'); assert.equal(M.tc(27 * F, true), '+1:03'); assert.equal(M.tc(0, true), '±0:00');
});

// ---------------------------------------------------------------- pure: snapping
test('D117 pure: snapping takes the nearest strong target inside the tolerance, a whole second only when nothing else is near', () => {
  const T = [{ t: 5, kind: 'cut' }, { t: 5.1, kind: 'key' }, { t: 6, kind: 'sec', weak: true }, { t: 5.98, kind: 'ph' }];
  assert.equal(M.snapTo(5.04, T, 0.1).hit.kind, 'cut'); assert.equal(M.snapTo(5.08, T, 0.1).hit.kind, 'key');
  assert.equal(M.snapTo(5.995, T, 0.1).hit.kind, 'ph', 'the playhead 15 ms away beats the whole second 5 ms away');
  assert.equal(M.snapTo(6.05, [{ t: 6, kind: 'sec', weak: true }], 0.1).t, 6);
  const none = M.snapTo(5.5, T, 0.1); assert.equal(none.hit, null); assert.equal(none.t, 5.5);
  assert.equal(M.snapTo(5.04, T, 0).hit, null, 'no tolerance, no snap');
});

// ---------------------------------------------------------------- pure: move
test('D117 pure: move keeps the length, lands on frames, snaps with its start or its end, stays inside the take', () => {
  const s = { a: 2, b: 4 };
  let r = M.moveSpan(s, 1.02, { lo: 0, hi: 30 }); near(r.a, 3); near(r.b, 5); assert.equal(r.hit, null);
  r = M.moveSpan(s, 1.03, { lo: 0, hi: 30 }); near(r.a, 3 + F); near(r.b - r.a, 2, 'length');
  r = M.moveSpan(s, 0.95, { lo: 0, hi: 30, tol: 0.1, targets: [{ t: 3, kind: 'cut' }] }); near(r.a, 3); assert.equal(r.hit.kind, 'cut'); assert.equal(r.edge, 'l');
  r = M.moveSpan(s, 2.95, { lo: 0, hi: 30, tol: 0.1, targets: [{ t: 7, kind: 'ph' }] }); near(r.b, 7); near(r.a, 5); assert.equal(r.edge, 'r', 'the end snapped');
  r = M.moveSpan(s, 2.95, { lo: 0, hi: 30, tol: 0.1, snap: false, targets: [{ t: 7, kind: 'ph' }] }); assert.equal(r.hit, null); near(r.a, M.fr(4.95));
  r = M.moveSpan(s, -5, { lo: 0, hi: 30 }); near(r.a, 0); near(r.b, 2); r = M.moveSpan(s, 50, { lo: 0, hi: 30 }); near(r.b, 30); near(r.a, 28);
  r = M.moveSpan(s, 0.5, { lo: 0, hi: 30, tol: 0.1, targets: [{ t: 2.52, kind: 'key' }] }); near(r.a, M.fr(2.52), 'a target off the grid still gives a whole frame'); assert.equal(r.hit.kind, 'key');
  r = M.moveSpan({ a: 28, b: 29.5 }, 0.6, { lo: 0, hi: 30, tol: 0.2, targets: [{ t: 30.2, kind: 'x' }] }); near(r.b, 30); assert.equal(r.hit, null, 'a snap that would leave the take is dropped');
});

// ---------------------------------------------------------------- pure: trim
test('D117 pure: trim moves one edge, keeps the minimum length, snaps, stays inside its limits', () => {
  const s = { a: 2, b: 4 }, o = { lo: 0, hi: 30, min: 3 * F };
  let r = M.trimSpan(s, 'l', 2.52, o); near(r.a, M.fr(2.52)); near(r.b, 4);
  r = M.trimSpan(s, 'l', 9, o); near(r.a, 4 - 3 * F, 'never shorter than the minimum'); r = M.trimSpan(s, 'r', 0, o); near(r.b, 2 + 3 * F); near(r.a, 2);
  r = M.trimSpan(s, 'l', -3, o); near(r.a, 0); r = M.trimSpan(s, 'r', 44, o); near(r.b, 30);
  r = M.trimSpan(s, 'r', 5.06, { ...o, tol: 0.1, targets: [{ t: 5, kind: 'cut' }] }); near(r.b, 5); assert.equal(r.hit.kind, 'cut');
  r = M.trimSpan(s, 'r', 5.06, { ...o, tol: 0.1, snap: false, targets: [{ t: 5, kind: 'cut' }] }); near(r.b, M.fr(5.06)); assert.equal(r.hit, null);
  r = M.trimSpan(s, 'l', 3.97, { ...o, tol: 0.1, targets: [{ t: 3.99, kind: 'key' }] }); near(r.a, 4 - 3 * F); assert.equal(r.hit, null, 'a snap under the minimum length is dropped');
  r = M.trimSpan(s, 'r', 6, { ...o, hi: 5.5 }); near(r.b, 5.5, 'the track\'s own limit');
});

test('D117 pure: a point (a cut, a window edge) moves on frames between its neighbours and snaps', () => {
  let r = M.movePoint(10.03, { lo: 8, hi: 12 }); near(r.t, 10 + F);
  r = M.movePoint(7, { lo: 8, hi: 12 }); near(r.t, 8); r = M.movePoint(13, { lo: 8, hi: 12 }); near(r.t, 12);
  r = M.movePoint(10.05, { lo: 8, hi: 12, tol: 0.1, targets: [{ t: 10, kind: 'ph' }] }); near(r.t, 10); assert.equal(r.hit.kind, 'ph');
  r = M.movePoint(11.97, { lo: 8, hi: 11.9, tol: 0.1, targets: [{ t: 12, kind: 'sec', weak: true }] }); assert.ok(r.t <= 11.9 + 1e-9); assert.equal(r.hit, null);
});

// ---------------------------------------------------------------- pure: split, nudge, trim to the playhead
test('D117 pure: split at a frame inside the block, not closer to an edge than the minimum', () => {
  const s = { a: 2, b: 4 };
  const p = M.splitSpan(s, 3.01, 3 * F); assert.deepEqual(p.map((x) => [x.a, x.b]), [[2, 3], [3, 4]]);
  assert.equal(M.splitSpan(s, 2.05, 3 * F), null); assert.equal(M.splitSpan(s, 3.98, 3 * F), null); assert.equal(M.splitSpan(s, 1, 3 * F), null); assert.equal(M.splitSpan(s, 9, 3 * F), null);
  assert.ok(M.splitSpan(s, 2 + 3 * F, 3 * F), 'exactly the minimum is allowed');
});

test('D117 pure: nudge by frames, the length stays, the take is the limit', () => {
  const s = { a: 2, b: 4 };
  let r = M.nudgeSpan(s, 1, { lo: 0, hi: 30 }); near(r.a, 2 + F); near(r.b, 4 + F);
  r = M.nudgeSpan(s, -5, { lo: 0, hi: 30 }); near(r.a, 2 - 5 * F); near(r.b - r.a, 2);
  r = M.nudgeSpan({ a: F, b: 1 }, -5, { lo: 0, hi: 30 }); near(r.a, 0); near(r.b, 1 - F);
  r = M.nudgeSpan({ a: 29, b: 30 }, 5, { lo: 0, hi: 30 }); near(r.a, 29); near(r.b, 30);
  r = M.nudgeSpan({ a: 2.01, b: 4.01 }, 1, { lo: 0, hi: 30 }); near(r.a, 2 + F, 'a block off the grid lands on it');
});

test('D117 pure: trim the start or the end to the playhead', () => {
  const s = { a: 2, b: 4 }, o = { lo: 0, hi: 30, min: 3 * F };
  let r = M.trimTo(s, 'l', 3.01, o); near(r.a, 3); near(r.b, 4); r = M.trimTo(s, 'r', 3.01, o); near(r.a, 2); near(r.b, 3);
  r = M.trimTo(s, 'l', 1, o); near(r.a, 1, 'the start may grow to the playhead'); r = M.trimTo(s, 'r', 6, o); near(r.b, 6);
  assert.equal(M.trimTo(s, 'l', 4, o), null, 'the playhead behind the end: nothing left'); assert.equal(M.trimTo(s, 'r', 2, o), null);
  assert.equal(M.trimTo(s, 'l', 2, o), null, 'nothing to change');
});

// ---------------------------------------------------------------- pure: edit points, shots, take window
test('D117 pure: previous and next edit point', () => {
  const P = M.points([10, 0, 5, 5.0000001, 30, 20]); assert.deepEqual(P, [0, 5, 10, 20, 30]);
  assert.equal(M.nextPoint(P, 5, 1), 10); assert.equal(M.nextPoint(P, 5, -1), 0); assert.equal(M.nextPoint(P, 7, -1), 5); assert.equal(M.nextPoint(P, 7, 1), 10);
  assert.equal(M.nextPoint(P, 30, 1), null); assert.equal(M.nextPoint(P, 0, -1), null); assert.equal(M.nextPoint(P, 5.0004, 1), 10, 'standing on a point is not before it');
});

test('D117 pure: the shot under the playhead and the take window from keys', () => {
  const E = [0, 4, 9.5, 30];
  assert.equal(M.shotAt(E, 0), 0); assert.equal(M.shotAt(E, 3.99), 0); assert.equal(M.shotAt(E, 4), 1); assert.equal(M.shotAt(E, 30), 2); assert.equal(M.shotAt(E, 12), 2);
  assert.deepEqual(M.winOfShot(E, 5), { start: 4, len: 5.5 });
  assert.deepEqual(M.winEdge(null, 30, 'l', 7.01), { start: 7, len: 23 }); assert.deepEqual(M.winEdge(null, 30, 'r', 12), { start: 0, len: 12 });
  assert.deepEqual(M.winEdge({ start: 7, len: 12 }, 30, 'r', 15), { start: 7, len: 8 }); assert.deepEqual(M.winEdge({ start: 7, len: 12 }, 30, 'l', 10), { start: 10, len: 9 });
  assert.deepEqual(M.winEdge({ start: 7, len: 12 }, 30, 'l', 25), { start: 25, len: 5 }, 'an in behind the out: the out goes to the end of the take');
  assert.deepEqual(M.winEdge({ start: 7, len: 12 }, 30, 'r', 3), { start: 0, len: 3 }, 'an out before the in: the in goes to the start');
  assert.deepEqual(M.winEdge(null, 30, 'l', 29.8), { start: 29, len: 1 }, 'at least one second'); assert.deepEqual(M.winEdge(null, 30, 'r', 0.2), { start: 0, len: 1 });
  assert.equal(M.takeText({ start: 7, len: 12 }, 30), 'Take 12:00 of 30:00'); assert.equal(M.takeText(null, 30), 'Take 30:00 of 30:00');
});

// ---------------------------------------------------------------- pure: ruler and zoom
test('D117 pure: the ruler picks label and tick steps for the zoom, labels never closer than 56 px', () => {
  for (const pps of [8, 20, 40, 44, 90, 200, 480, 900, 2000]) { const r = M.rulerSteps(pps);
    assert.ok(r.major * F * pps >= 56, pps + ' px/s: labels ' + (r.major * F * pps).toFixed(1) + ' px apart'); assert.ok(r.minor * F * pps >= 5 || r.minor === r.major, pps + ' px/s: ticks');
    assert.equal(r.major % r.minor, 0, 'ticks divide the label step'); assert.ok(Number.isInteger(r.major) && Number.isInteger(r.minor)); }
  assert.equal(M.rulerSteps(44).major, 48, 'whole take in 1320 px: a label every two seconds'); assert.equal(M.rulerSteps(900).major, 2, 'zoomed in: frames');
  assert.ok(M.rulerSteps(8).major >= 240);
});

test('D117 pure: the zoom slider is logarithmic between 1x and 20x and reverses exactly', () => {
  near(M.v2z(0), 1); near(M.v2z(100), 20); near(M.z2v(1), 0); near(M.z2v(20), 100);
  for (const z of [1, 1.6, 2.56, 7, 20]) near(M.v2z(M.z2v(z)), z); assert.ok(M.v2z(50) > 4 && M.v2z(50) < 5);
});

// ---------------------------------------------------------------- pure: the keys are listed
test('D117 pure: every key of the module has its row for the help overlay and a handler, none is a key of shortcuts.js or of the key map in editor.js', async () => {
  const { SHORTCUTS } = await import('../shortcuts.js');
  const listed = SHORTCUTS.flatMap((x) => x.codes); assert.equal(M.KEYS.length, new Set(M.KEYS).size, 'no key twice'); assert.ok(M.KEYS.length >= 17);
  assert.deepEqual(M.KEYS.filter((c) => listed.includes(c)), [], 'none is listed in shortcuts.js already'); assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'shortcuts.js'), 'utf8'), /D117|timeline-edit/, 'the rows cost no start bytes');
  for (const r of M.ROWS) assert.ok(r.group === 'Timeline' && r.keys.length && r.codes.length && r.what, JSON.stringify(r));
  const src = fs.readFileSync(path.join(ROOT, 'timeline-edit.js'), 'utf8'), k0 = src.indexOf('const KEY = {'), map = src.slice(k0, src.indexOf('};', k0));
  for (const c of M.KEYS) assert.ok(map.includes("'" + c + "': ") || map.includes(' ' + c + ': '), c + ' has a handler');
  const ed = fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8'), a = ed.indexOf('const map = { Space'), b = ed.indexOf('if (map[e.code])', a);
  const own = [...new Set([...ed.slice(a, b).matchAll(/\b([A-Z][A-Za-z0-9]+): /g)].map((m) => m[1]))]; assert.ok(own.length >= 30);
  assert.deepEqual(M.KEYS.filter((c) => own.includes(c)), [], 'a plain key of the editor is not used again');
  const all = M.withRows(SHORTCUTS); assert.equal(all.length, SHORTCUTS.length + M.ROWS.length); const i = all.indexOf(M.ROWS[0]); assert.equal(all[i - 1].group, 'Timeline'); assert.notEqual(all[i + M.ROWS.length].group, 'Timeline', 'the rows close the Timeline group');
});

// ---------------------------------------------------------------- budgets and marks (AK-T21, AK-T22)
test('D117 pure: the module and its stylesheet load late, editor.js is marked, the start layer stays within 150 KiB', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), size = (f) => fs.statSync(path.join(ROOT, f)).size;
  const ed = read('editor.js'); assert.ok((ed.match(/fork \(D117/g) || []).length >= 4, 'every changed spot in editor.js carries fork (D117)');
  assert.match(ed, /setTimeout\(\(\) => import\('\.\/timeline-edit\.js\?v=\d+'\)/, 'loaded after the first frame'); assert.doesNotMatch(ed, /^import .*timeline-edit/m, 'never a start import');
  for (const f of ['theme.css', 'theme-pages.css', 'shell.css', 'ui-skin.css', 'theme-ui.js', 'shell.js', 'tools-ui.js', 'index.html', 'render.mjs']) assert.doesNotMatch(read(f), /timeline-edit/, f + ' does not load it');
  assert.match(read('timeline-edit.js'), /timeline-edit\.css\?v=\d+/);
  const files = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'], start = files.reduce((n, f) => n + size(f), 0) + size('brand/lucia-si_48.png');
  console.log(`# D117 start layer: ${start} B of 153600 (${153600 - start} B free); timeline-edit.js ${size('timeline-edit.js')} B and timeline-edit.css ${size('timeline-edit.css')} B load after the first frame`);
  assert.ok(start <= 150 * 1024, 'start layer ' + start);
});

// ================================================================ in the page
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4' };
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
/** The editor of street-pov on the test's own static server, everything shown (not the Simple view). The page's calls to
 * the helper are answered in the page; any other request that leaves the test server is refused. */
async function openEditor(browser, srv, { width = 1600, height = 1000, theme = 'nebula', store = {}, noModule = false } = {}) {   // noModule: timeline-edit.js fails to load, the editor runs without it
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) => { const u = r.url(); if ((u.startsWith(srv.url) && !(noModule && u.includes('/timeline-edit.js'))) || u.startsWith('data:') || u.startsWith('blob:')) r.continue(); else r.abort(); });
  await page.evaluateOnNewDocument(() => {
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase(); if (!/^http:\/\/127\.0\.0\.1:58\d\d\//.test(s)) return f(u, o);
      if (s.endsWith('/api/projects')) return j([{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }]);
      if (s.endsWith('/key/status')) return j({ set: false });
      if (s.endsWith('/api/providers')) return j({ default: 'tein', sending: false, locked: true, providers: [] });
      return /PUT|POST/.test(m) ? j({ ok: true }) : j({}, 404); }; });
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v, extra) => { localStorage.clear(); sessionStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 'pov-editor-simple': '0', 's3dbe-theme': v, ...extra })) localStorage.setItem(k, x); }, theme, store);
  await page.goto(srv.url + '/index.html?editor=1&project=street-pov', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((no) => window.ED && window.ED.draft && window.TWIN && (no || (window.TLE && document.querySelector('#tracks.tle') && document.querySelector('#tleSnap'))), { timeout: 60000 }, noModule);
  await sleep(600);
  await page.evaluate(() => {
    const E = window.ED, P = E.P, r3 = (v) => Math.round(v * 1000) / 1000;
    window.__s = () => ({ hist: E.hist.length, pt: r3(E.S.pt), tz: E.S.tz, insp: E.S.insp, sel: [E.S.selBlock, E.S.selPace, E.S.selTrack, E.S.selCut], win: window.TWIN.get(),
      sp: window.speedKeys.get().blocks.map((b) => [b.t, b.dur]), pace: E.PJ.get().pace.map((h) => [r3(P.playOf(h.a)), r3(P.playOf(h.b))]), tk: window.trackKeys.get().map((k) => [r3(P.playOf(k.a)), r3(P.playOf(k.b))]),
      notes: window.NT.list().map((n) => [n.id, n.a, n.b]), cuts: E.lu.cutsShown().map((c) => r3(P.playOf(c.t))) });
    // a clean table: no speed blocks (so playback time and story time run evenly), then what the test asks for
    window.__speed = (blocks) => { window.speedKeys.load({ v: 2, fit: true, blocks: [] }); E.S.selBlock = -1; E.lu.setSpeed(true); for (const b of blocks) E.addBlock({ in: 0.3, out: 0.3, ei: 'inout', eo: 'inout', speed: 0.5, ...b }); E.S.selBlock = -1; E.refreshAll(); };
    window.__rect = (sel, i) => { const e = document.querySelectorAll(sel)[i || 0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    window.__pps = () => document.querySelector('#ruler').getBoundingClientRect().width / E.lu.LEN();
    window.__speed([]);
  });
  return { page, errs };
}
const st = (page) => page.evaluate(() => window.__s());
const rect = async (page, sel, i = 0) => { const r = await page.evaluate((s, k) => window.__rect(s, k), sel, i); assert.ok(r, 'there is ' + sel + ' #' + i); return r; };
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }), tail = (r) => ({ x: r.x + r.w - 2, y: r.y + r.h / 2 }), head = (r) => ({ x: r.x + 2, y: r.y + r.h / 2 });
const click = async (page, p) => { await page.mouse.click(p.x, p.y); await sleep(60); };
/** press at `from`, move by dx pixels in steps, then `during()` (the button still down), then release */
async function drag(page, from, dx, { alt = false, altLate = false, during = null, esc = false } = {}) {
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.move(from.x, from.y); await page.mouse.down(); if (altLate) await page.keyboard.down('Alt');
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + (dx * i) / 8, from.y + (i < 8 ? 1 : 0));
  await sleep(60); let out; if (during) out = await during(); if (esc) await page.keyboard.press('Escape');
  await page.mouse.up(); if (alt || altLate) await page.keyboard.up('Alt'); await sleep(80); return out;
}
const key = async (page, k, mods = []) => { await page.evaluate(() => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }); for (const m of mods) await page.keyboard.down(m); await page.keyboard.press(k); for (const m of mods.slice().reverse()) await page.keyboard.up(m); await sleep(60); };
const undo = (page) => key(page, 'KeyZ', ['Control']);
const grid = (t, m) => assert.ok(Math.abs(t * 24 - Math.round(t * 24)) < 0.03, (m || '') + ' ' + t + ' lies on a whole frame');
const about = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ': ' + a + ' is not ' + b + ' ± ' + tol);
const snapOff = async (page, off) => { if ((await page.evaluate(() => window.TLE.snap)) === off) { await page.click('#tleSnap'); await sleep(40); } };

test('D117 page: one clip behaviour on the Speed track: select, move, trim, snap, tooltip, Esc, Alt+drag, one undo step each (AK-T1 to AK-T8)', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const pps = await page.evaluate(() => window.__pps());
    const fresh = async () => { await page.evaluate(() => { window.__speed([{ t: 4, dur: 2 }]); window.ED.seek(20); }); return st(page); };
    // AK-T1: a click selects, with a ring
    let s0 = await fresh(); await click(page, mid(await rect(page, '#strk .sb')));
    let s = await st(page); assert.equal(s.sel[0], 0, 'the block is selected'); assert.equal(s.hist, s0.hist, 'a click is no undo step');
    const look = await page.evaluate(() => { const e = document.querySelector('#strk .sb.sel'), c = e && getComputedStyle(e); return c ? { ring: c.boxShadow, radius: c.borderTopLeftRadius } : null; });
    assert.ok(look && look.ring !== 'none', 'the selected block has its ring'); assert.equal(look.radius, '2px');
    // AK-T2, AK-T5, AK-T7: move by two seconds (snapping off), the tooltip names start, difference and length
    await snapOff(page, true);
    const tipText = await drag(page, mid(await rect(page, '#strk .sb')), 2.02 * pps, { during: () => page.evaluate(() => { const e = document.querySelector('#tleTip'); return getComputedStyle(e).display === 'block' ? e.textContent : ''; }) });
    s = await st(page); about(s.sp[0][0], 6.02, 0.05, 'moved'); grid(s.sp[0][0]); assert.equal(s.sp[0][1], 2, 'the length stays'); assert.equal(s.hist, s0.hist + 1, 'one undo step');
    assert.match(tipText, /Start\s*6:0[01]\s*Δ\s*\+2:0[01]\s*Dur\s*2:00/, 'tooltip: ' + tipText);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#tleTip')).display), 'none', 'the tooltip goes with the button');
    await undo(page); s = await st(page); assert.deepEqual(s.sp, [[4, 2]], 'Ctrl+Z puts it back'); assert.equal(s.hist, s0.hist);
    // AK-T4: with the magnet on the start snaps to the playhead and a line shows where
    await snapOff(page, false); await page.evaluate(() => window.ED.seek(9));
    const lineAt = await drag(page, mid(await rect(page, '#strk .sb')), 5.07 * pps, { during: () => page.evaluate(() => { const l = document.querySelector('#tleLine'), p = document.querySelector('#ph'); return { on: getComputedStyle(l).display, kind: l.dataset.kind, dx: Math.abs(l.getBoundingClientRect().left - p.getBoundingClientRect().left) }; }) });
    s = await st(page); assert.equal(s.sp[0][0], 9, 'snapped to the playhead'); assert.equal(lineAt.on, 'block'); assert.equal(lineAt.kind, 'playhead'); assert.ok(lineAt.dx <= 2, 'the line stands on the playhead: ' + lineAt.dx);
    // Alt pressed during the drag: no snapping for this gesture
    await fresh(); await page.evaluate(() => window.ED.seek(9));
    await drag(page, mid(await rect(page, '#strk .sb')), 5.07 * pps, { altLate: true }); s = await st(page); assert.notEqual(s.sp[0][0], 9, 'Alt: free'); about(s.sp[0][0], 9.07, 0.05, 'Alt'); grid(s.sp[0][0]); assert.equal(s.sp.length, 1, 'Alt after the press makes no copy');
    // the magnet off: no snapping either, and the choice is kept
    await fresh(); await page.evaluate(() => window.ED.seek(9)); await snapOff(page, true);
    await drag(page, mid(await rect(page, '#strk .sb')), 5.07 * pps); s = await st(page); assert.notEqual(s.sp[0][0], 9, 'magnet off: free');
    assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-tl-snap')), '0'); assert.equal(await page.$eval('#tleSnap', (e) => e.getAttribute('aria-pressed')), 'false');
    await snapOff(page, false); assert.equal(await page.evaluate(() => localStorage.getItem('s3dbe-tl-snap')), '1');
    // AK-T3: the right edge trims, never under three frames
    s0 = await fresh(); await drag(page, tail(await rect(page, '#strk .sb')), -1 * pps); s = await st(page); assert.equal(s.sp[0][0], 4, 'the start stays'); about(s.sp[0][1], 1, 0.05, 'trimmed by a second'); grid(s.sp[0][1]); assert.equal(s.hist, s0.hist + 1);
    await drag(page, tail(await rect(page, '#strk .sb')), -8 * pps); s = await st(page); assert.equal(s.sp[0][1], 0.125, 'three frames are the least'); assert.equal(s.sp[0][0], 4);
    s0 = await fresh(); await drag(page, head(await rect(page, '#strk .sb')), 0.5 * pps); s = await st(page); about(s.sp[0][0], 4.5, 0.05, 'the left edge'); about(s.sp[0][0] + s.sp[0][1], 6, 0.002, 'the end stays');
    // AK-T6: Esc while dragging puts everything back and writes no undo step
    s0 = await fresh(); await drag(page, mid(await rect(page, '#strk .sb')), 3 * pps, { esc: true }); s = await st(page); assert.deepEqual(s.sp, s0.sp, 'Esc: as before'); assert.equal(s.hist, s0.hist, 'Esc: no undo step');
    assert.equal(await page.evaluate(() => window.TLE.dragging()), false);
    // AK-T8: Alt+drag of the body leaves a copy
    s0 = await fresh(); await drag(page, mid(await rect(page, '#strk .sb')), 6 * pps, { alt: true }); s = await st(page);
    assert.equal(s.sp.length, 2, 'a copy'); assert.deepEqual(s.sp[0], [4, 2], 'the original stays'); about(s.sp[1][0], 10, 0.05, 'the copy'); assert.equal(s.sp[1][1], 2); assert.equal(s.hist, s0.hist + 1); assert.equal(s.sel[0], 1, 'the copy is selected');
    await undo(page); assert.deepEqual((await st(page)).sp, [[4, 2]]);
    s0 = await fresh(); await drag(page, mid(await rect(page, '#strk .sb')), 6 * pps, { alt: true, esc: true }); s = await st(page); assert.deepEqual(s.sp, [[4, 2]], 'Esc drops the copy'); assert.equal(s.hist, s0.hist);
    assert.deepEqual(errs, [], 'no script error');
  } finally { await browser.close(); await srv.close(); }
});

test('D117 page: Camera pace, Tracking and both note tracks move and trim the same way; a note keeps its window on a click, Delete removes it, undo brings it back', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const pps = await page.evaluate(() => window.__pps());
    await page.evaluate(() => { const E = window.ED, P = E.P, s = (t) => +P.storyOf(t).toFixed(3); E.addPace({ a: s(10), b: s(12), r: 0.5, in: 0.2, out: 1 });
      const subj = Object.keys(P.SUBJ).find((n) => P.SUBJ[n] && P.subjVis(n).some(([a, b]) => b - a > 6)), iv = P.subjVis(subj).find(([a, b]) => b - a > 6);
      window.trackKeys.get().push({ subj, a: +(iv[0] + 0.5).toFixed(3), b: +(iv[0] + 2.5).toFixed(3), in: 0.5, out: 0.5, ox: 0, oy: 0, sm: 0.15, follow: false, dist: 4, h: 1.2, side: 0 }); E.setTracks(true);
      window.NT.setList([{ id: 'na', a: 10, b: 12, text: 'Too far from the car', type: 'camera' }, { id: 'nb', a: 20, b: 22, text: 'He waves', type: 'prompt' }]); window.NT.setTab('camera'); E.S.selPace = -1; E.S.selTrack = -1; E.refreshAll(); });
    await snapOff(page, true);
    // Camera pace: the body moves
    let s0 = await st(page); await drag(page, mid(await rect(page, '#ptrk .sb')), 2 * pps); let s = await st(page);
    about(s.pace[0][0], s0.pace[0][0] + 2, 0.12, 'pace start'); about(s.pace[0][1] - s.pace[0][0], s0.pace[0][1] - s0.pace[0][0], 0.06, 'pace length'); assert.equal(s.hist, s0.hist + 1, 'one undo step'); assert.equal(s.sel[1], 0, 'still selected');
    await undo(page); s = await st(page); about(s.pace[0][0], s0.pace[0][0], 0.01, 'pace back');
    // Tracking: the right edge trims
    s0 = await st(page); await drag(page, tail(await rect(page, '#ttrk .sb')), 1 * pps); s = await st(page);
    about(s.tk[0][1], s0.tk[0][1] + 1, 0.12, 'tracking end'); about(s.tk[0][0], s0.tk[0][0], 0.01, 'tracking start stays'); assert.equal(s.hist, s0.hist + 1); assert.equal(s.sel[2], 0);
    assert.deepEqual([s.sel[0], s.sel[1]], [-1, -1], 'one selection at a time');
    // a camera note: move, trim, undo; its window opens on a click only
    const pop = () => page.evaluate(() => getComputedStyle(document.querySelector('#npop')).display);
    s0 = await st(page); await drag(page, mid(await rect(page, '#ntrk .nb[data-id]')), 3 * pps); s = await st(page);
    about(s.notes.find((n) => n[0] === 'na')[1], 13, 0.05, 'note start'); about(s.notes.find((n) => n[0] === 'na')[2], 15, 0.05, 'note end'); grid(s.notes.find((n) => n[0] === 'na')[1]); assert.equal(s.hist, s0.hist + 1, 'a moved note is one undo step'); assert.equal(await pop(), 'none', 'no window after a drag');
    assert.ok(await page.$('#ntrk .nb.sel'), 'the note is selected');
    await drag(page, tail(await rect(page, '#ntrk .nb[data-id]')), -1 * pps); s = await st(page); about(s.notes.find((n) => n[0] === 'na')[2], 14, 0.05, 'note trimmed'); assert.equal(s.hist, s0.hist + 2);
    await undo(page); await undo(page); s = await st(page); assert.deepEqual(s.notes.find((n) => n[0] === 'na'), ['na', 10, 12], 'two undos: the note as it was'); assert.deepEqual(s.notes.find((n) => n[0] === 'nb'), ['nb', 20, 22], 'the other note untouched');
    await click(page, mid(await rect(page, '#ntrk .nb[data-id]'))); await sleep(100); assert.equal(await pop(), 'block', 'a click opens the note'); assert.equal((await st(page)).pt, 10, 'and puts the playhead on it');
    await page.keyboard.press('Escape'); await sleep(80); assert.equal(await pop(), 'none');
    // Alt+drag copies the note; Delete removes the selected one; undo brings it back
    s0 = await st(page); await drag(page, mid(await rect(page, '#ntrk .nb[data-id]')), 4 * pps, { alt: true }); s = await st(page); assert.equal(s.notes.length, 3, 'a copy of the note'); assert.deepEqual(s.notes.find((n) => n[0] === 'na'), ['na', 10, 12]);
    await key(page, 'Delete'); s = await st(page); assert.equal(s.notes.length, 2, 'Delete removes the selected note'); assert.ok(s.notes.find((n) => n[0] === 'na'), 'the original stays');
    await undo(page); assert.equal((await st(page)).notes.length, 3); await undo(page); assert.equal((await st(page)).notes.length, 2, 'and the copy is one step too');
    // the prompt notes behave the same
    await page.evaluate(() => { window.NT.setTab('prompt'); window.ED.refreshAll(); }); await drag(page, mid(await rect(page, '#qtrk .nb[data-id]')), -2 * pps); s = await st(page); about(s.notes.find((n) => n[0] === 'nb')[1], 18, 0.05, 'prompt note');
    assert.deepEqual(errs, [], 'no script error');
  } finally { await browser.close(); await srv.close(); }
});

test('D117 page: shots are clips, a cut moves by its flag or by the inner edge, the ends of the Shots track and X, Alt+X, Shift+I, Shift+O set the take window (AK-T9 to AK-T12)', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const pps = await page.evaluate(() => window.__pps());
    await page.evaluate(() => { const E = window.ED; E.seek(8); E.lu.addCutHere(); E.seek(16); E.lu.addCutHere(); E.S.selCut = -1; E.seek(2); E.refreshAll(); });
    let s = await st(page); assert.deepEqual(s.cuts, [8, 16]);
    const shots = await page.evaluate(() => [...document.querySelectorAll('#ctrk .shb')].map((e) => [(e.querySelector('.tle-n') || {}).textContent, (e.querySelector('.tle-d') || {}).textContent]));
    assert.deepEqual(shots, [['Shot 1', '8:00'], ['Shot 2', '8:00'], ['Shot 3', '14:00']], 'AK-T9: name and length on every shot');
    // AK-T10: the flag, then the inner edge of the shot bar
    let s0 = await st(page); const flag = await rect(page, '#ctrk .ct', 0);
    const tip = await drag(page, { x: flag.x + 5, y: flag.y + flag.h / 2 }, 1.04 * pps, { during: () => page.evaluate(() => document.querySelector('#tleTip').textContent) }); s = await st(page);
    assert.deepEqual(s.cuts, [9, 16], 'the cut snapped to the whole second'); assert.equal(s.hist, s0.hist + 1); assert.match(tip, /Cut\s*9:00\s*Δ\s*\+1:00/, tip); assert.equal(s.sel[3], 0, 'the cut stays selected');
    s0 = await st(page); await drag(page, tail(await rect(page, '#ctrk .shb', 1)), -1.03 * pps); s = await st(page); assert.deepEqual(s.cuts, [9, 15], 'the inner edge of shot 2 is the second cut'); assert.equal(s.hist, s0.hist + 1);
    await drag(page, tail(await rect(page, '#ctrk .shb', 0)), 20 * pps); s = await st(page); about(s.cuts[0], 15 - 2 / 24, 0.002, 'a cut never passes its neighbour: two frames stay');
    await undo(page); assert.deepEqual((await st(page)).cuts, [9, 15]);
    // AK-T11: the tail of the last shot is the end of the take window
    s0 = await st(page); assert.equal(s0.win, null); await drag(page, tail(await rect(page, '#ctrk .shb', 2)), -10.04 * pps); s = await st(page);
    assert.deepEqual(s.win, { start: 0, len: 20 }, 'window from the Shots track'); assert.equal(s.hist, s0.hist + 1, 'one undo step');
    const ui = await page.evaluate(() => ({ take: document.querySelector('#tleTake').textContent, band: !document.querySelector('#twin').classList.contains('none'), dim: [...document.querySelectorAll('.tle-dim')].map((d) => [getComputedStyle(d).display, Math.round(d.getBoundingClientRect().width)]) }));
    assert.equal(ui.take, 'Take 20:00 of 30:00'); assert.ok(ui.band, 'the band on the ruler shows the same window'); assert.equal(ui.dim[0][0], 'none'); assert.equal(ui.dim[1][0], 'block'); about(ui.dim[1][1], 10 * pps, 3, 'the dimmed stretch');
    await drag(page, head(await rect(page, '#ctrk .shb', 0)), 3.03 * pps); s = await st(page); assert.deepEqual(s.win, { start: 3, len: 17 }, 'the head of the first shot is the start');
    await undo(page); assert.deepEqual((await st(page)).win, { start: 0, len: 20 }); await undo(page); assert.equal((await st(page)).win, null, 'undo: the whole take again');
    assert.equal(await page.$eval('#tleTake', (e) => e.textContent), 'Take 30:00 of 30:00');
    // AK-T12: the keys
    await page.evaluate(() => window.ED.seek(10)); s0 = await st(page); await key(page, 'KeyX'); s = await st(page); assert.deepEqual(s.win, { start: 9, len: 6 }, 'X: the shot under the playhead'); assert.equal(s.hist, s0.hist + 1);
    await key(page, 'KeyX', ['Alt']); assert.equal((await st(page)).win, null, 'Alt+X: the whole take');
    const insp = (await st(page)).insp; await key(page, 'KeyI', ['Shift']); s = await st(page); assert.deepEqual(s.win, { start: 10, len: 20 }, 'Shift+I'); assert.equal(s.insp, insp, 'Shift+I does not fold the panel');
    await page.evaluate(() => window.ED.seek(14)); await key(page, 'KeyO', ['Shift']); assert.deepEqual((await st(page)).win, { start: 10, len: 4 }, 'Shift+O');
    await page.click('#tleTake'); await sleep(60); assert.equal((await st(page)).win, null, 'a click on the readout: the whole take');
    await key(page, 'KeyI'); assert.equal((await st(page)).insp, !insp, 'I alone still folds the panel'); await key(page, 'KeyI');
    assert.deepEqual(errs, [], 'no script error');
  } finally { await browser.close(); await srv.close(); }
});

test('D117 page: the keys split, nudge, trim to the playhead and jump between edit points; no key while typing (AK-T13 to AK-T17)', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const pps = await page.evaluate(() => window.__pps());
    await page.evaluate(() => { window.__speed([{ t: 4, dur: 2 }]); window.ED.seek(5); });
    const curve = () => page.evaluate(() => [4.1, 4.4, 4.99, 5.01, 5.6, 5.9, 12].map((x) => +window.speedKeys.speedAt(x).toFixed(4)).concat(+window.ED.P.storyOf(20).toFixed(3)));
    await click(page, mid(await rect(page, '#strk .sb'))); await page.evaluate(() => window.ED.seek(5));
    // AK-T13: Ctrl+B splits the selected block, the speed curve stays as it was
    let s0 = await st(page); const c0 = await curve(); await key(page, 'KeyB', ['Control']); let s = await st(page);
    assert.deepEqual(s.sp, [[4, 1], [5, 1]], 'split at the playhead'); assert.equal(s.hist, s0.hist + 1); assert.equal(s.sel[0], 1, 'the part behind the playhead is selected'); assert.deepEqual(await curve(), c0, 'the split changes nothing in the picture');
    await undo(page); assert.deepEqual((await st(page)).sp, [[4, 2]]); await key(page, 'KeyY', ['Control']); assert.deepEqual((await st(page)).sp, [[4, 1], [5, 1]], 'redo');
    // AK-T14: nudge one frame and five frames
    await click(page, mid(await rect(page, '#strk .sb', 1)));
    s0 = await st(page); await key(page, 'Period'); s = await st(page); about(s.sp[1][0], 5 + 1 / 24, 0.001, '.'); assert.equal(s.sp[1][1], 1); assert.equal(s.hist, s0.hist + 1);
    await key(page, 'Comma', ['Shift']); s = await st(page); about(s.sp[1][0], 5 - 4 / 24, 0.001, 'Shift+,'); await key(page, 'Comma'); await key(page, 'Period', ['Shift']); s = await st(page); about(s.sp[1][0], 5, 0.001, 'and back');
    // AK-T15: trim to the playhead; [ alone still jumps between keys and does not trim
    await page.evaluate(() => window.ED.seek(5.5)); await key(page, 'BracketLeft', ['Shift']); s = await st(page); assert.deepEqual(s.sp[1], [5.5, 0.5], 'Shift+[: the start at the playhead'); assert.equal(s.pt, 5.5, 'the playhead stays');
    await page.evaluate(() => window.ED.seek(5.75)); await key(page, 'BracketRight', ['Shift']); s = await st(page); assert.deepEqual(s.sp[1], [5.5, 0.25], 'Shift+]: the end at the playhead');
    s0 = await st(page); await key(page, 'BracketLeft'); s = await st(page); assert.deepEqual(s.sp, s0.sp, '[ alone trims nothing');
    // AK-T16: edit points: cuts and the take's ends, with a selected block the edges of its track too
    await page.evaluate(() => { const E = window.ED; E.seek(20); E.lu.addCutHere(); E.S.selCut = -1; E.refreshAll(); }); await click(page, mid(await rect(page, '#strk .sb', 0))); await page.evaluate(() => window.ED.seek(4.5));
    const pts = []; for (let i = 0; i < 5; i++) { await key(page, 'ArrowDown'); pts.push((await st(page)).pt); } assert.deepEqual(pts, [5, 5.5, 5.75, 20, 30], '↓ walks the edges of the selected track, the cut and the end');
    await key(page, 'ArrowUp'); await key(page, 'ArrowUp'); assert.equal((await st(page)).pt, 5.75, '↑ goes back');
    const lane = await rect(page, '#strk'); await click(page, { x: lane.x + 25 * pps, y: lane.y + lane.h / 2 }); assert.equal((await st(page)).sel[0], -1, 'a click in the empty lane selects nothing');
    await page.evaluate(() => window.ED.seek(4.5)); await key(page, 'ArrowDown'); assert.equal((await st(page)).pt, 20, 'nothing selected: only cuts and the take');
    // Ctrl+\ without a selected block adds a cut, like C
    await page.evaluate(() => window.ED.seek(12)); s0 = await st(page); await key(page, 'Backslash', ['Control']); s = await st(page); assert.deepEqual(s.cuts, [12, 20], 'Ctrl+\\ adds a cut'); assert.equal(s.hist, s0.hist + 1);
    await key(page, 'Period'); assert.deepEqual((await st(page)).cuts, [12.042, 20], 'a selected cut is nudged too'); await key(page, 'Comma');
    // a camera pace block says why it cannot be split
    await page.evaluate(() => { const E = window.ED, P = E.P; E.addPace({ a: +P.storyOf(24).toFixed(3), b: +P.storyOf(26).toFixed(3), r: 0.5, in: 0.2, out: 1 }); E.seek(25); }); await click(page, mid(await rect(page, '#ptrk .sb'))); await page.evaluate(() => window.ED.seek(25));
    s0 = await st(page); await key(page, 'KeyB', ['Control']); s = await st(page); assert.equal(s.pace.length, 1); assert.deepEqual(s.cuts, s0.cuts, 'and no cut is made instead'); assert.match(await page.$eval('#toast', (e) => e.textContent), /cannot be split/);
    // AK-T17: typing is typing
    s0 = await st(page); await page.evaluate(() => { const i = document.createElement('input'); i.id = 'd117in'; document.body.append(i); i.focus(); });
    for (const k of ['KeyX', 'Period', 'Comma', 'ArrowDown']) await page.keyboard.press(k); await page.keyboard.down('Shift'); await page.keyboard.press('KeyO'); await page.keyboard.up('Shift');
    s = await st(page); assert.deepEqual([s.win, s.pt, s.pace, s.hist], [s0.win, s0.pt, s0.pace, s0.hist], 'no shortcut while a text field has the focus'); assert.equal(await page.$eval('#d117in', (e) => e.value), 'x.,O');
    // ... and a key that belongs to somebody else is theirs (22.11.2026: the first build took ↑ and ↓ in the capture phase, before
    // Lucia's chip menu and the grip of her message field saw them; AK40 and AK55 of lucia-ui.test.mjs failed). Three ways an
    // element keeps its keys, as in the editor: it stops the key (Lucia's window), it marks it as used (the Settings list), or
    // it is a dialog or a menu. A plain button with the focus keeps nothing.
    await page.evaluate(() => { window.__got = []; const add = (id, html, fn) => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.append(d); if (fn) d.addEventListener('keydown', fn); return d; };
      add('d117stop', '<button>stops</button>', (e) => { window.__got.push('stop:' + e.code); e.stopPropagation(); }); add('d117used', '<button>uses</button>', (e) => { if (/^Arrow/.test(e.code)) { window.__got.push('used:' + e.code); e.preventDefault(); } });
      add('d117menu', '<div role="menu"><button role="menuitem">item</button></div>'); add('d117dlg', '<div role="dialog"><button>in a dialog</button></div>'); add('d117plain', '<button>plain</button>'); window.ED.seek(4.5); });
    s0 = await st(page);
    for (const id of ['d117stop', 'd117used', 'd117menu', 'd117dlg']) { await page.focus('#' + id + ' button'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); if (id !== 'd117used') { await page.keyboard.press('KeyX'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyI'); await page.keyboard.up('Shift'); }
      s = await st(page); assert.deepEqual([s.pt, s.win, s.hist], [s0.pt, s0.win, s0.hist], 'focus in #' + id + ': the keys are not ours'); }   // (Shift+I then reaches the key map of editor.js, which reads it as I, as before D117)
    assert.deepEqual(await page.evaluate(() => window.__got), ['stop:ArrowDown', 'stop:ArrowUp', 'stop:KeyX', 'stop:ShiftLeft', 'stop:KeyI', 'used:ArrowDown', 'used:ArrowUp'], 'and their owners got them');
    await page.focus('#d117plain button'); await page.keyboard.press('ArrowDown'); assert.notEqual((await st(page)).pt, s0.pt, 'a plain button with the focus: ↓ still jumps'); await page.keyboard.press('KeyX'); assert.notEqual((await st(page)).win, null, 'and X still marks the clip'); await key(page, 'KeyX', ['Alt']);
    assert.deepEqual(errs, [], 'no script error');
  } finally { await browser.close(); await srv.close(); }
});

test('D117 page: the readouts, the ruler and the zoom: time code, no extra row, Alt+wheel at the pointer, Shift+wheel sideways, slider, Ctrl+= and Ctrl+-, Shift+Z, labels stay (AK-T18, AK-T20); readable in Light (AK-T19)', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv);
    await page.evaluate(() => window.ED.seek(12.5)); await sleep(120); assert.equal(await page.$eval('#tleTc', (e) => e.textContent), '12:12', 'the time code in seconds:frames'); assert.match(await page.$eval('#tm', (e) => e.textContent), /^12:12 \/ 30:00 · frame 300 · \d\.\d\dx$/, 'the readout of the tool row');
    const tmLook = await page.$eval('#tleTc', (e) => { const c = getComputedStyle(e), p = getComputedStyle(e.parentElement), r = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); return { size: parseFloat(c.fontSize), rest: parseFloat(p.fontSize), inBox: r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5 && r.right <= q.right + 0.5, cursor: p.cursor }; });
    assert.ok(tmLook.size >= 16 && tmLook.size > tmLook.rest + 2, 'a large time code: ' + JSON.stringify(tmLook)); assert.ok(tmLook.inBox, 'not clipped by its box'); assert.notEqual(tmLook.cursor, 'pointer', 'the readout stays information');
    // no row of its own: the controls sit in the label cells, the timeline is as high as without the module, every label cell as wide as before
    const cells = await page.evaluate(() => { const lab = document.querySelector('#tracks .lab'), sh = document.querySelector('#lCut'), q = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }; return { bar: !!document.querySelector('#tleBar'), time: q(lab), shots: q(sh), ruler: q(document.querySelector('#ruler'))[1], ctrk: q(document.querySelector('#ctrk'))[1], snapIn: !!lab.querySelector('#tleSnap'), zoomIn: !!lab.querySelector('#tleZoom'), takeIn: !!sh.querySelector('#tleTake'), over: [lab, sh].map((e) => e.scrollWidth > e.clientWidth + 1), d116: [...lab.querySelectorAll('.twl, .twx')].map((e) => getComputedStyle(e).display) }; });
    assert.equal(cells.bar, false, 'no bar above the tracks'); assert.deepEqual([cells.time[1], cells.shots[1]], [cells.ruler, cells.ctrk], 'the label cells are as high as their tracks: ' + JSON.stringify(cells)); assert.deepEqual([cells.time[0], cells.shots[0]], [128, 128]);
    assert.ok(cells.snapIn && cells.zoomIn && cells.takeIn, 'magnet and slider beside Time, the take readout under Shots'); assert.deepEqual(cells.over, [false, false], 'nothing runs over its cell'); assert.ok(cells.d116.every((d) => d === 'none'), 'one take readout, not two');
    const geo = () => page.evaluate(() => { const t = document.querySelector('#tracks'), r = document.querySelector('#ruler').getBoundingClientRect(), c = document.querySelector('#ruler canvas'), l = document.querySelector('#tracks .lab').getBoundingClientRect(); return { tz: window.ED.S.tz, sl: t.scrollLeft, rl: r.left, rw: r.width, cw: c.width, cl: c.getBoundingClientRect().left, lab: l.left, slider: +document.querySelector('#tleZoom').value, tl: t.getBoundingClientRect().left, tw: t.clientWidth }; });
    const g0 = await geo(); assert.equal(g0.tz, 1); assert.equal(g0.slider, 0);
    // Alt+wheel zooms and keeps the moment under the pointer where it is
    const px = g0.rl + g0.rw * 0.6, py = (await rect(page, '#strk')).y + 8, tUnder = (g) => ((px - g.rl) / g.rw) * 30;
    await page.mouse.move(px, py); await page.keyboard.down('Alt'); await page.mouse.wheel({ deltaY: -120 }); await page.keyboard.up('Alt'); await sleep(150);
    let g = await geo(); assert.ok(g.tz > 2.5, 'Alt+wheel zooms in: ' + g.tz); about(tUnder(g), 18, 0.25, 'the moment under the pointer stays'); assert.equal(g.lab, g0.lab, 'the track names stay where they are'); assert.ok(g.slider > 20, 'the slider follows');
    // Shift+wheel scrolls sideways
    await page.keyboard.down('Shift'); await page.mouse.wheel({ deltaY: 240 }); await page.keyboard.up('Shift'); await sleep(150); const g2 = await geo(); assert.ok(g2.sl > g.sl + 100, 'Shift+wheel scrolls: ' + g.sl + ' → ' + g2.sl); assert.equal(g2.lab, g0.lab);
    // the keys
    await key(page, 'KeyZ', ['Shift']); assert.equal((await geo()).tz, 1, 'Shift+Z fits the take'); await key(page, 'KeyZ', ['Shift']); about((await geo()).tz, g.tz, 0.01, 'Shift+Z again: the zoom before');
    await key(page, 'KeyZ', ['Shift']); await key(page, 'Equal', ['Control']); about((await geo()).tz, 1.6, 0.01, 'Ctrl+='); await key(page, 'Equal', ['Control']); await key(page, 'Minus', ['Control']); about((await geo()).tz, 1.6, 0.01, 'Ctrl+-');
    // the slider, and the ruler at 20x: only the visible stretch is drawn
    await page.$eval('#tleZoom', (e) => { e.value = 100; e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200); g = await geo(); about(g.tz, 20, 0.01, 'slider at the right end'); assert.ok(g.rw > 20000, 'the tracks are 20 takes wide');
    assert.ok(g.cw <= g.tw + 200, 'the ruler canvas is as wide as the view, not as the zoomed track: ' + g.cw); assert.ok(g.cl >= g.tl - 60 && g.cl <= g.tl + g.tw, 'and sits in the view');
    const inked = await page.evaluate(() => { const c = document.querySelector('#ruler canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++; return n; }); assert.ok(inked > 60, 'ticks and labels are drawn at 20x: ' + inked);
    await page.$eval('#tleZoom', (e) => { e.value = 0; e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150); assert.equal((await geo()).tz, 1, 'slider at the left end: the whole take');
    await page.evaluate(() => window.TWIN.set({ start: 8, len: 8 })); await sleep(100); const rows = await page.evaluate(() => [document.querySelector('#ruler').getBoundingClientRect().height, document.querySelector('#btrk, #ctrk').getBoundingClientRect().top]); await page.evaluate(() => window.TWIN.set(null)); await sleep(100);
    assert.deepEqual(rows, await page.evaluate(() => [document.querySelector('#ruler').getBoundingClientRect().height, document.querySelector('#btrk, #ctrk').getBoundingClientRect().top]), 'a take window moves no row');
    // Ctrl+wheel (upstream) still zooms
    await page.mouse.move(px, py); await page.keyboard.down('Control'); await page.mouse.wheel({ deltaY: -60 }); await page.keyboard.up('Control'); await sleep(120); assert.ok((await geo()).tz > 1.3, 'Ctrl+wheel'); await key(page, 'KeyZ', ['Shift']);
    assert.deepEqual(errs, [], 'no script error'); await page.close();
    // Light: the bar reads (text 4.5:1 against what is behind it), the magnet is kept across a reload
    const L = await openEditor(browser, srv, { theme: 'light', store: { 's3dbe-tl-snap': '0' } });
    const con = await L.page.evaluate(() => { const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, Lm = (p) => 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]), over = (a, b) => [0, 1, 2].map((k) => a[k] * a[3] + b[k] * (1 - a[3])).concat(1);
      const bg = (e) => { const stk = []; for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) { stk.push(c); if (c[3] >= 0.99) break; } } let o = rgb(getComputedStyle(document.body).backgroundColor); for (const c of stk.reverse()) o = over(c, o); return o; };
      return ['#tleTc', '#tm', '#tleTake'].map((s) => { const e = document.querySelector(s), a = Lm(over(rgb(getComputedStyle(e).color), bg(e))), b = Lm(bg(e)); return [s, +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)]; }); });
    for (const [sel, r] of con) assert.ok(r >= 4.5, 'Light: ' + sel + ' has ' + r + ':1');
    assert.equal(await L.page.evaluate(() => window.TLE.snap), false, 'the magnet setting survives a reload'); assert.equal(await L.page.$eval('#tleSnap', (e) => e.getAttribute('aria-pressed')), 'false');
    assert.deepEqual(L.errs, [], 'no script error in Light');
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- the band on the ruler (D116) as a clip, and its × without the module
test('D117 page: the take window band on the ruler drags like every clip: its ends and its bar snap (Alt and the magnet switch that off), a tooltip, Esc, one undo step, a double-click; readout and dimming follow', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const pps = await page.evaluate(() => window.__pps());
    const fresh = async (pt = 2) => { await page.evaluate((p) => { window.TWIN.set({ start: 8, len: 8 }); window.ED.seek(p); }, pt); await sleep(80); return st(page); };
    const ui = () => page.evaluate(() => ({ take: document.querySelector('#tleTake').textContent, dim: [...document.querySelectorAll('.tle-dim')].map((d) => [getComputedStyle(d).display, Math.round(d.getBoundingClientRect().width)]), band: Math.round(document.querySelector('#twin').getBoundingClientRect().width) }));
    // the end handle: whole frames, the nearest whole second, tooltip, one undo step; readout, dimming and band follow
    let s0 = await fresh(); assert.deepEqual(s0.win, { start: 8, len: 8 });
    const tipOut = await drag(page, mid(await rect(page, '#twin .h.r')), 2.04 * pps, { during: () => page.evaluate(() => { const e = document.querySelector('#tleTip'); return getComputedStyle(e).display === 'block' ? e.textContent : ''; }) });
    let s = await st(page); assert.deepEqual(s.win, { start: 8, len: 10 }, 'the end snapped to 18 s'); assert.equal(s.hist, s0.hist + 1, 'one undo step'); assert.match(tipOut, /Out\s*18:00\s*Δ\s*\+2:00\s*Take\s*10:00/, 'tooltip: ' + tipOut);
    let u = await ui(); assert.equal(u.take, 'Take 10:00 of 30:00'); assert.deepEqual(u.dim.map((d) => d[0]), ['block', 'block']); about(u.dim[0][1], 8 * pps, 3, 'dimmed before'); about(u.dim[1][1], 12 * pps, 3, 'dimmed behind'); about(u.band, 10 * pps, 3, 'the band');
    await undo(page); s = await st(page); assert.deepEqual(s.win, { start: 8, len: 8 }, 'Ctrl+Z takes the drag back'); assert.equal(s.hist, s0.hist); assert.equal((await ui()).take, 'Take 8:00 of 30:00');
    // the start handle snaps to the playhead, a line shows it; never under one second
    s0 = await fresh(10.5); const lineAt = await drag(page, mid(await rect(page, '#twin .h.l')), 2.44 * pps, { during: () => page.evaluate(() => { const l = document.querySelector('#tleLine'); return [getComputedStyle(l).display, l.dataset.kind]; }) });
    s = await st(page); assert.deepEqual(s.win, { start: 10.5, len: 5.5 }, 'the start on the playhead'); assert.deepEqual(lineAt, ['block', 'playhead']); assert.equal(s.hist, s0.hist + 1);
    await drag(page, mid(await rect(page, '#twin .h.l')), 20 * pps); assert.deepEqual((await st(page)).win, { start: 15, len: 1 }, 'at least one second');
    // the bar moves the whole window, the length stays; its end may snap too
    s0 = await fresh(19); const tipBar = await drag(page, mid(await rect(page, '#twin .b')), 2.94 * pps, { during: () => page.evaluate(() => document.querySelector('#tleTip').textContent) });
    s = await st(page); assert.deepEqual(s.win, { start: 11, len: 8 }, 'the end of the window on the playhead at 19 s'); assert.equal(s.hist, s0.hist + 1); assert.match(tipBar, /In\s*11:00\s*Δ\s*\+3:00\s*Take\s*8:00/, tipBar);
    await drag(page, mid(await rect(page, '#twin .b')), 40 * pps); assert.deepEqual((await st(page)).win, { start: 22, len: 8 }, 'the bar stops at the end of the take');
    // Alt during the drag and the magnet off: free, still on whole frames
    await fresh(19); await drag(page, mid(await rect(page, '#twin .b')), 2.94 * pps, { altLate: true }); s = await st(page); about(s.win.start, 10.94, 0.05, 'Alt: free'); assert.notEqual(s.win.start, 11); grid(s.win.start); assert.equal(s.win.len, 8);
    await fresh(19); await snapOff(page, true); await drag(page, mid(await rect(page, '#twin .h.r')), 2.94 * pps); s = await st(page); assert.notEqual(s.win.len, 11, 'magnet off: free'); about(s.win.len, 10.94, 0.05, 'magnet off'); grid(s.win.len); await snapOff(page, false);
    // Esc while dragging: as before, no undo step
    s0 = await fresh(); await drag(page, mid(await rect(page, '#twin .b')), 5 * pps, { esc: true }); s = await st(page); assert.deepEqual(s.win, { start: 8, len: 8 }, 'Esc: as before'); assert.equal(s.hist, s0.hist, 'Esc: no undo step'); assert.equal((await ui()).take, 'Take 8:00 of 30:00');
    // a click without a move changes nothing; a double-click is the whole take, one undo step
    const hr = mid(await rect(page, '#twin .h.r')); await click(page, hr); s = await st(page); assert.deepEqual([s.win, s.hist], [{ start: 8, len: 8 }, s0.hist], 'a click is nothing');
    await page.mouse.click(hr.x, hr.y, { clickCount: 2 }); await sleep(120); s = await st(page); assert.equal(s.win, null, 'double-click: the whole take'); assert.equal(s.hist, s0.hist + 1); u = await ui(); assert.equal(u.take, 'Take 30:00 of 30:00'); assert.deepEqual(u.dim.map((d) => d[0]), ['none', 'none']);
    await undo(page); assert.deepEqual((await st(page)).win, { start: 8, len: 8 }, 'and Ctrl+Z brings the window back');
    // with no window the handles stand at the ends of the take and open one
    await page.evaluate(() => window.TWIN.set(null)); await sleep(80); s0 = await st(page); const r0 = await rect(page, '#twin .h.r'); await drag(page, mid(r0), -12.02 * pps); s = await st(page); assert.deepEqual(s.win, { start: 0, len: 18 }, 'the end handle opens a window'); assert.equal(s.hist, s0.hist + 1);
    // the ruler beside the band still scrubs the playhead
    const rr = await rect(page, '#ruler'); await page.mouse.click(rr.x + 25 * pps, rr.y + 6); await sleep(80); about((await st(page)).pt, 25, 0.05, 'a click on the ruler puts the playhead there');
    assert.deepEqual(errs, [], 'no script error');
  } finally { await browser.close(); await srv.close(); }
});

test('D117 page: without the module the Time row keeps its height when a take window is set, the × is small and still gives the whole take, the band drags as before', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    for (const theme of ['nebula', 'light']) {
      const { page, errs } = await openEditor(browser, srv, { noModule: true, theme }); await sleep(400);
      assert.equal(await page.evaluate(() => !!window.TLE || !!document.querySelector('#tracks.tle')), false, 'the module is not there');
      const rows = () => page.evaluate(() => { const lab = document.querySelector('#tracks .lab'), x = lab.querySelector('.twx'), r = x.getBoundingClientRect(), tr = [...document.querySelectorAll('#tracks .trk')].slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top)); return { lab: Math.round(lab.getBoundingClientRect().height), ruler: Math.round(document.querySelector('#ruler').getBoundingClientRect().height), tops: tr, x: [getComputedStyle(x).display, Math.round(r.width), Math.round(r.height)], over: lab.scrollWidth > lab.clientWidth + 1, words: lab.querySelector('.twl').textContent }; });
      const a = await rows(); assert.equal(a.x[0], 'none', 'no × without a window'); assert.equal(a.lab, a.ruler);
      await page.evaluate(() => window.TWIN.set({ start: 8, len: 8 })); await sleep(120); const b = await rows();
      assert.equal(b.lab, a.lab, theme + ': the Time row keeps its height with a window (' + a.lab + ' px)'); assert.deepEqual(b.tops, a.tops, theme + ': no track moves'); assert.equal(b.over, false, 'the label does not run over its cell');
      assert.notEqual(b.x[0], 'none'); assert.ok(b.x[2] <= 18 && b.x[1] <= 20, theme + ': the × is small: ' + b.x[1] + ' x ' + b.x[2]); assert.match(b.words, /8\.0.16\.0 s/);
      // the simple drag of take-window.js still works (quarter seconds), and the × gives the whole take
      const pps = await page.evaluate(() => document.querySelector('#ruler').getBoundingClientRect().width / window.ED.lu.LEN());
      await drag(page, mid(await page.evaluate(() => { const r = document.querySelector('#twin .h.r').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })), 2.1 * pps);
      assert.deepEqual(await page.evaluate(() => window.TWIN.get()), { start: 8, len: 10 }, 'the band drags without the module');
      await page.click('#tracks .lab .twx'); await sleep(80); assert.equal(await page.evaluate(() => window.TWIN.get()), null, 'the × gives the whole take'); assert.equal((await rows()).lab, a.lab);
      assert.deepEqual(errs, [], 'no script error'); await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// D125: letter shortcuts follow the letter on the key cap, not the position of the key. On a German keyboard (QWERTZ) the
// key that says Z reports code "KeyY": Ctrl+Z ran Redo ("Nothing to redo") and Ctrl+Y ran Undo.
test('D125 page: Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z and Shift+Z follow the letter on a German keyboard, and still work on a US one', { timeout: 240000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv);
    const key = (o) => page.evaluate((o) => { window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o })); return document.querySelector('#toast').textContent; }, o);
    const keyDoc = (o) => page.evaluate((o) => { document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...o })); }, o);
    const n = () => page.evaluate(() => window.ED.exportAll()['editor-project.json'].camera.length), n0 = await n();
    await page.evaluate(() => { window.ED.seek(3.5); window.ED.setKeyHere(); window.ED.commit(); }); assert.equal(await n(), n0 + 1, 'one key more to undo');
    // German: the key cap Z is code KeyY, the key cap Y is code KeyZ
    assert.equal(await key({ key: 'z', code: 'KeyY', ctrlKey: true }), 'Undo'); assert.equal(await n(), n0);
    assert.equal(await key({ key: 'y', code: 'KeyZ', ctrlKey: true }), 'Redo'); assert.equal(await n(), n0 + 1);
    assert.equal(await key({ key: 'z', code: 'KeyY', ctrlKey: true }), 'Undo'); assert.equal(await key({ key: 'Z', code: 'KeyY', ctrlKey: true, shiftKey: true }), 'Redo'); assert.equal(await n(), n0 + 1);
    // US: unchanged
    assert.equal(await key({ key: 'z', code: 'KeyZ', ctrlKey: true }), 'Undo'); assert.equal(await key({ key: 'y', code: 'KeyY', ctrlKey: true }), 'Redo'); assert.equal(await n(), n0 + 1);
    // a layout without Latin letters (key is not a to z): the position decides, as before
    assert.equal(await key({ key: 'я', code: 'KeyZ', ctrlKey: true }), 'Undo'); assert.equal(await key({ key: 'я', code: 'KeyZ', ctrlKey: true, shiftKey: true }), 'Redo');
    // Shift+Z (the whole take in view) of the time line module, German key cap Z
    await page.evaluate(() => window.ED.zoomTo ? window.ED.zoomTo(4) : document.querySelector('#tleZoom') && (document.querySelector('#tleZoom').value = 60, document.querySelector('#tleZoom').dispatchEvent(new Event('input', { bubbles: true })))); await sleep(200);
    const z = () => page.evaluate(() => window.ED.S.tz); const z1 = await z(); assert.ok(z1 > 1.5, 'zoomed in first: ' + z1);
    await keyDoc({ key: 'Z', code: 'KeyY', shiftKey: true }); await sleep(200); assert.equal(await z(), 1, 'Shift+Z fits the take');
    await keyDoc({ key: 'Y', code: 'KeyZ', shiftKey: true }); await sleep(200); assert.equal(await z(), 1, 'the key cap Y is not Shift+Z');
    assert.deepEqual(errs, []);
  } finally { await browser.close(); srv.close(); }
});
