// Takes the pictures of the handbook from a running sandbox (node docs/handbook/build/sandbox.mjs in a second window).
//   node docs/handbook/build/shoot.mjs                 -> every picture into docs/handbook/img/
//   node docs/handbook/build/shoot.mjs editor cast     -> only these
//
// What it does, in order:
//   1. three neutral demo assets in the sandbox's asset folder (pictures cut from stills of the example scenes, with ffmpeg)
//   2. one demo scene from the template "Hero arc" (a new folder under projects/; removed again at the end)
//   3. the pictures, 1440 x 900, as JPEG
// Privacy: before every picture, scene tiles of the user's own scenes are hidden (PRIVATE below) and a guard reads every
// text visible in the viewport. A private name, a key fragment or a local path stops the script instead of saving the picture.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const OUT = path.join(ROOT, 'docs', 'handbook', 'img');
const PAGE = process.env.HANDBOOK_URL || 'http://localhost:5821/';
const BRIDGE = process.env.HANDBOOK_BRIDGE || 'http://127.0.0.1:5822';
const TMP = path.join(os.tmpdir(), '3dbe-handbook-shots');
const W = 1440, H = 900;
// Your own names stay on your computer: private.local.txt next to this script (ignored by git), one pattern per line.
//   scene: <pattern>   a scene tile or list entry whose visible name matches is hidden before a picture
//   stop: <pattern>    a picture that would show it is not saved (your name, user name, people, paths)
// Patterns are regular expressions, case is ignored. Without the file only the generic guard below runs.
const local = (() => { try { return fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'private.local.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')); } catch (e) { return []; } })();
const pick = (k) => local.filter((l) => l.startsWith(k + ':')).map((l) => l.slice(k.length + 1).trim()).filter(Boolean);
const PRIVATE = new RegExp(pick('scene').join('|') || '(?!)', 'i');
// the guard: a key, a masked key that is not masked any more, a Windows path, plus your own stop patterns
const GUARD = new RegExp([...pick('scene'), ...pick('stop'), '\\b[A-Z]:\\\\', '••(?!··)\\w{2,}', 'sk_(live|test)_\\w+'].join('|'), 'i');
const only = process.argv.slice(2);
const want = (n) => !only.length || only.includes(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { launchBrowser } = await import(new URL('../../../browser.mjs', import.meta.url));
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

// ---- 1. demo pictures for the assets, cut from stills of the example scenes
const cut = (src, crop, name) => { const f = path.join(TMP, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(ROOT, src), '-vf', crop, '-q:v', '3', f]); return f; };
const pics = {
  farmer: cut('projects/high-angle/thumb.png', 'crop=420:720:170:0', 'farmer.jpg'),
  farm: cut('projects/high-angle/thumb.png', 'scale=1280:720', 'farm.jpg'),
  scooter: cut('projects/ease-to-a-stop/thumb.png', 'crop=640:420:320:170', 'scooter.jpg'),
};

const browser = await launchBrowser(['--window-size=' + W + ',' + H]);
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message || e)));
page.on('dialog', (d) => d.dismiss());

const go = async (url, wait = 2500) => { await page.goto(new URL(url, PAGE).href, { waitUntil: 'load', timeout: 60000 }); await sleep(wait); };
const click = async (text, sel = 'button') => {   // click the visible element whose own text is exactly this
  const ok = await page.evaluate((t, s) => { const b = [...document.querySelectorAll(s)].find((x) => x.offsetParent && (x.innerText || '').trim() === t); if (b) b.click(); return !!b; }, text, sel);
  if (!ok) throw new Error('not found: ' + text); await sleep(700); };
const tab = async (name) => { const ok = await page.evaluate((t) => { const b = [...document.querySelectorAll('[role=tab]')].find((x) => (x.innerText || '').trim().startsWith(t)); if (b) b.click(); return !!b; }, name); if (!ok) throw new Error('no tab: ' + name); await sleep(700); };
const clickSel = async (sel) => { const ok = await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, sel); if (!ok) throw new Error('not found: ' + sel); await sleep(700); };
const tidy = () => page.evaluate((rx) => {   // hide the user's own scenes; mask what is left of a key
  const re = new RegExp(rx, 'i');
  for (const el of document.querySelectorAll('button, a, li, article, [role=listitem], .tile, .card')) {
    if (el.offsetParent && el.innerText && el.innerText.length < 300 && re.test(el.innerText)) el.style.display = 'none'; }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = walk.nextNode())) if (/••\w/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/••\w+/g, '••··');
}, PRIVATE.source);
const guard = () => page.evaluate((rx) => {   // every text node that is visible inside the viewport
  const re = new RegExp(rx, 'i'), hits = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = walk.nextNode())) { const t = n.nodeValue; if (!t || !re.test(t)) continue; const el = n.parentElement; if (!el || !el.offsetParent) continue;
    const st = getComputedStyle(el); if (st.visibility === 'hidden' || +st.opacity === 0) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (b.width && b.height && b.bottom > 0 && b.right > 0 && b.top < innerHeight && b.left < innerWidth) hits.push(t.trim().slice(0, 80)); }
  return hits; }, GUARD.source);
const shot = async (name, clip) => {
  await tidy(); await sleep(400);
  const hits = await guard(); if (hits.length) throw new Error('STOP, the picture "' + name + '" would show: ' + hits.join(' | '));
  const png = path.join(TMP, name + '.png'); await page.screenshot({ path: png, clip: clip || { x: 0, y: 0, width: W, height: H } });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-q:v', '4', path.join(OUT, name + '.jpg')]);
  console.log('  ' + name + '.jpg'); };
const api = (p, method = 'GET', body) => page.evaluate(async (u, m, b) => { const r = await fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: b == null ? undefined : JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; }, BRIDGE + p, method, body);
const upload = (slug, file) => page.evaluate(async (u, b64, name) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const r = await fetch(u + '?name=' + encodeURIComponent(name), { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: bin }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }, BRIDGE + '/api/characters/' + slug + '/media', fs.readFileSync(file).toString('base64'), path.basename(file));

let demo = null;
try {
  await go(PAGE);
  // ---- assets (only into the sandbox: the helper refuses an asset folder outside it only if S3DBE_TEST is off, so check first)
  const info = await api('/api/info'); if (!/3dbe-handbook/.test(String(info.drafts || ''))) throw new Error('This helper is not the sandbox (drafts in ' + info.drafts + '). Start docs/handbook/build/sandbox.mjs first.');
  const have = (await api('/api/characters')).characters || (await api('/api/characters'));
  const list = Array.isArray(have) ? have : have.list || [];
  const mk = async (name, kind, look, clothing, file) => { let c = list.find((x) => x.name === name); if (!c) { c = await api('/api/characters', 'POST', { name, kind }); await api('/api/characters/' + c.slug, 'POST', { look }); if (clothing) await api('/api/characters/' + c.slug, 'POST', { clothing }); await upload(c.slug, file); } return c; };
  await mk('Farmer', 'person', 'A farmer in his sixties, weathered face, grey stubble, broad shoulders.', 'Faded blue overalls over a checked shirt, a straw hat, muddy boots.', pics.farmer);
  await mk('Farm at dusk', 'place', 'A red barn with a white-framed door, a silo and a wooden fence, at dusk.', '', pics.farm);
  await mk('Delivery scooter', 'object', 'A small red delivery scooter with a box on the back.', '', pics.scooter);

  // ---- the demo scene
  demo = await api('/api/projects/from-template', 'POST', { template: 'hero-arc' });
  const ED = 'index.html?editor=1&project=' + encodeURIComponent(demo.id) + '&at=' + (demo.at || 24);
  console.log('demo scene: ' + demo.id);

  // ---- first start: the welcome window, then it is marked as seen (and the editor tour too); the demo scene gets a take window
  if (want('welcome')) await shot('welcome');
  await page.evaluate((id) => { localStorage.setItem('pov-welcome-v1', '1'); localStorage.setItem('pov-editor-seen', '1'); localStorage.setItem('pov-tour-v1', '1'); localStorage.setItem('s3dbe-twin-' + id, JSON.stringify({ start: 21, len: 9 })); }, demo.id);

  // ---- start screen
  await go(PAGE, 3500);
  if (want('start')) await shot('start');
  if (want('scenes')) { await tab('My scenes'); await page.evaluate(() => document.querySelector('[role=tablist]').scrollIntoView()); await sleep(800); await shot('scenes'); }
  if (want('assets')) { await tab('Assets'); await page.evaluate(() => document.querySelector('[role=tablist]').scrollIntoView()); await sleep(800); await shot('assets');
    await page.evaluate(() => { const t = [...document.querySelectorAll('#chrGrid *')].find((x) => x.offsetParent && (x.innerText || '').trim().startsWith('Farmer')); (t.closest('button, [data-slug], .tile, article') || t).click(); }); await sleep(1200);
    await page.evaluate(() => document.querySelector('#chrName') && document.querySelector('#chrName').scrollIntoView({ block: 'center' })); await sleep(500); await shot('asset-open'); }
  if (want('templates')) { await go(PAGE, 2500); await tab('Template Library'); await page.evaluate(() => document.querySelector('[role=tablist]').scrollIntoView()); await sleep(1500); await shot('templates'); }

  // ---- editor
  const edit = async () => { await go(ED, 6000); await page.evaluate(() => { if (window.TWIN) window.TWIN.load({ start: 21, len: 9 }); }); await sleep(800); };
  await edit();
  if (want('editor')) await shot('editor');
  if (want('take')) await shot('timeline', { x: 0, y: H - 380, width: W, height: 380 });   // the take window 21 to 30 s, set above
  if (want('export')) { await clickSel('button[title^="Export blockout"]'); await sleep(600); await shot('export'); await edit(); }
  if (want('theme')) { await clickSel('button[title^="Theme"]'); await sleep(600); await shot('theme'); await edit(); }
  if (want('lucia')) { await click('Lucia'); await sleep(1200); await shot('lucia'); await edit(); }
  if (want('cast')) { await clickSel('button[title^="Cast:"]');
    await sleep(3000);
    const picked = await page.evaluate(() => { const t = [...document.querySelectorAll('*')].filter((x) => /^Office man/.test((x.textContent || '').trim()) && (x.textContent || '').trim().length < 30).pop(); if (!t) return false; (t.closest('button, li, [role=option], [data-i]') || t).click(); return true; });
    if (!picked) throw new Error('the figure "Office man" is not in the Cast window'); await sleep(800);
    await page.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => x.offsetParent && [...x.options].some((o) => /Farmer/.test(o.text))); if (s) { s.value = [...s.options].find((o) => /Farmer/.test(o.text)).value; s.dispatchEvent(new Event('change', { bubbles: true })); } const b = [...document.querySelectorAll('*')].find((x) => x.offsetParent && /ASSET LIBRARY/.test(x.innerText || '') && x.children.length < 3); if (b) b.scrollIntoView({ block: 'start' }); }); await sleep(900);
    await shot('cast'); await click('Cancel'); await sleep(500); }
  if (want('settings')) { await clickSel('button[title^="Settings"]'); await sleep(1500); await shot('settings'); await click('Cancel'); await sleep(500); }

  // ---- draft: Generate, fit the take, the example prompt (no Claude run, nothing sent), Check it and send
  if (want('check') || want('revise')) {
    await click('Generate'); await sleep(2500);
    await clickSel('#dFitTake').catch(() => {}); await sleep(1500);   // the button reads "Fit the take" since D141
    await page.evaluate(() => { const ta = [...document.querySelectorAll('textarea')].find((t) => t.offsetParent); if (ta) { ta.value = 'A city at the river, early morning after rain. Real footage, no CGI.'; ta.dispatchEvent(new Event('input', { bubbles: true })); } });
    await click('Write the prompt'); for (let i = 0; i < 30 && !(await page.$('#dDevP')); i++) await sleep(200);
    await clickSel('#dDevP'); await sleep(3500);
    if (want('check')) await shot('check');
    if (want('revise')) { await click('Revise with Lucia'); await sleep(1500);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && x.innerText.trim() === 'Ask Lucia'); if (b) b.scrollIntoView({ block: 'center' }); }); await sleep(600); await shot('revise'); } }

  // ---- docs
  if (want('docs')) { await go('docs.html', 4000); await shot('docs'); }
} catch (e) { try { await page.screenshot({ path: path.join(TMP, 'fail.png') }); console.error('screen at the failure: ' + path.join(TMP, 'fail.png')); } catch (x) {} throw e;
} finally {
  await browser.close();
  if (demo && demo.id && /^hero-arc-\d+$/.test(demo.id)) { fs.rmSync(path.join(ROOT, 'projects', demo.id), { recursive: true, force: true }); console.log('demo scene removed: ' + demo.id); }
}
if (errors.length) console.log('page errors:\n  ' + [...new Set(errors)].join('\n  '));
