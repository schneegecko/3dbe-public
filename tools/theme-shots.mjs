// Screenshot set (spec-ui-themes.md AK14): 4 views x 5 themes at 1712 x 1000 (start screen, editor, draft overlay,
// generations), plus the editor at 1280 x 800 in Nebula and Light, plus Lucia's window with a short conversation in Nebula
// and Sepia (24 shots). Fork file. Same Chrome as render.mjs (browser.mjs).
//
// The local helper (bridge.mjs, port 5812) is never called. Every request the pages make to it is answered here,
// read-only, from the files in this folder: the project list, project files, the drafts and their pictures. Nothing is
// written, nothing is sent, there is no paid call. Requests to any other host are blocked (Google Fonts excepted,
// as upstream loads it).
//
// Lucia's two shots: her routes (/api/lucia/...) go to a real helper started here on a free port, with the stand-in
// Claude Code of the tests (test/fixtures/lucia-fake-claude.mjs, a scripted conversation, no model, no login), a temporary
// Lucia folder and no keys. Everything else the page asks still goes to the read-only stand-in above.
//
//   node tools/theme-shots.mjs [outDir]        default docs/media/themes
//
// A shot is saved as PNG; when the PNG is over 600 KB it is saved as JPEG (quality 85) instead.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const THEME_IDS = ['nebula', 'grey', 'black', 'light', 'sepia'];
const HELPER = /^http:\/\/(127\.0\.0\.1|localhost):5812(\/|$)/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };

/** The pages, served as files from `root` (the same way the tests do). */
export function staticServer(root = ROOT) {
  root = path.resolve(root);
  const s = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/__blank.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>blank</title>'); }
    if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((d) => { s.closeAllConnections && s.closeAllConnections(); s.close(d); }) })));
}

// ---------------------------------------------------------------- the helper, answered read-only from disk
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const okId = (id) => /^[a-z0-9][a-z0-9-]{2,60}$/.test(id || '');
const okDraft = (id) => /^d\d{8}-\d{6}x*$/.test(id || '');
const PFILES = ['editor-project.json', 'story.json', 'idea.json', 'progress.json', 'beats.json', 'cast.json', 'script.json', 'notes.json'];

function projList(root) {
  const P = path.join(root, 'projects'); if (!fs.existsSync(P)) return [];
  return fs.readdirSync(P).filter((id) => okId(id) && fs.existsSync(path.join(P, id, 'project.json'))).map((id) => {
    const d = path.join(P, id), j = readJ(path.join(d, 'project.json')) || {}; let m = 0; for (const f of ['project.json', ...PFILES]) { try { m = Math.max(m, fs.statSync(path.join(d, f)).mtimeMs); } catch (e) {} }
    let pm = 0; try { pm = fs.statSync(path.join(d, 'index.html')).mtimeMs; m = Math.max(m, pm); } catch (e) {}
    return { id, name: String(j.name || id), scene: j.scene || 'street-pov', modified: new Date(m).toISOString(), hasCamera: fs.existsSync(path.join(d, 'editor-project.json')), hasStory: fs.existsSync(path.join(d, 'story.json')),
      page: pm ? 'projects/' + id + '/index.html' : null, pageModified: pm ? new Date(pm).toISOString() : null, pageEdited: false, built: j.built === true, changed: 0, thumb: fs.existsSync(path.join(d, 'thumb.png')), idea: fs.existsSync(path.join(d, 'idea.json')) };
  }).sort((a, b) => (b.id === 'street-pov') - (a.id === 'street-pov') || b.modified.localeCompare(a.modified));
}
const LABEL = { tein: 'Tein' };   // another provider shows its id with a capital
function draftCard(root, id) {
  const d = path.join(root, 'drafts', id), has = (f) => fs.existsSync(path.join(d, f)), r = readJ(path.join(d, 'request.json')) || {}, job = readJ(path.join(d, 'job.json')), ap = readJ(path.join(d, 'approved.json')), refs = readJ(path.join(d, 'refs.json')) || [];
  const pid = (/^projects\/([a-z0-9-]+)\/index\.html$/.exec(r.page || '') || [])[1] || 'street-pov', pj = readJ(path.join(root, 'projects', pid, 'project.json'));
  const result = has('result.mp4'), prompt = has('prompt.txt'), prov = (job && job.provider) || (ap && ap.provider) || 'tein';
  let err = null; try { err = fs.readFileSync(path.join(d, 'error.txt'), 'utf8').trim() || null; } catch (e) {}
  return { id, step: result ? 'review' : ap ? 'send' : prompt ? 'approve' : 'prompt', created: r.created, look: r.look || 'neutral', result, result1080: has('result-1080p.mp4'), result4k: has('result-4k.mp4'), blockout: has('blockout.mp4'),
    refs: (Array.isArray(refs) ? refs : []).map((x) => ({ tag: x.tag, kind: x.kind, role: x.role, character: x.character, scene: x.scene, file: x.file, seconds: x.seconds, source: x.source })), lines: (readJ(path.join(d, 'script.json')) || []).length,
    project: pid, projectName: pj && pj.name ? String(pj.name) : pid === 'street-pov' ? 'Street POV' : pid, status: result ? 'ready' : err ? 'failed' : ap ? 'approved' : prompt ? 'prompt' : 'directions', statusText: '', error: err,
    resolution: 'Draft 480p', cost: job && job.cost != null ? job.cost : null, imageCost: 0, images: 0, imagesEstimated: false, seconds: r.take && r.take.seconds, dev: has('DEV-PLACEHOLDER.txt'), canFinalize: false, finalizeTo: [],
    provider: prov, providerLabel: LABEL[prov] || prov.charAt(0).toUpperCase() + prov.slice(1), unit: (job && job.unit) || 'USD', thumb: result || has('blockout.mp4') || has('thumb.jpg'), notes: 0, general: (r.directions && r.directions.general) || '' };
}
const file = (f, extra = {}) => (fs.existsSync(f) && fs.statSync(f).isFile() ? { status: 200, type: MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f), headers: extra } : { status: 404, json: { error: 'not found' } });

/** One answer of the stand-in helper: { status, type, body (Buffer) | json, headers }. `root` holds projects/ and drafts/. */
export function helperAnswer(root, method, url) {
  const u = new URL(url), p = u.pathname.split('/').filter(Boolean).map(decodeURIComponent), log = { method, path: u.pathname };
  if (method === 'PUT' && p[1] === 'projects' && p[3] === 'editor-project.json') return { status: 200, json: { ok: true, mtime: Date.now(), stub: 'not written' }, log };   // the editor's auto-save: never written
  if (method !== 'GET' && method !== 'HEAD') return { status: 403, json: { error: 'The stand-in helper of tools/theme-shots.mjs only reads.' }, log };
  if (p[0] === 'key' && p[1] === 'status') return { status: 200, json: { set: false }, log };
  if (p[0] !== 'api') return { status: 404, json: { error: 'not found' }, log };
  if (p[1] === 'info') return { status: 200, json: { ok: true, network: false, sending: false, sendLocked: true, defaultProvider: 'tein', promptWriter: 'claude', devPrompt: false, devResult: false }, log };
  if (p[1] === 'sending') return { status: 200, json: { on: false, locked: true }, log };
  if (p[1] === 'providers' && p.length === 2) return { status: 200, json: { default: 'tein', sending: false, locked: true, network: false, providers: [] }, log };
  if (p[1] === 'projects' && p.length === 2) return { status: 200, json: projList(root), log };
  if (p[1] === 'projects' && okId(p[2]) && p.length === 4 && /^[\w.-]+\.(json|png|jpg)$/.test(p[3])) { const f = path.join(root, 'projects', p[2], p[3]); let mt = '0'; try { mt = String(Math.round(fs.statSync(f).mtimeMs)); } catch (e) {} return { ...file(f, { 'x-mtime': mt }), log }; }
  if (p[1] === 'drafts' && p.length === 2) { const D = path.join(root, 'drafts'); const ids = fs.existsSync(D) ? fs.readdirSync(D).filter((d) => okDraft(d) && fs.existsSync(path.join(D, d, 'request.json'))) : [];
    return { status: 200, json: ids.map((id) => draftCard(root, id)).sort((a, b) => String(b.created).localeCompare(String(a.created))), log }; }
  if (p[1] === 'drafts' && okDraft(p[2])) { const d = path.join(root, 'drafts', p[2]);
    if (p[3] === 'card' && p.length === 4) return { status: 200, json: draftCard(root, p[2]), log };
    if (p[3] === 'thumb.jpg') { const f = ['thumb.jpg'].map((n) => path.join(d, n)).find((n) => fs.existsSync(n)); return f ? { ...file(f), log } : { status: 404, json: { error: 'no picture yet' }, log }; }
    if (/^(result|result-1080p|result-4k|blockout)\.mp4$/.test(p[3] || '') && p.length === 4) return { ...file(path.join(d, p[3])), log };
    if (p[3] === 'refs' && p.length === 5 && /^[\w.-]+$/.test(p[4])) return { ...file(path.join(d, 'refs', p[4])), log };
  }
  return { status: 404, json: { error: 'not found' }, log };
}

/**
 * A page whose helper calls are answered by helperAnswer. fetch() to the helper is answered inside the page (no CORS, no
 * network); pictures and videos from it are answered by request interception. Any other host is blocked, Google Fonts
 * excepted. `seen` collects every helper call, `blocked` every refused URL.
 */
export async function preparePage(browser, srv, { width, height, dataRoot = ROOT, lucia = null } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const seen = [], blocked = [], errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.exposeFunction('__helperStub', (method, url) => { const a = helperAnswer(dataRoot, method, url); seen.push(a.log); const body = a.json !== undefined ? JSON.stringify(a.json) : a.body ? a.body.toString('utf8') : '';
    return { status: a.status, type: a.json !== undefined ? 'application/json' : a.type, headers: a.headers || {}, body }; });
  const toStub = (u) => (lucia && u.startsWith(lucia + '/') && !u.startsWith(lucia + '/api/lucia') ? 'http://127.0.0.1:5812' + u.slice(lucia.length) : u);   // with Lucia: only her routes reach the real helper
  await page.evaluateOnNewDocument((L) => { if (L) window.BRIDGE_URL = L;
    const f = window.fetch, H = /^http:\/\/(127\.0\.0\.1|localhost):5812(\/|$)/;
    window.fetch = async (u, o = {}) => { let s = String(u && u.url ? u.url : u); if (L && s.startsWith(L + '/') && !s.startsWith(L + '/api/lucia')) s = 'http://127.0.0.1:5812' + s.slice(L.length); if (!H.test(s)) return f(u, o);
      const a = await window.__helperStub(String((o && o.method) || (u && u.method) || 'GET').toUpperCase(), s);
      return new Response(a.status === 204 ? null : a.body, { status: a.status, headers: { 'content-type': a.type, ...a.headers } }); };
  }, lucia);
  await page.setRequestInterception(true);
  page.on('request', (req) => { const u = toStub(req.url());
    if (u.startsWith('data:') || u.startsWith('blob:') || u.startsWith(srv.url + '/') || (lucia && u.startsWith(lucia + '/api/lucia'))) return req.continue();
    if (HELPER.test(u)) { const a = helperAnswer(dataRoot, req.method(), u); seen.push(a.log);
      return req.respond({ status: a.status, headers: { 'access-control-allow-origin': '*', ...(a.headers || {}) }, contentType: a.json !== undefined ? 'application/json' : a.type, body: a.json !== undefined ? JSON.stringify(a.json) : a.body }); }
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return req.continue();
    blocked.push(u); return req.abort('blockedbyclient'); });
  return { page, seen, blocked, errors };
}

/** Empty storage, no tour, no welcome card, the given theme. */
export async function setStorage(page, srv, theme, extra = {}) {
  await page.goto(srv.url + '/__blank.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate((v, x) => { localStorage.clear(); sessionStorage.clear(); for (const [k, y] of Object.entries({ 'pov-editor-seen': '1', 'pov-tour-v1': '1', 'pov-welcome-v1': '1', 's3dbe-theme': v, ...x })) localStorage.setItem(k, y); }, theme, extra);
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const settle = async (page, ms = 600) => { await page.evaluate(async () => { if (document.fonts) await document.fonts.ready; await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((ok) => { i.onload = i.onerror = ok; setTimeout(ok, 4000); }))); }); await sleep(ms); };

async function save(page, outDir, base) {
  const png = await page.screenshot({ type: 'png' }), big = png.length > 600 * 1024;
  const buf = big ? await page.screenshot({ type: 'jpeg', quality: 85 }) : png, name = base + (big ? '.jpg' : '.png'), other = path.join(outDir, base + (big ? '.png' : '.jpg'));
  fs.writeFileSync(path.join(outDir, name), buf); if (fs.existsSync(other)) fs.unlinkSync(other);
  return { name, kb: Math.round(buf.length / 1024) };
}

async function openEditor(page, srv, project = 'street-pov') {
  await page.goto(srv.url + '/index.html?editor=1&project=' + project, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ED && window.ED.draft && document.querySelector('#toolStrip') && document.querySelector('#shPages') && document.querySelectorAll('#shLib .sh-p').length, { timeout: 60000 });
  await settle(page, 1500);
}

// Lucia's window after a short scripted conversation: a question about the pacing, then two changes with their Undo
const LUCIA_TALK = {
  'How is the pacing in this take?': { calls: ['call check_pacing {}'], text: 'Most shots run 2 to 4 s, which keeps the take moving. The stretch near the end has no cut for a while; a cut there and a little slow motion after it would give the landing more weight.' },
  'Add a cut at 24 s and slow 26 to 28 s down a little.': { calls: ['call add_cut {"at":24}', 'call set_speed {"a":26,"b":28,"speed":0.6}'], text: 'Done: a cut at 24 s, and slow motion ×0.6 from 26 to 28 s. Undo takes both back in one step.' } };
async function luciaShots(browser, srv, outDir, themes) {
  const { startBridge } = await import(pathToFileURL(path.join(ROOT, 'test', 'helpers.mjs')).href), os = await import('node:os'), FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-shots-lucia-')), script = path.join(home, 'talk.json'); fs.writeFileSync(script, JSON.stringify(LUCIA_TALK));
  const b = await startBridge({ LUCIA_CLAUDE: FAKE, BRIDGE_CLAUDE: FAKE, FAKE_SCRIPT: script, LUCIA_HOME: home, LUCIA_SKILL_KAMERA: 'off', LUCIA_SKILL_SEEDANCE: 'off', ALLOW_ORIGINS: srv.url, TEIN_SEND: '0', TEIN_NETWORK: '0' });
  const made = [], calls = [], blocked = [], errors = [];
  try { for (const theme of themes) {
    await b.api('/api/lucia/street-pov/new', 'POST', {});   // the same short conversation in each theme
    const { page, seen, blocked: bl, errors: er } = await preparePage(browser, srv, { width: 1712, height: 1000, lucia: b.base });
    await setStorage(page, srv, theme); await openEditor(page, srv);
    await page.click('#bAssist'); await page.waitForFunction(() => { const w = document.querySelector('#luWin'); return w && getComputedStyle(w).display === 'flex' && !w.querySelector('.st-loading'); }, { timeout: 20000 });
    for (const [i, q] of Object.keys(LUCIA_TALK).entries()) { await page.$eval('#luWin textarea', (t, v) => { t.value = v; t.focus(); }, q); await page.keyboard.press('Enter');
      await page.waitForFunction((k) => document.querySelectorAll('#luWin .lu-l').length >= k && !document.querySelector('#luWin .lu-send').hidden, { timeout: 20000 }, i + 1); }
    await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.mouse.move(600, 300); await settle(page, 800); made.push(await save(page, outDir, 'editor-lucia-' + theme));   // the pointer off her helper list (no hover)
    calls.push(...seen); blocked.push(...bl); errors.push(...er.map((m) => 'lucia ' + theme + ': ' + m)); await page.close(); } }
  finally { await b.api('/api/lucia/street-pov/new', 'POST', {}).catch(() => {}); await b.stop(); fs.rmSync(home, { recursive: true, force: true }); }
  return { made, calls, blocked, errors };
}

export async function main(outDir = path.join(ROOT, 'docs', 'media', 'themes')) {
  const { launchBrowser } = await import(pathToFileURL(path.join(ROOT, 'browser.mjs')).href);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await launchBrowser(), srv = await staticServer(ROOT), made = [], calls = [], blocked = [], errors = [];
  try {
    for (const theme of THEME_IDS) {
      const { page, seen, blocked: bl, errors: er } = await preparePage(browser, srv, { width: 1712, height: 1000 });
      await setStorage(page, srv, theme);
      // 1 start screen
      await page.goto(srv.url + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#st .th-sw .th-btn', { timeout: 30000 }); await page.waitForFunction(() => document.querySelectorAll('#stTiles .tile').length > 0, { timeout: 15000 }).catch(() => {});
      await settle(page, 800); made.push(await save(page, outDir, 'start-' + theme));
      // 2 editor
      await openEditor(page, srv); made.push(await save(page, outDir, 'editor-' + theme));
      // 3 draft overlay (Generate)
      await page.evaluate(() => window.ED.draft.open(true)); await page.waitForFunction(() => { const d = document.querySelector('#draft'); return d && getComputedStyle(d).display !== 'none'; }, { timeout: 15000 });
      await settle(page, 2500); made.push(await save(page, outDir, 'draft-' + theme));
      await page.evaluate(() => window.ED.draft.close());
      // 4 generations
      await page.goto(srv.url + '/generations.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#top .th-sw') && document.querySelector('#host') && document.querySelector('#host').children.length > 0, { timeout: 30000 });
      await settle(page, 1200); made.push(await save(page, outDir, 'generations-' + theme));
      // the editor at a small laptop size
      if (theme === 'nebula' || theme === 'light') { await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 }); await openEditor(page, srv); made.push(await save(page, outDir, 'editor-' + theme + '-1280')); }
      calls.push(...seen); blocked.push(...bl); errors.push(...er.map((m) => theme + ': ' + m));
      await page.close();
    }
    const L = await luciaShots(browser, srv, outDir, ['nebula', 'sepia']); made.push(...L.made); calls.push(...L.calls); blocked.push(...L.blocked); errors.push(...L.errors);
  } finally { await browser.close(); await srv.close(); }
  for (const m of made) console.log(`${m.name}  ${m.kb} KB`);
  const writes = {}; for (const c of calls.filter((x) => x.method !== 'GET' && x.method !== 'HEAD')) { const k = c.method + ' ' + c.path.replace(/\/d\d{8}-\d{6}x*\//, '/<draft>/'); writes[k] = (writes[k] || 0) + 1; }
  console.log(`\n${made.length} shots in ${path.relative(ROOT, outDir) || outDir}. Helper calls answered by the stand-in: ${calls.length}. Writes, none carried out: ${JSON.stringify(writes)}. Blocked hosts: ${[...new Set(blocked.map((u) => new URL(u).host))].join(', ') || 'none'}.`);
  if (errors.length) console.log('Page errors:\n  ' + [...new Set(errors)].join('\n  '));
  return { made, calls, blocked, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv[2] ? path.resolve(process.argv[2]) : undefined).catch((e) => { console.error(e); process.exit(1); });
