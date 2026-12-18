// UX round 7 (spec D47 to D52, AK63 to AK68): Resolve's form look everywhere (Christian's reference: Project Settings ·
// Master Settings): headings above boxes, a right-aligned label column, fields and dropdowns darker than their box and
// square (3 px), checkboxes with a check, radios with a dot, disabled greyed, flat pills only at a dialog's end. One set of
// tokens per theme (--f-*, --box-*, --label). Fork file. Needs Chrome or Edge (browser.mjs). The helper only runs for Lucia,
// with the tests' stand-in Claude Code (no model, no login, no money) on a free port; every other helper call is answered in
// the page. Never the real 5811/5812.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { ROOT, startBridge } from './helpers.mjs';
import { THEMES } from '../theme-ui.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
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
})()`;
const LIST = [{ id: 'street-pov', name: 'Street POV', scene: 'street', modified: '2026-11-19T20:00:00Z' }];
async function openEditor(browser, srv, { width = 1712, height = 1000, theme = 'grey', bridge = null, pid = 'street-pov' } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = [], reqs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame() && /editor=1/.test(fr.url())) reqs.length = 0; });
  await page.evaluateOnNewDocument((list, bridge, pid) => { if (bridge) window.BRIDGE_URL = bridge;
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } })), B = bridge || 'http://127.0.0.1:5812';
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u); if (!s.startsWith(B) && !s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      if (bridge && s.startsWith(bridge + '/api/lucia')) return f(u, o);   // only Lucia reaches the helper
      if (s.endsWith('/api/projects')) return j(bridge ? [{ id: pid, name: 'Round 7', scene: 'street-pov', modified: '2026-11-21T12:00:00Z' }] : list);
      return (o && /PUT|POST/.test(o.method || '')) ? j({ ok: true }) : j({}, 404); }; }, LIST, bridge, pid);
  await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v) => { localStorage.clear(); sessionStorage.clear(); for (const [k, x] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v })) localStorage.setItem(k, x); }, theme);
  await page.goto(`${srv.url}/index.html?editor=1&project=${pid}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && window.ED.draft && window.FW && window.TEINUI && ['#bDraftTop', '#toolStrip', '#shPages', '#spPop', '#tnGear', '#bMoves', '#ddView', '#iX'].every((s) => document.querySelector(s)), { timeout: 40000 }); await sleep(500);
  await page.evaluate(TOOLS);
  return { page, errs, reqs };
}const val = (page, sel) => page.$eval(sel, (e) => e.value);
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !!e.getClientRects().length && getComputedStyle(e).display !== 'none'; }, sel);
// ui-skin.css loads on the first pointer-down, key or click (D41) and gives windows and menus their look, among it the 3 px corners of buttons in a
// tool-row popup (without it shell.css's 6 px of the tool row shows). Under full-suite load it came later than a fixed sleep: wait for the sheet itself
const skinIn = (page) => page.waitForFunction(() => { const l = document.querySelector('#uiSkin'); return document.documentElement.classList.contains('ui-skin') && !!(l && l.sheet); }, { timeout: 15000 });
const setVal = (page, sel, v) => page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);

// ---------------------------------------------------------------- AK66: behaviour of the rebuilt forms (written before the rebuild, green before and after)
test('the rebuilt forms behave as before (AK66): ids, values, events, Tab order and keys in the inspector, Speed / timing, + Note and Camera moves', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv); const bad = [];
    await page.evaluate(() => window.ED.showTab('camera')); await sleep(150);
    // the inspector: every id of upstream's form is still there
    const IDS = ['iX', 'iY', 'iZ', 'iPan', 'iPanr', 'iTilt', 'iTiltr', 'iRoll', 'iRollr', 'iFov', 'iFovr', 'iMM', 'fOn', 'fOnL', 'fMode', 'fStopr', 'fStop', 'fDistr', 'fDist', 'fAmtr', 'fAmt', 'fKey', 'fDel', 'fPlane', 'fInfo', 'iLook', 'iLevel', 'iReset', 'iState', 'pKind', 'pAng', 'pDur', 'pAdd', 'tSubj', 'tAdd', 'iKey', 'iMulti', 'iBlock', 'iPace', 'iCut', 'iLayers', 'iScenes', 'iJump', 'iTrack'];
    const miss = await page.evaluate((ids) => ids.filter((i) => !document.getElementById(i)), IDS); if (miss.length) bad.push('inspector ids missing: ' + miss);
    // a value typed into Position X moves the camera there
    await setVal(page, '#iX', '1.25'); await page.evaluate(() => window.ED.renderOnce()); await sleep(100);
    const x = await page.evaluate(() => window.camRaw && window.camRaw.pos.x); if (!(Math.abs(x - 1.25) < 0.1)) bad.push('Position X did not move the camera: ' + x);
    // arrow up in a number field steps it; a letter there is no editor shortcut (K would set a key)
    const pan0 = +(await val(page, '#iPan')); await page.focus('#iPan'); await page.keyboard.press('ArrowUp'); await sleep(100);
    const pan1 = +(await val(page, '#iPan')); if (Math.abs(pan1 - pan0 - 1) > 0.51) bad.push(`ArrowUp in Pan: ${pan0} -> ${pan1}`);
    const k0 = await page.evaluate(() => window.ED.KL().length); await page.keyboard.press('k'); await sleep(100); if (await page.evaluate(() => window.ED.KL().length) !== k0) bad.push('K inside a number field set a key');
    // Tab walks the form in its order
    await page.focus('#iX'); await page.keyboard.press('Tab'); const tab1 = await page.evaluate(() => document.activeElement.id); await page.keyboard.press('Tab'); const tab2 = await page.evaluate(() => document.activeElement.id);
    if (tab1 !== 'iY' || tab2 !== 'iZ') bad.push(`Tab order X -> ${tab1} -> ${tab2}`);
    await page.evaluate(() => document.activeElement.blur());
    // Speed / timing: a slow-motion block at 0.25x, then its inspector block: speed, easing, delete
    await page.click('#ddSpeed'); await sleep(250); if (!(await shown(page, '#spPop'))) bad.push('Speed / timing did not open');
    await page.select('#sSlow', '0.25'); await page.click('#bSlow'); await sleep(250);
    await page.evaluate(() => window.ED.showTab('speed')); await sleep(150);
    if (await val(page, '#bSp').catch(() => null) !== '0.25') bad.push('slow block speed ' + await val(page, '#bSp').catch(() => 'none'));
    await setVal(page, '#bSp', '0.5'); await sleep(150); if (await val(page, '#bSp') !== '0.5') bad.push('speed change ' + await val(page, '#bSp'));
    await page.select('#bPre', 'linear'); await sleep(150); if (await val(page, '#bPre') !== 'linear') bad.push('easing ' + await val(page, '#bPre'));
    const ids2 = await page.evaluate(() => ['bSp', 'bT', 'bD', 'bIn', 'bOut', 'bPre', 'bGoB', 'bDelB'].filter((i) => !document.getElementById(i))); if (ids2.length) bad.push('speed block ids missing: ' + ids2);
    await page.click('#bDelB'); await sleep(150); if (await page.$eval('#iBlock', (e) => e.innerHTML.trim())) bad.push('Delete block left the block');
    // freeze for 2 s, then a camera hold
    await page.click('#ddSpeed'); await sleep(250); await page.$eval('#nFrz', (e) => { e.value = '2'; }); await page.click('#bFrz'); await sleep(250);
    if (await val(page, '#bSp').catch(() => null) !== '0' || await val(page, '#bD').catch(() => null) !== '2.00') bad.push('freeze: ' + await val(page, '#bSp').catch(() => '-') + ' ' + await val(page, '#bD').catch(() => '-'));
    await page.click('#bDelB'); await sleep(150);
    await page.click('#ddSpeed'); await sleep(250); await page.click('#bHold'); await sleep(250);
    if (await val(page, '#hKind').catch(() => null) !== 'hold') bad.push('hold: ' + await val(page, '#hKind').catch(() => 'none'));
    if (await page.$('#hDel')) { await page.click('#hDel'); await sleep(150); }
    // + Note: every field, Ctrl+Enter saves, Esc closes
    await page.evaluate(() => window.ED.closePops && window.ED.closePops());
    const n0 = await page.evaluate(() => window.NT.list().length);
    await page.click('#bNote'); await sleep(300); if (!(await shown(page, '#npop'))) bad.push('+ Note did not open');
    const nids = await page.evaluate(() => ['nA', 'nB', 'nT', 'nSc', 'nD', 'nX', 'nS', 'nAuto'].filter((i) => !document.getElementById(i)).concat(document.querySelectorAll('#npop input[name=nty]').length === 2 ? [] : ['radios'])); if (nids.length) bad.push('note ids missing: ' + nids);
    await page.$eval('#npop input[name=nty][value=prompt]', (e) => { e.click(); }); await sleep(100);
    if (await shown(page, '#nScRow') || !(await shown(page, '#nAuRow'))) bad.push('What happens did not swap Apply to for Auto-write');
    await page.$eval('#npop input[name=nty][value=camera]', (e) => { e.click(); }); await sleep(100);
    await page.focus('#nT'); await page.keyboard.type('Round 7 behaviour note'); await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control'); await sleep(250);
    if (await page.evaluate(() => window.NT.list().length) !== n0 + 1) bad.push('Ctrl+Enter did not save the note'); if (await shown(page, '#npop')) bad.push('saving did not close the note');
    const saved = await page.evaluate(() => window.NT.list().find((n) => n.text === 'Round 7 behaviour note')); if (!saved || saved.type !== 'camera') bad.push('saved note ' + JSON.stringify(saved));
    await page.click('#bNote'); await sleep(300); await page.focus('#nT'); await page.keyboard.press('Escape'); await sleep(200); if (await shown(page, '#npop')) bad.push('Esc did not close the note');
    await page.evaluate(() => window.NT.setList(window.NT.list().filter((n) => n.text !== 'Round 7 behaviour note')));
    // Camera moves: start at the playhead, strength, mirror, kept; Esc closes
    await page.click('#bMoves'); await sleep(300); if (!(await shown(page, '#mvP'))) bad.push('Camera moves did not open');
    const mids = await page.evaluate(() => ['mvName', 'mvSubj', 'mvStr', 'mvMir', 'mvS', 'mvSV'].filter((i) => !document.getElementById(i))); if (mids.length) bad.push('moves ids missing: ' + mids);
    await page.click('#mvP [data-at=playhead]'); await sleep(150);
    if (!(await page.$eval('#mvP [data-at=playhead]', (e) => e.classList.contains('on')))) bad.push('Playhead not on');
    await page.$eval('#mvS', (e) => { e.value = '50'; e.dispatchEvent(new Event('input', { bubbles: true })); }); if (await page.$eval('#mvSV', (e) => e.textContent) !== '50%') bad.push('strength label');
    await page.click('#mvMir'); await sleep(100);
    const O = await page.evaluate(() => JSON.parse(localStorage.getItem('pov-moves-ui') || '{}')); if (O.at !== 'playhead' || O.strength !== 50 || O.mirror !== true) bad.push('moves options kept ' + JSON.stringify(O));
    await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Escape'); await sleep(200); if (await shown(page, '#mvP')) bad.push('Esc did not close Camera moves');
    if (errs.length) bad.push(...errs);
    assert.deepEqual(bad, []);
    await page.close();
  } finally { await browser.close(); await srv.close(); }
});

// in the page: one form, every visible box in it: heading above (outside) the box; fields darker than their box (1.15:1),
// text 4.5:1 on the field, corners at most 3 px; checkboxes and radios 14 px with an edge 3:1; labels right-aligned in one
// column, 4.5:1 on the box; buttons square (3 px) unless they are a dialog's closing pill
const FORM = `window.__form = (scope) => {
  const out = [], n = { fill: 99, text: 99, label: 99, edge: 99, boxes: 0, fields: 0 }, root = document.querySelector(scope); if (!root) return { out: ['no ' + scope], n };
  const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'), id = (e) => e.id || e.name || e.className || e.tagName, low = (k, v) => { n[k] = Math.min(n[k], +v.toFixed(2)); };
  for (const bx of root.querySelectorAll('.bx')) { if (!vis(bx)) continue; n.boxes++;
    const box = window.__bg(bx), br = bx.getBoundingClientRect(), h = bx.previousElementSibling;
    if (!h || !h.matches('.bh, h4, summary')) out.push('a box without its heading: ' + (bx.textContent || '').trim().slice(0, 30));
    else if (h.getBoundingClientRect().bottom > br.top + 0.5) out.push('heading inside its box: ' + h.textContent.trim());
    for (const f of bx.querySelectorAll('input:not([type=range], [type=checkbox], [type=radio], [type=hidden]), select, textarea')) { if (!vis(f) || f.disabled) continue; n.fields++;
      const cs = getComputedStyle(f), fill = window.__rgb(cs.backgroundColor), r = window.__ratio(fill, box), t = window.__ratio(window.__rgb(cs.color), fill); low('fill', r); low('text', t);
      if (!(window.__L(fill) < window.__L(box)) || r < 1.15) out.push(id(f) + ' fill against its box ' + r.toFixed(2)); if (t < 4.5) out.push(id(f) + ' text ' + t.toFixed(2));
      if (parseFloat(cs.borderTopLeftRadius) > 3) out.push(id(f) + ' corners ' + cs.borderTopLeftRadius); }
    for (const f of bx.querySelectorAll('input[type=checkbox], input[type=radio]')) { const cs = getComputedStyle(f); if (!vis(f) || +cs.opacity === 0) continue;
      const e = window.__ratio(window.__rgb(cs.borderTopColor), box); low('edge', e); if (e < 3) out.push(id(f) + ' edge ' + e.toFixed(2)); if (Math.abs(f.getBoundingClientRect().width - 14) > 0.5) out.push(id(f) + ' size ' + f.getBoundingClientRect().width); }
    const labs = [...bx.querySelectorAll(':scope > .r > label:first-child, :scope > div > .r > label:first-child, :scope > .sr > .sl')].filter((l) => vis(l) && !l.querySelector('input') && l.textContent.trim());
    for (const l of labs) { const cs = getComputedStyle(l), v = window.__ratio(window.__rgb(cs.color), box); if (!l.closest('.r, .sr').querySelector(':disabled')) { low('label', v); if (v < 4.5) out.push('label ' + l.textContent.trim() + ' ' + v.toFixed(2)); }
      if (!(cs.textAlign === 'right' || cs.justifyContent === 'flex-end')) out.push('label ' + l.textContent.trim() + ' not right-aligned'); }
    const rights = labs.map((l) => l.getBoundingClientRect().right); if (rights.length > 1 && Math.max(...rights) - Math.min(...rights) > 1) out.push('labels not in one column: ' + labs.map((l) => l.textContent.trim()).join('|')); }
  for (const b of root.querySelectorAll('button')) { if (!vis(b) || b.matches('.fw-x, .hx, .hx2, .lu-x, .lu-i, .lu-avb')) continue; const r = parseFloat(getComputedStyle(b).borderTopLeftRadius);
    if (b.matches('.pill') ? r < 10 : r > 3) out.push((b.matches('.pill') ? 'pill ' : 'button ') + (b.id || b.textContent.trim().slice(0, 20)) + ' corners ' + r); }
  return { out, n }; }`;
const closeAll = (page) => page.evaluate(() => { for (const w of window.FW.windows()) if (w.open) { const el = [...document.querySelectorAll('.fw')].find((e) => e._fw && e._fw.key === w.key); if (el) el._fw.close(); } if (window.ED.closePops) window.ED.closePops(); });

// ---------------------------------------------------------------- AK63, AK64, AK65, AK67
test('Resolve\'s form in five themes (AK63 to AK67): tokens; headings above boxes; fields darker than their box; labels in one right-aligned column; square fields and buttons, pills only at a dialog\'s end; Save greyed until a change; a 1 px focus ring 3:1', { timeout: 420000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const PID = 'zz-round7-' + process.pid, pdir = path.join(ROOT, 'projects', PID), home = fs.mkdtempSync(path.join(os.tmpdir(), 'round7-'));
  fs.mkdirSync(pdir, { recursive: true }); fs.writeFileSync(path.join(pdir, 'project.json'), JSON.stringify({ v: 1, id: PID, name: 'Round 7', scene: 'street-pov', created: new Date().toISOString() }));
  const srv = await staticServer(), b = await startBridge({ LUCIA_CLAUDE: path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), LUCIA_HOME: home, LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off', ALLOW_ORIGINS: srv.url });
  try {
    const fails = {}, nums = {}, toks = {};
    for (const { id } of THEMES) {
      const { page, errs } = await openEditor(browser, srv, { theme: id, bridge: b.base, pid: PID }); const bad = [], low = {}; await page.evaluate(FORM);
      const note = (where, r) => { bad.push(...r.out.map((x) => where + ': ' + x)); for (const [k, v] of Object.entries(r.n)) if (k !== 'boxes' && k !== 'fields' && v < 99) low[k] = Math.min(low[k] ?? 99, v); return r.n; };
      // the tokens
      toks[id] = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return Object.fromEntries(['--f-radius', '--f-bg', '--f-border', '--f-text', '--f-edge', '--box-bg', '--box-border', '--label'].map((k) => [k, cs.getPropertyValue(k).trim()])); });
      for (const [k, v] of Object.entries(toks[id])) if (!v) bad.push('token ' + k + ' empty'); if (toks[id]['--f-radius'] !== '3px') bad.push('--f-radius ' + toks[id]['--f-radius']);
      // the inspector: camera, the speed block, tracking (scenes), layers
      await page.evaluate(() => window.ED.showTab('camera')); await sleep(200);
      const cam = note('inspector camera', await page.evaluate(() => window.__form('#insp'))); if (cam.boxes < 6 || cam.fields < 8) bad.push('inspector camera: ' + JSON.stringify(cam));
      await page.click('#ddSpeed'); await skinIn(page).catch(() => bad.push('ui-skin.css was not in 15 s after the first click')); await sleep(350);   // the first input of the page: it starts the skin
      const sp = note('Speed / timing', await page.evaluate(() => window.__form('#spPop')));
      const heads = await page.$$eval('#spPop > .bh', (l) => l.map((h) => h.textContent)); if (heads.join('|') !== 'Time (everything)|Stop for|Graph' || sp.boxes !== 3) bad.push('Speed / timing boxes ' + heads.join('|'));
      await page.select('#sSlow', '0.25'); await page.click('#bSlow'); await sleep(250); await page.evaluate(() => window.ED.showTab('speed')); await sleep(200);
      const blk = note('inspector speed block', await page.evaluate(() => window.__form('#insp'))); if (blk.fields < 5) bad.push('speed block fields ' + blk.fields);
      await page.click('#bDelB'); await sleep(150); await page.evaluate(() => window.ED.showTab('layers')); await sleep(150); note('inspector layers', await page.evaluate(() => window.__form('#insp')));
      await page.evaluate(() => window.ED.showTab('scenes')); await sleep(150); note('inspector scenes', await page.evaluate(() => window.__form('#insp'))); await page.evaluate(() => window.ED.showTab('camera'));
      // + Note: two boxes, Cancel and Save the only pills
      await page.click('#bNote'); await sleep(350); const np = note('+ Note', await page.evaluate(() => window.__form('#npop'))); if (np.boxes !== 2) bad.push('+ Note boxes ' + np.boxes);
      const pills = await page.$$eval('#npop .pill', (l) => l.map((x) => x.id)); if (pills.join() !== 'nX,nS') bad.push('+ Note pills ' + pills); await closeAll(page); await sleep(200);
      // Camera moves
      await page.click('#bMoves'); await sleep(350); const mv = note('Camera moves', await page.evaluate(() => window.__form('#mvP'))); if (mv.boxes !== 2) bad.push('Camera moves boxes ' + mv.boxes);
      if (await page.$eval('#mvP .seg', (e) => parseFloat(getComputedStyle(e).borderTopLeftRadius)) > 3) bad.push('Camera moves: rounded segment'); await closeAll(page); await sleep(200);
      // Settings: every category; Save greyed until something changes, Cancel takes it back
      await page.click('#tnGear'); await sleep(500);
      for (const c of ['video', 'mcp', 'editor', 'about']) { await page.click('#tsC-' + c); await sleep(120); note('Settings ' + c, await page.evaluate(() => window.__form('#tnSetPanel'))); }
      if (!(await page.$eval('#tsOk', (e) => e.disabled))) bad.push('Settings: Save not greyed before a change');
      await page.click('#tsC-editor'); await sleep(150); await page.click('#tsFollow'); await sleep(300); if (await page.$eval('#tsOk', (e) => e.disabled)) bad.push('Settings: Save still greyed after a change');
      await page.click('#tsFollow'); await sleep(300); if (!(await page.$eval('#tsOk', (e) => e.disabled))) bad.push('Settings: Save not greyed again when the change is undone');
      const sp2 = await page.$$eval('#tnSetPanel .pill', (l) => l.map((x) => x.id)); if (sp2.join() !== 'tsCancel,tsOk') bad.push('Settings pills ' + sp2);
      await page.click('#tsCancel'); await sleep(250);
      // Lucia: square chips, Send a pill, her field darker than the strip under it
      await page.click('#bAssist'); await page.waitForFunction(() => { const x = document.querySelector('#luWin'); return x && getComputedStyle(x).display === 'flex' && !x.querySelector('.st-loading'); }, { timeout: 15000 }); await sleep(300);
      const lu = await page.evaluate(() => { const q = (s) => document.querySelector('#luWin ' + s), r = (s) => parseFloat(getComputedStyle(q(s)).borderTopLeftRadius), ta = q('textarea'), fill = window.__rgb(getComputedStyle(ta).backgroundColor), strip = window.__bg(q('.lu-in'));
        return { chip: r('.lu-chip'), newChat: r('.lu-new'), compact: r('.lu-cmp'), field: r('textarea'), send: r('.lu-send'), sendPill: q('.lu-send').matches('.pill'), fill: window.__ratio(fill, strip), darker: window.__L(fill) < window.__L(strip), text: window.__ratio(window.__rgb(getComputedStyle(ta).color), fill) }; });
      for (const k of ['chip', 'newChat', 'compact', 'field']) if (lu[k] > 3) bad.push('Lucia ' + k + ' corners ' + lu[k]); if (!lu.sendPill || lu.send < 10) bad.push('Lucia Send not a pill');
      if (!lu.darker || lu.fill < 1.15 || lu.text < 4.5) bad.push('Lucia field ' + JSON.stringify(lu)); low.luciaField = +lu.fill.toFixed(2); await closeAll(page); await sleep(200);
      // the focus ring: 1 px in the focus colour, 3:1 against the field and its box
      await page.focus('#iY'); await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await sleep(100);
      const ring = await page.evaluate(() => { const e = document.activeElement, cs = getComputedStyle(e), c = window.__rgb(cs.outlineColor); return { id: e.id, w: parseFloat(cs.outlineWidth), st: cs.outlineStyle, field: window.__ratio(c, window.__rgb(cs.backgroundColor)), box: window.__ratio(c, window.__bg(e.closest('.bx'))) }; });
      if (ring.id !== 'iX' || ring.st === 'none' || ring.w < 1 || ring.field < 3 || ring.box < 3) bad.push('focus ring ' + JSON.stringify(ring)); low.focus = +Math.min(ring.field, ring.box).toFixed(2);
      // the tool row keeps its own corners (not part of this round)
      if (await page.$eval('#toolStrip button', (e) => getComputedStyle(e).borderTopLeftRadius) === '3px') bad.push('the tool row took the square corners');
      if (errs.length) bad.push(...errs); nums[id] = low; if (bad.length) fails[id] = bad; await page.close();
    }
    console.log('# form tokens per theme: ' + JSON.stringify(toks));
    console.log('# lowest per theme [fill against its box, field text, label, checkbox edge, focus ring, Lucia field]: ' + JSON.stringify(nums));
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await b.stop(); await srv.close(); fs.rmSync(pdir, { recursive: true, force: true }); fs.rmSync(home, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- AK64 (narrowest inspector)
test('the inspector at its narrowest (AK64): at 240 px the label column shrinks and no field, dropdown or button is cut', { timeout: 180000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return;
  const srv = await staticServer();
  try {
    const out = [], widths = {};
    for (const w of [240, 320]) {
      const { page, errs } = await openEditor(browser, srv, { width: 1280, height: 800, theme: 'grey' });
      await page.evaluate((w) => { window.ED.setInspW(w); window.ED.onResize(); }, w); await sleep(300);
      const cut = async (tab) => { await page.evaluate((t) => window.ED.showTab(t), tab); await sleep(200);
        return page.evaluate((tab) => { const insp = document.querySelector('#insp'), bad = []; if (insp.scrollWidth > insp.clientWidth + 1) bad.push(tab + ': the panel scrolls sideways ' + insp.scrollWidth + ' > ' + insp.clientWidth);
          for (const bx of insp.querySelectorAll('.bx')) { if (!bx.getClientRects().length) continue; const r = bx.getBoundingClientRect();
            for (const e of bx.querySelectorAll('input, select, button, textarea, canvas')) { if (!e.getClientRects().length || +getComputedStyle(e).opacity === 0) continue; const q = e.getBoundingClientRect();
              if (q.right > r.right - 1 + 0.5 || q.left < r.left) bad.push(`${tab}: ${e.id || e.textContent.trim().slice(0, 16) || e.tagName} cut (${Math.round(q.left)}..${Math.round(q.right)} in ${Math.round(r.left)}..${Math.round(r.right)})`);
              if (e.matches('input:not([type=checkbox], [type=radio], [type=range]), select') && q.width < 36) bad.push(`${tab}: ${e.id} only ${Math.round(q.width)} px`); } }
          const lab = insp.querySelector('.bx > .r > label:first-child'); return { bad, label: lab ? Math.round(lab.getBoundingClientRect().width) : 0, inner: Math.round(insp.querySelector('.bx').getBoundingClientRect().width) }; }, tab); };
      const cam = await cut('camera'); out.push(...cam.bad.map((x) => w + ' px ' + x)); widths[w] = { box: cam.inner, label: cam.label };
      await page.click('#ddSpeed'); await sleep(300); await page.select('#sSlow', '0.25'); await page.click('#bSlow'); await sleep(250);
      for (const tab of ['speed', 'scenes', 'layers']) out.push(...(await cut(tab)).bad.map((x) => w + ' px ' + x));
      await page.evaluate(() => { window.ED.showTab('camera'); const k = window.ED.KL(); if (!k.length) window.ED.setKeyHere(); window.ED.selectKey(window.ED.KL()[0]); }); await sleep(250);
      out.push(...(await cut('camera')).bad.map((x) => w + ' px (key selected) ' + x));
      if (errs.length) out.push(...errs); await page.close();
    }
    console.log('# inspector widths [box, label column]: ' + JSON.stringify(widths));
    assert.deepEqual(out, []); assert.ok(widths[240].label < widths[320].label, 'the label column shrinks: ' + JSON.stringify(widths));
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK68
test('budgets (AK68): the start layer within 150 KiB (D27, raised in round 8), the round 7 rules where they belong, every changed spot in Sirio\'s files marked', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size, read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const start = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'].reduce((n, f) => n + size(f), 0) + size('brand/lucia-si_48.png');
  console.log(`start layer with Lucia's avatar (2x): ${start} B of 153600; ui-skin.css ${size('ui-skin.css')} B, settings-ui.css ${size('settings-ui.css')} B, lucia-ui.js ${size('lucia-ui.js')} B, editor.js ${size('editor.js')} B`);
  assert.ok(start <= 150 * 1024, 'start layer ' + start); assert.ok(size('ui-skin.css') <= 12 * 1024); assert.ok(size('settings-ui.css') <= 12 * 1024); assert.ok(size('lucia-ui.js') <= 40 * 1024);
  const th = read('theme.css'); for (const k of ['--f-radius', '--f-bg', '--f-border', '--f-text', '--f-edge', '--box-bg', '--box-border', '--label']) assert.match(th, new RegExp(':root \\{[^}]*' + k + ':'), 'base token ' + k);
  for (const id of ['nebula', 'grey', 'black', 'light', 'sepia']) { const i = th.indexOf(`html[data-theme="${id}"] {`), blk = th.slice(i, th.indexOf('}', i)); assert.match(blk, /--f-bg:/, id + ' sets its field fill'); }
  assert.doesNotMatch(read('ui-skin.css'), /input\[type=number\], input\[type=text\]/, 'the round 6 field rules are gone (one place: theme.css)');
  const ed = read('editor.js'); for (const k of ['fork (D48, AK64)', 'fork (D48)', 'fork (D49, AK65)', 'fork (D49)']) assert.ok(ed.includes(k), 'editor.js marks ' + k);
  assert.match(read('moves.js'), /fork \(D49, AK65\)/); assert.match(read('draft.js'), /fork \(D47\)/);
  // fork.5: theme-pages.css loads after theme.css with the same specificity, so a `background:` shorthand there wiped the
  // Nebula glow and dot grid on the start screen. Colour only there; the dots stay visible (alpha >= .3).
  const pages = read('theme-pages.css'); assert.match(pages, /html\[data-theme\] #st \{ background-color:/); assert.doesNotMatch(pages, /#st \{ background:/, 'no background shorthand on #st');
  assert.match(th, /radial-gradient\(circle, rgba\(170, 190, 255, \.3\) 0 1\.1px/, 'Nebula dot grid alpha .3 (start screen; the work surfaces take .18 since round 8, D53)');
  assert.match(read('theme-ui.js'), /CSS_V = '21'/); assert.match(read('shell.js'), /CSS_V = '14'/); assert.match(read('package.json'), /"version": "0\.18\.1"/);   // round 11
});