// Round 10 (spec D74 to D80, AK91 to AK99): Settings > Video platforms manages every connection (Tein, Higgsfield, Topview,
// Magnific, OpenArt) and, under LOCAL, a ComfyUI address with the H3 workflow and a Test; the draft page keeps the provider
// choice with a status chip and "Set up in Settings"; the Speed graph eye is an orange icon without a circle. Fork file.
// The helper runs with its own empty secret store (STREET_POV_CONFIG_DIR, KEY_STORE=plain) and stand-in servers for Topview
// and ComfyUI on free ports. Never 5811/5812, never a real provider, never Christian's keys or sign-ins; nothing is generated.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { startBridge, standIn, ROOT, ORIGIN } from '../../../test/helpers.mjs';
import { THEMES } from '../../../theme-ui.js';

const raw = (port, { method = 'GET', pathname = '/', headers = {}, body = null }) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, method, path: pathname, headers, agent: false }, (res) => { let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: res.statusCode, json: j, text: t }); }); }); r.on('error', bad); if (body) r.write(body); r.end(); });
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const H3 = ['minimax_h3_ref2va_pruned_int8_convrot.safetensors', 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors', 'minimax_h3_video_vae_fp16.safetensors', 'minimax_h3_audio_vae_fp32.safetensors', 'minimax_h3_dmd_ref2va_8step_turbo_pruned.safetensors', 'minimax_h3_character_swap_v1.1_ref2va_fro.safetensors'];
// a tiny stand-in for ComfyUI: /system_stats, /models/<folder>, /object_info/<node>; `S` changes what it has
function fakeComfy(S) {
  return standIn((c) => {
    if (S.hang) return new Promise(() => {});
    if (S.redirect) return { status: 302, headers: { location: S.redirect }, json: {} };
    if (c.path === '/system_stats') return { json: { system: { os: 'nt', comfyui_version: '0.3.75', python_version: '3.12' }, devices: [{ name: 'cuda:0 NVIDIA GeForce RTX 5090 : cudaMallocAsync', type: 'cuda' }] } };
    const m = /^\/models\/(\w+)$/.exec(c.path); if (m) { const f = { diffusion_models: [H3[0]], text_encoders: ['sub/' + H3[1]], vae: [H3[2], H3[3]], loras: [H3[4], H3[5], 'other.safetensors'] }[m[1]] || []; return { json: f.filter((x) => !S.without.some((w) => x.endsWith(w))) }; }
    const o = /^\/object_info\/(\w+)$/.exec(c.path); if (o) return { json: S.noNodes ? {} : { [o[1]]: { input: {} } } };
  });
}

// ---------------------------------------------------------------- AK91: who may call the new routes
test('the new routes (AK91): only the editor page, never Lucia\'s key, never another origin; the key test and the provider check need the page too', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  const routes = [['GET', '/api/local-platforms'], ['PUT', '/api/local-platforms/comfyui'], ['POST', '/api/local-platforms/comfyui/test'], ['POST', '/api/providers/topview/key'], ['DELETE', '/api/providers/topview/key'], ['POST', '/api/providers/topview/check'], ['POST', '/api/providers/higgsfield/check'], ['POST', '/key/test']];
  for (const [method, pathname] of routes) {
    const none = await raw(b.port, { method, pathname, headers: { 'content-type': 'application/json' }, body: '{"address":"http://127.0.0.1:1"}' }); assert.equal(none.status, 403, 'no origin ' + pathname); assert.match(none.json.error, /only available from the editor page/);
    const foreign = await raw(b.port, { method, pathname, headers: { origin: 'http://localhost:9999', 'content-type': 'application/json' }, body: '{}' }); assert.equal(foreign.status, 403, 'foreign origin ' + pathname);
    const lucia = await raw(b.port, { method, pathname, headers: { origin: ORIGIN, 'x-lucia-token': 'x', 'content-type': 'application/json' }, body: '{}' }); assert.equal(lucia.status, 403, 'Lucia ' + pathname); assert.match(lucia.json.error, /Lucia/);
  }
  assert.ok(!fs.existsSync(path.join(b.cfg, 'local-platforms.json')), 'a refused PUT saved nothing');
});

// ---------------------------------------------------------------- AK92: the address rule (SSRF)
test('the ComfyUI address rule (AK92): http or https, a host and a port, no user name, no path, not the editor itself', async () => {
  const { normAddress } = await import('../providers/comfyui.mjs');
  const ok = (v, want) => assert.deepEqual(normAddress(v, [5812, 5811]), { address: want }, v);
  const no = (v, re) => { const r = normAddress(v, [5812, 5811]); assert.ok(r.error && !r.address, v + ' ' + JSON.stringify(r)); if (re) assert.match(r.error, re, v); };
  ok('http://127.0.0.1:8190', 'http://127.0.0.1:8190'); ok('  http://127.0.0.1:8190/ ', 'http://127.0.0.1:8190'); ok('https://legion.tail3634f0.ts.net:8443', 'https://legion.tail3634f0.ts.net:8443'); ok('http://100.92.19.57:8188', 'http://100.92.19.57:8188'); ok('http://[::1]:8190', 'http://[::1]:8190'); ok('http://comfy.lan:80', 'http://comfy.lan:80');
  for (const v of ['file:///C:/x', 'ftp://127.0.0.1:21', 'javascript:alert(1)', 'data:text/plain,x', 'ws://127.0.0.1:8190', 'gopher://127.0.0.1:70']) no(v, /http/);
  no('http://user:pw@127.0.0.1:8190', /user name or password/); no('http://user@127.0.0.1:8190', /user name/);
  no('http://127.0.0.1', /port/); no('https://comfy.example.com', /port/);
  no('http://127.0.0.1:8190/prompt', /path/); no('http://127.0.0.1:8190/?x=1', /path/); no('http://127.0.0.1:8190/#a', /path/);
  no('http://127.0.0.1:5812', /editor itself/); no('http://localhost:5811', /editor itself/);
  no(''); no('127.0.0.1:8190'); no('http://' + 'a'.repeat(200) + ':1', /too long/); no(null);
});

// ---------------------------------------------------------------- AK93: save, read, test the saved address only
test('ComfyUI setting and Test (AK93): defaults until saved, kept outside the project, Test asks only the saved address, reachable / version / H3 models found or missing', async (t) => {
  const S = { without: [] }, comfy = await fakeComfy(S), other = await fakeComfy({ without: [] });
  const b = await startBridge({ TEIN_NETWORK: '1' }); t.after(async () => { await b.stop(); await comfy.close(); await other.close(); });
  let g = (await b.api('/api/local-platforms')).json.comfyui;
  // round 11 (D86): ULTRA V3 is the default now; this test keeps checking the round-10 entry, which stays selectable
  assert.deepEqual([g.address, g.workflow, g.saved], ['http://127.0.0.1:8190', 'MiniMax H3 ULTRA V3', false]); g.workflow = 'MiniMax H3 Character Swap v1.1'; assert.equal(g.needs[g.workflow].models.length, 6);
  // nothing saved: the test refuses and asks nobody
  let r = (await b.api('/api/local-platforms/comfyui/test', 'POST', { address: comfy.url })).json; assert.equal(r.ok, false); assert.match(r.reason, /Save the address first/); assert.equal(comfy.calls.length, 0, 'no call before a save');
  // a bad address is not saved
  for (const address of ['file:///etc/passwd', 'http://x:pw@127.0.0.1:1', 'http://127.0.0.1:' + b.port]) { const s = await b.api('/api/local-platforms/comfyui', 'PUT', { address, workflow: g.workflow }); assert.equal(s.status, 400, address); }
  assert.equal((await b.api('/api/local-platforms/comfyui', 'PUT', { address: comfy.url, workflow: 'something else' })).status, 400, 'unknown workflow');
  assert.ok(!fs.existsSync(path.join(b.cfg, 'local-platforms.json')));
  // saved: in the per-computer folder, not in projects\
  g = (await b.api('/api/local-platforms/comfyui', 'PUT', { address: comfy.url + '/', workflow: g.workflow })).json.comfyui; assert.deepEqual([g.address, g.saved], [comfy.url, true]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(b.cfg, 'local-platforms.json'), 'utf8')).comfyui.address, comfy.url);
  assert.ok(!fs.readdirSync(path.join(ROOT, 'projects')).some((f) => f === 'local-platforms.json'));
  assert.equal((await b.api('/api/local-platforms')).json.comfyui.address, comfy.url, 'read back');
  // the test: everything there; a page-supplied address in the body is ignored
  r = (await b.api('/api/local-platforms/comfyui/test', 'POST', { address: other.url })).json;
  assert.deepEqual([r.ok, r.reachable, r.version, r.missing], [true, true, '0.3.75', 0]); assert.match(r.device, /RTX 5090/); assert.ok(r.models.every((m) => m.found === true), JSON.stringify(r.models)); assert.ok(r.nodes.every((n) => n.found === true));
  assert.equal(other.calls.length, 0, 'the address in the request body was never asked');
  assert.ok(comfy.calls.every((c) => c.method === 'GET'), 'only GET'); assert.deepEqual([...new Set(comfy.calls.map((c) => c.path))].sort(), ['/models/diffusion_models', '/models/loras', '/models/text_encoders', '/models/vae', '/object_info/MiniMaxH3AddGuide', '/object_info/MiniMaxH3ReferenceToVideo', '/system_stats']);
  // a missing LoRA and missing nodes are named
  S.without = ['character_swap_v1.1_ref2va_fro.safetensors']; r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json;
  assert.equal(r.ok, false); assert.equal(r.reachable, true); assert.deepEqual(r.models.filter((m) => !m.found).map((m) => m.file), [H3[5]]); assert.match(r.reason, /1 of 8 parts/);
  S.without = []; S.noNodes = true; r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json; assert.deepEqual(r.nodes.map((n) => n.found), [false, false]); S.noNodes = false;
  // a redirect is not followed
  S.redirect = other.url + '/system_stats'; r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json; assert.equal(r.reachable, false); assert.match(r.reason, /redirect/); assert.equal(other.calls.length, 0, 'the redirect target was never asked'); S.redirect = null;
  // no answer: done within about 3 s, with a plain reason
  S.hang = true; const t0 = Date.now(); r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json; const took = Date.now() - t0; S.hang = false;
  assert.equal(r.reachable, false); assert.match(r.reason, /No answer .* within 3 seconds/); assert.ok(took < 4500, 'took ' + took + ' ms');
  // nothing listens there
  const dead = await freePort(); await b.api('/api/local-platforms/comfyui', 'PUT', { address: 'http://127.0.0.1:' + dead, workflow: g.workflow });
  r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json; assert.equal(r.reachable, false); assert.match(r.reason, /Nothing answers on http:\/\/127\.0\.0\.1:\d+\. Is ComfyUI running\?/);
});

test('ComfyUI Test with the network switched off (AK93): nothing is asked', async (t) => {
  const comfy = await fakeComfy({ without: [] }), b = await startBridge({ TEIN_NETWORK: '0' }); t.after(async () => { await b.stop(); await comfy.close(); });
  await b.api('/api/local-platforms/comfyui', 'PUT', { address: comfy.url, workflow: 'MiniMax H3 Character Swap v1.1' });
  const r = (await b.api('/api/local-platforms/comfyui/test', 'POST', {})).json; assert.equal(r.off, true); assert.equal(comfy.calls.length, 0);
});

// ---------------------------------------------------------------- AK94: the Topview key from Settings
test('Topview key in Settings (AK94): checked with Topview before it is saved, masked everywhere, removable, the environment wins', async (t) => {
  const KEY = 'tvkey-0123456789-abcd', tv = await standIn((c) => {
    if (c.path === '/user/credit/detail') return c.headers['topview-uid'] === 'uid-1234' && c.headers.authorization === 'Bearer ' + KEY ? { json: { code: '200', result: { remainCredit: 7.61 } } } : { json: { code: '401', message: 'Unauthorized' } };
  });
  const b = await startBridge({ S3DBE_TEST: '1', TOPVIEW_API_BASE: tv.url, TEIN_NETWORK: '1' }); t.after(async () => { await b.stop(); await tv.close(); });
  const prov = async () => (await b.api('/api/providers')).json.providers.find((p) => p.id === 'topview').auth;
  assert.equal((await prov()).set, false);
  // shape checks: nothing goes to Topview
  for (const [uid, key] of [['', KEY], ['uid 1', KEY], ['uid-1234', 'short'], ['uid-1234', 'has space inside key'], ['uid-1234', 'x'.repeat(300)]]) { const r = await b.api('/api/providers/topview/key', 'POST', { uid, key }); assert.equal(r.status, 400, uid + '/' + key.length); }
  assert.equal(tv.calls.length, 0);
  // refused by Topview: not saved
  let r = await b.api('/api/providers/topview/key', 'POST', { uid: 'uid-1234', key: KEY.replace('abcd', 'zzzz') }); assert.equal(r.status, 400); assert.equal(r.json.refused, true); assert.match(r.json.error, /nothing was saved/);
  assert.equal((await prov()).set, false); assert.ok(!fs.existsSync(path.join(b.cfg, 'topview')), 'no file after a refusal');
  // accepted: saved in the per-computer store, masked in every answer
  r = await b.api('/api/providers/topview/key', 'POST', { uid: 'uid-1234', key: KEY }); assert.equal(r.status, 200); assert.deepEqual([r.json.checked, r.json.balance, r.json.auth.set, r.json.auth.from, r.json.auth.last4, r.json.auth.uid4], [true, 7.61, true, 'editor', 'abcd', '1234']);
  const all = JSON.stringify([r.json, (await b.api('/api/providers')).json, (await b.api('/api/providers/topview/check', 'POST', {})).json]); assert.ok(!all.includes(KEY) && !all.includes('0123456789'), 'the key never goes back to the page');
  assert.ok(fs.existsSync(path.join(b.cfg, 'topview')), 'kept in the helper\'s own folder (plain file only because the test sets KEY_STORE=plain)');
  assert.ok(!b.log().includes(KEY), 'not in the helper log');
  assert.deepEqual((await b.api('/api/providers/topview/check', 'POST', {})).json, { ok: true, balance: 7.61 });
  // removed: gone from the store
  r = await b.api('/api/providers/topview/key', 'DELETE'); assert.equal(r.json.auth.set, false); assert.ok(!fs.existsSync(path.join(b.cfg, 'topview')));
});

test('Topview key in Settings (AK94): network off saves unchecked; the environment wins over a saved key', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  const r = await b.api('/api/providers/topview/key', 'POST', { uid: 'uid-1', key: 'key-12345678' }); assert.equal(r.status, 200); assert.equal(r.json.checked, false); assert.match(r.json.unchecked, /network is switched off/);
  const b2 = await startBridge({ TEIN_NETWORK: '0', TOPVIEW_UID: 'env-uid', TOPVIEW_API_KEY: 'env-key-5678' }); t.after(b2.stop);
  await b2.api('/api/providers/topview/key', 'POST', { uid: 'uid-1', key: 'key-12345678' });
  const a = (await b2.api('/api/providers')).json.providers.find((p) => p.id === 'topview').auth; assert.deepEqual([a.from, a.last4], ['env', '5678']);
});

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
  let findChrome, puppeteer; try { ({ findChrome } = await import('../../../browser.mjs')); findChrome(); puppeteer = (await import('puppeteer-core')).default; } catch (e) { t.skip('no Chrome: ' + e.message); return null; }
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
async function openEditor(browser, srv, { width = 1600, height = 900, theme = 'nebula' } = {}) {
  const page = await browser.newPage(); await page.setViewport({ width, height });
  const errs = [], reqs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('request', (r) => reqs.push(r.url()));
  page.on('framenavigated', (fr) => { if (fr === page.mainFrame() && /editor=1/.test(fr.url())) reqs.length = 0; });
  await page.evaluateOnNewDocument((list) => {
    const H = window.__H = { hf: false, hfAfter: 0, mg: false, mgAfter: 0, oa: false, oaAfter: 0 /* D118 */, tv: null, comfy: { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 Character Swap v1.1', saved: false }, calls: [] }; window.__calls = H.calls; window.__opened = [];
    window.open = (u) => { window.__opened.push(String(u)); return null; };
    const NEEDS = { 'MiniMax H3 Character Swap v1.1': { nodes: ['MiniMaxH3ReferenceToVideo', 'MiniMaxH3AddGuide'], models: [{ folder: 'diffusion_models', file: 'minimax_h3_ref2va_pruned_int8_convrot.safetensors' }, { folder: 'loras', file: 'minimax_h3_character_swap_v1.1_ref2va_fro.safetensors' }] } };
    const f = window.fetch, j = (x, st = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } }));
    const provs = () => ({ default: 'higgsfield', sending: !!H.send /* D127 */, locked: false, providers: [
      { id: 'higgsfield', label: 'Higgsfield', mode: 'api', unit: 'credits', draft: { resolution: '480p' }, finalize: ['1080p', '4k'], hint: 'Plan credits.', auth: H.hf ? { set: true, kind: 'oauth', label: 'Signed in', since: '2026-11-19T10:16:00Z' } : { set: false, kind: 'oauth', how: 'Sign in.' } },
      { id: 'topview', label: 'Topview', mode: 'api', unit: 'credits', draft: { resolution: '480p' }, finalize: [], hint: 'Topview hint.', auth: H.tv ? { set: true, kind: 'key', from: H.tv.from || 'editor', label: 'Saved in this editor', last4: H.tv.key.length >= 12 ? H.tv.key.slice(-4) : null, uid4: H.tv.uid.length >= 8 ? H.tv.uid.slice(-4) : null } : { set: false, kind: 'key' } },
      { id: 'tein', label: 'Tein', mode: 'api', unit: 'USD', plans: ['Starter', 'Plus', 'Scale'], draft: { resolution: '480p' }, finalize: ['1080p'], auth: { set: true, kind: 'key' } },
      { id: 'magnific', label: 'Magnific', mode: 'api', unit: 'credits', draft: { resolution: '480p' }, finalize: [], hint: 'Magnific hint: account credits.', auth: H.mg ? { set: true, kind: 'oauth', label: 'Signed in', since: '2026-11-22T08:00:00Z' } : { set: false, kind: 'oauth', how: 'Sign in.' } },   // D118: Magnific sends, signed in like Higgsfield
      { id: 'openart', label: 'OpenArt', mode: 'export', draft: { resolution: '480p' }, finalize: [], hint: 'OpenArt hint: sign-in only for now.', auth: H.oa ? { set: true, kind: 'oauth', label: 'Signed in', since: '2026-11-22T08:00:00Z' } : { set: false, kind: 'oauth', how: 'Sign in.' } }] });   // D118: signed in, export only
    const ST = { id: 'x2026', step: 'approve', prompt: '@Video1 is the blockout. A courier rides at night.', files: [], refs: [], script: [], images: null, approved: null, request: { page: 'index.html', look: 'sketch', take: { seconds: 12 }, folder: 'drafts/x2026' } };
    window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase(); if (!s.startsWith('http://127.0.0.1:5812')) return f(u, o);
      const p = s.replace('http://127.0.0.1:5812', '').split('?')[0], b = o && o.body ? String(o.body) : null; H.calls.push({ m, p, b });
      if (p === '/api/projects') return j(list);
      if (p === '/api/sending') { if (m === 'POST') H.send = !!JSON.parse(b || '{}').on; return j({ on: !!H.send, locked: false }); }   // D127
      if (p === '/key/status') return j({ set: true, last4: 'beef', store: 'file', test: false });
      if (p === '/key/test') return j({ ok: true });
      if (p === '/pricing') return j({ live: false, board: { date: '2026-11-19', draft480: { Starter: 0.1, Plus: 0.09, Scale: 0.08 } } });
      if (p === '/api/info') return j({ ok: true, root: 'C:/dev/3dbe', sending: false, sendLocked: false, defaultProvider: 'higgsfield', network: true, pluginUi: ['/plugins/dev/platforms-ui.js?v=0.17.0'] /* ADR 0021 */ });
      if (p === '/api/providers') { for (const k of ['hf', 'mg', 'oa']) if (H[k + 'After'] && --H[k + 'After'] === 0) H[k] = true; return j(provs()); }
      { const x = /^\/api\/providers\/(magnific|openart)\/(connect|check)$/.exec(p), k = x && (x[1] === 'magnific' ? 'mg' : 'oa');   // D118
        if (x && x[2] === 'connect' && m === 'POST') { H[k + 'After'] = 2; return j({ url: 'https://stand-in.example/' + x[1] + '/authorize?state=abc' }); }
        if (x && x[2] === 'connect' && m === 'DELETE') { H[k] = false; return j({ set: false, kind: 'oauth' }); }
        if (x && x[2] === 'check') return j(k === 'mg' ? { ok: true, balance: 13866, plan: 'Premium' } : { ok: true, tools: 41, needed: 7, found: 7, missing: [], saved: 'openart-tools.json' }); }
      if (p === '/api/providers/higgsfield/connect' && m === 'POST') { H.hfAfter = 2; return j({ url: 'https://stand-in.example/oauth2/authorize?state=abc' }); }
      if (p === '/api/providers/higgsfield/connect' && m === 'DELETE') { H.hf = false; return j({ set: false, kind: 'oauth' }); }
      if (/^\/api\/providers\/\w+\/check$/.test(p)) return j({ ok: true, balance: 871.42, plan: 'creator' });
      if (p === '/api/providers/topview/key' && m === 'POST') { const x = JSON.parse(b); H.tv = { uid: x.uid, key: x.key }; return j({ checked: true, balance: 7.61, auth: provs().providers[1].auth }); }
      if (p === '/api/providers/topview/key' && m === 'DELETE') { H.tv = null; return j({ auth: { set: false } }); }
      if (p === '/api/local-platforms') return j({ comfyui: { ...H.comfy, defaults: { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 Character Swap v1.1' }, workflows: ['MiniMax H3 Character Swap v1.1'], needs: NEEDS } });
      if (p === '/api/local-platforms/comfyui' && m === 'PUT') { const x = JSON.parse(b); H.comfy = { address: x.address.replace(/\/+$/, ''), workflow: x.workflow, saved: true }; return j({ comfyui: { ...H.comfy, defaults: { address: 'http://127.0.0.1:8190' }, workflows: ['MiniMax H3 Character Swap v1.1'], needs: NEEDS } }); }
      if (p === '/api/local-platforms/comfyui/test') return j({ ok: false, reachable: true, version: '0.3.75', device: 'NVIDIA GeForce RTX 5090', missing: 1, reason: '1 of 4 parts of MiniMax H3 Character Swap v1.1 are missing or could not be listed.',
        nodes: [{ name: 'MiniMaxH3ReferenceToVideo', found: true }, { name: 'MiniMaxH3AddGuide', found: true }], models: [{ folder: 'diffusion_models', file: 'minimax_h3_ref2va_pruned_int8_convrot.safetensors', found: true }, { folder: 'loras', file: 'minimax_h3_character_swap_v1.1_ref2va_fro.safetensors', found: false }] });
      if (p === '/api/drafts') return j([]);
      if (p === '/api/drafts/x2026') return j(ST);
      if (/\/quote$/.test(p)) { const id = new URL(s).searchParams.get('provider'), pr = provs().providers.find((x) => x.id === id); return j({ provider: { id }, text: '36 credits', live: true, source: 'stand-in', problems: [], auth: pr.auth, sending: !!H.send, locked: false, quoteId: 'q1', resolution: '480p', seconds: 12 }); }
      if (/\/dry-run$/.test(p)) return j({ provider: 'higgsfield', mcp: { url: 'https://stand-in.example/mcp', tool: 'generate_video', arguments: { params: { prompt: 'x' } } }, uploads: [], checks: [] });
      if (/\/provider$/.test(p)) return j({ provider: null });
      return /PUT|POST/.test(m) ? j({ ok: true }) : j({}, 404); };
  }, LIST);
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
test('Video platforms in Settings (AK95): one page, a box per platform, LOCAL with ComfyUI; sign in, check, sign out; Topview key; ComfyUI save then test; nothing loaded at the start', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs, reqs } = await openEditor(browser, srv);
    assert.ok(!reqs.some((u) => /platforms-ui\.js|settings-ui\.css/.test(u)), 'the editor start fetches neither platforms-ui.js nor settings-ui.css');
    await page.click('#tnGear'); await sleep(700);
    assert.equal(reqs.filter((u) => /platforms-ui\.js/.test(u)).length, 1, 'platforms-ui.js on the first open, once');
    const w = await page.evaluate(() => { const p = document.querySelector('#tnSetPanel'); return { cats: [...p.querySelectorAll('.snav [role=tab]')].map((b) => b.textContent + ':' + b.getAttribute('aria-selected')), shown: [...p.querySelectorAll('[role=tabpanel]')].filter((x) => !x.hidden).map((x) => x.id),
      boxes: [...p.querySelectorAll('#tsP-video .sg h4')].map((h) => h.textContent), local: !!p.querySelector('#tsP-video .lochd + .sg h4'), localText: (p.querySelector('#tsP-video .lochd') || {}).textContent, foot: p.querySelector('.sf .m').textContent }; });
    assert.deepEqual(w.cats, ['Video platforms:true', 'Claude:false' /* D143: was 'Claude chat' */, 'Editor:false', 'About:false']); assert.deepEqual(w.shown, ['tsP-video']);
    assert.deepEqual(w.boxes, ['Tein Default' /* D139 */, 'Higgsfield', 'Topview', 'Magnific', 'OpenArt', 'ComfyUI (Furkan) · H3']); assert.ok(w.local, 'the LOCAL heading sits right above the ComfyUI box'); assert.equal(w.localText, 'Local');
    assert.match(w.foot, /buttons of the video platforms act at once/);
    // the round 7 form: labels right-aligned in one column, also in the new boxes
    const f = await page.evaluate(() => { const ls = [...document.querySelectorAll('#tsP-video .sl')].filter((l) => l.textContent), rights = ls.map((l) => Math.round(l.getBoundingClientRect().right)); return { n: ls.length, align: [...new Set(ls.map((l) => getComputedStyle(l).textAlign))], col: Math.max(...rights) - Math.min(...rights) }; });
    assert.ok(f.n >= 14, 'labels ' + f.n); assert.deepEqual(f.align, ['right']); assert.ok(f.col <= 1, 'one label column ' + f.col);
    // D118: Magnific and OpenArt are not signed in yet; each has a Sign in button and nothing else to set
    for (const [id, k] of [['magnific', 'Mg'], ['openart', 'Oa']]) { assert.match(await page.$eval(`[data-pf="${id}"] .st`, (e) => e.textContent), /Not signed in/); assert.deepEqual(await page.$$eval(`[data-pf="${id}"] input, [data-pf="${id}"] button`, (l) => l.map((x) => x.id)), ['pf' + k + 'In'], id + ' has a Sign in button only'); }
    assert.match(await page.$eval('[data-pf="openart"]', (e) => e.textContent), /Still by export package: in Generate, choose OpenArt and press Export package/); assert.match(await page.$eval('[data-pf="magnific"]', (e) => e.textContent), /spends the credits of your Magnific account only when you confirm a send.*Magnific hint: account credits/);
    // Higgsfield: sign in through the helper (the browser opens the sign-in page), the box updates by itself; check; sign out in two steps
    assert.match(await page.$eval('[data-pf="higgsfield"] .st', (e) => e.textContent), /Not signed in/);
    await page.click('#pfHfIn'); await sleep(300);
    assert.deepEqual(await page.evaluate(() => window.__opened), ['https://stand-in.example/oauth2/authorize?state=abc'], 'the sign-in page opened in the browser');
    assert.equal((await calls(page, /^POST \/api\/providers\/higgsfield\/connect$/)).length, 1);
    await page.waitForFunction(() => /Signed in/.test(document.querySelector('[data-pf="higgsfield"] .st').textContent), { timeout: 15000 });
    await page.click('#pfHfCheck'); await sleep(200); assert.match(await page.$eval('#pfHfMsg', (e) => e.textContent), /Works\. Nothing was charged\. Balance: 871\.42 credits \(creator plan\)/);
    await page.click('#pfHfOut'); await sleep(150); assert.equal(await page.$eval('#pfHfOut', (e) => e.textContent), 'Yes, sign out'); assert.equal((await calls(page, /^DELETE /)).length, 0, 'the first click only asks');
    await page.click('#pfHfOut'); await sleep(300); assert.equal((await calls(page, /^DELETE \/api\/providers\/higgsfield\/connect$/)).length, 1); assert.match(await page.$eval('[data-pf="higgsfield"] .st', (e) => e.textContent), /Not signed in/);
    // D118: Magnific and OpenArt sign in the same way; Check names the balance (Magnific) or the tool list (OpenArt); sign out in two steps
    for (const [id, k, label, said] of [['magnific', 'Mg', 'Magnific', /Works\. Nothing was charged\. Balance: 13866 credits \(Premium plan\)\./], ['openart', 'Oa', 'OpenArt', /Works\. Nothing was charged\. OpenArt lists 41 tools, 7 of the 7 a send needs\. The list was saved on this computer, outside the project\./]]) {
      await page.click(`#pf${k}In`); await sleep(300); assert.equal((await page.evaluate(() => window.__opened)).at(-1), `https://stand-in.example/${id}/authorize?state=abc`, id + ': the sign-in page opened in the browser');
      await page.waitForFunction((i) => /Signed in/.test(document.querySelector(`[data-pf="${i}"] .st`).textContent), { timeout: 15000 }, id); assert.match(await page.$eval(`#pf${k}Msg`, (e) => e.textContent), new RegExp('Signed in to ' + label + '\\. Nothing was charged\\.'));
      if (id === 'openart') assert.match(await page.$eval('[data-pf="openart"] .st', (e) => e.textContent), /Signed in · since .* · sending by export package/);
      await page.click(`#pf${k}Check`); await sleep(200); assert.match(await page.$eval(`#pf${k}Msg`, (e) => e.textContent), said);
      await page.click(`#pf${k}Out`); await sleep(150); assert.equal(await page.$eval(`#pf${k}Out`, (e) => e.textContent), 'Yes, sign out'); assert.equal((await calls(page, new RegExp('^DELETE /api/providers/' + id))).length, 0, id + ': the first click only asks');
      await page.click(`#pf${k}Out`); await sleep(300); assert.equal((await calls(page, new RegExp('^DELETE /api/providers/' + id + '/connect$'))).length, 1); assert.match(await page.$eval(`[data-pf="${id}"] .st`, (e) => e.textContent), /Not signed in/); }
    assert.equal(await page.$eval('[data-pf="higgsfield"] .st', (e) => e.textContent), 'Not signed in.', 'the other boxes kept their own state');
    // Topview: user ID and key go to the helper; the fields empty; the page shows only the last four characters
    await page.type('#pfTvUid', 'uid-7788'); await page.type('#pfTvKey', KEY); assert.equal(await page.$eval('#pfTvKey', (e) => e.type), 'password');
    await page.click('#pfTvSave'); await sleep(400);
    const sent = await calls(page, /^POST \/api\/providers\/topview\/key$/); assert.equal(sent.length, 1); assert.deepEqual(JSON.parse(sent[0].b), { uid: 'uid-7788', key: KEY });
    assert.match(await page.$eval('[data-pf="topview"] .st', (e) => e.textContent), /User ID ••7788 · API key ••6789 · saved in this editor/);
    assert.match(await page.$eval('#pfTvMsg', (e) => e.textContent), /Saved\. Topview accepted the key\. API wallet: 7\.61 credits/);
    assert.ok(!(await page.$eval('#tnSetPanel', (e) => e.innerHTML)).includes('SECRET'), 'no key in the page');
    assert.equal(await page.$('#pfTvKey'), null, 'the field is gone after the save');
    await page.click('#pfTvTest'); await sleep(200); assert.match(await page.$eval('#pfTvMsg', (e) => e.textContent), /Connected\. API wallet: 871\.42 credits\. Nothing was charged\./);
    await page.click('#pfTvReplace'); await sleep(100); assert.equal(await page.$eval('#pfTvKey', (e) => e.value), '', 'Replace shows an empty key field'); await page.click('#pfTvCancel'); await sleep(100);
    await page.click('#pfTvDel'); await sleep(100); assert.equal(await page.$eval('#pfTvDel', (e) => e.textContent), 'Yes, remove the key'); await page.click('#pfTvDel'); await sleep(300);
    assert.equal((await calls(page, /^DELETE \/api\/providers\/topview\/key$/)).length, 1); assert.match(await page.$eval('[data-pf="topview"] .st', (e) => e.textContent), /Not connected/);
    // ComfyUI: the default shown, Test only after a save, Test sends no address
    assert.equal(await page.$eval('#pfCfAddr', (e) => e.value), 'http://127.0.0.1:8190'); assert.equal(await page.$eval('#pfCfWf', (e) => e.value), 'MiniMax H3 Character Swap v1.1');
    assert.equal(await page.$eval('#pfCfTest', (e) => e.disabled), true, 'no Test before a save');
    await page.click('#pfCfAddr', { clickCount: 3 }); await page.type('#pfCfAddr', 'http://100.92.19.57:8190/'); await page.click('#pfCfSave'); await sleep(300);
    const put = await calls(page, /^PUT \/api\/local-platforms\/comfyui$/); assert.deepEqual(JSON.parse(put[0].b), { address: 'http://100.92.19.57:8190/', workflow: 'MiniMax H3 Character Swap v1.1' });
    assert.equal(await page.$eval('#pfCfAddr', (e) => e.value), 'http://100.92.19.57:8190'); assert.equal(await page.$eval('#pfCfTest', (e) => e.disabled), false, 'Test after the save');
    await page.type('#pfCfAddr', '1'); await sleep(50); assert.equal(await page.$eval('#pfCfTest', (e) => e.disabled), true, 'a changed address must be saved first');
    await page.click('#pfCfAddr', { clickCount: 3 }); await page.type('#pfCfAddr', 'http://100.92.19.57:8190'); await sleep(50);
    await page.click('#pfCfTest'); await sleep(400);
    const tc = await calls(page, /^POST \/api\/local-platforms\/comfyui\/test$/); assert.equal(tc.length, 1); assert.deepEqual(JSON.parse(tc[0].b), {}, 'the Test call carries no address');
    const cf = await page.$eval('[data-pf="comfyui"]', (e) => ({ st: e.querySelector('.st').textContent, marks: [...e.querySelectorAll('.mods li')].map((l) => l.textContent.replace(/\s+/g, ' ').trim()) }));
    assert.match(cf.st, /Reachable · ComfyUI 0\.3\.75 · NVIDIA GeForce RTX 5090/); assert.deepEqual(cf.marks, ['found MiniMaxH3ReferenceToVideo custom node', 'found MiniMaxH3AddGuide custom node', 'found minimax_h3_ref2va_pruned_int8_convrot.safetensors diffusion_models', 'missing minimax_h3_character_swap_v1.1_ref2va_fro.safetensors loras']);
    // the buttons acted at once; Cancel of Settings does not undo them
    await page.click('#tsCancel'); await sleep(200); assert.deepEqual((await calls(page, /^(POST|PUT|DELETE) /)).map((c) => c.m + ' ' + c.p), ['POST /api/providers/higgsfield/connect', 'POST /api/providers/higgsfield/check', 'DELETE /api/providers/higgsfield/connect', 'POST /api/providers/magnific/connect', 'POST /api/providers/magnific/check', 'DELETE /api/providers/magnific/connect', 'POST /api/providers/openart/connect', 'POST /api/providers/openart/check', 'DELETE /api/providers/openart/connect' /* D118 */, 'POST /api/providers/topview/key', 'POST /api/providers/topview/check', 'DELETE /api/providers/topview/key', 'PUT /api/local-platforms/comfyui', 'POST /api/local-platforms/comfyui/test']);
    // every button and field once, no id twice
    await page.click('#tnGear'); await sleep(400); assert.deepEqual(await page.evaluate(() => { const ids = [...document.querySelectorAll('#tnSetPanel [id]')].map((e) => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); }), []);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- review M4 and L6 in Settings: the real result of a removal, a short key as "set"
test('M4, L6 in Settings: a removal shows what really happened and what is still in use; a short key shows as "set"', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv);
    await page.evaluate((k) => { window.__H.tv = { uid: 'uid-7788', key: k }; window.__H.hf = true;
      const f = window.fetch, j = (x) => Promise.resolve(new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } }));
      window.fetch = (u, o) => { const s = String(u && u.url ? u.url : u), m = ((o && o.method) || 'GET').toUpperCase();
        if (s.endsWith('/api/providers/topview/key') && m === 'DELETE') { window.__H.tv = { uid: 'u1', key: 'sk9', from: 'file' }; return j({ auth: { set: true, kind: 'key', from: 'file', last4: null, uid4: null } }); }
        if (s.endsWith('/api/providers/higgsfield/connect') && m === 'DELETE') return j({ set: true, kind: 'oauth' });   // the token survived
        if (s.endsWith('/key') && m === 'DELETE') return j({ set: true, last4: null, store: 'env', envOverride: true });
        return f(u, o); }; }, KEY);
    await page.click('#tnGear'); await sleep(800);
    // Topview: the editor's key goes, the skill's sign-in stays and is named; its short key shows as "set"
    await page.click('#pfTvDel'); await sleep(100); await page.click('#pfTvDel'); await sleep(400);
    assert.match(await page.$eval('#pfTvMsg', (e) => e.textContent), /The key saved in this editor was removed\. Topview still uses the key from the sign-in of the Topview skill/);
    assert.match(await page.$eval('[data-pf="topview"] .st', (e) => e.textContent), /User ID set · API key set · from the Topview skill/); assert.ok(!(await page.$eval('#tnSetPanel', (e) => e.textContent)).includes('sk9'));
    // Higgsfield: a sign-out that did not finish says so
    await page.click('#pfHfOut'); await sleep(100); await page.click('#pfHfOut'); await sleep(400);
    assert.match(await page.$eval('#pfHfMsg', (e) => e.textContent), /Sign out did not finish/); assert.ok(await page.$eval('#pfHfMsg', (e) => e.classList.contains('err')));
    // Tein: removing the saved key while TEIN_API_KEY is set names the key still in use, shown as "set"
    await page.click('#tsDel'); await sleep(100); await page.click('#tsDel'); await sleep(400);
    assert.match(await page.$eval('#tsMsg', (e) => e.textContent), /TEIN_API_KEY in the environment is still the key in use/);
    assert.match(await page.$eval('#tsP-video .st', (e) => e.textContent), /API key set · TEIN_API_KEY in the environment/);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK96: the draft page keeps the choice, setup is in Settings
test('the draft page (AK96): the provider choice stays, per provider a status chip and "Set up in Settings", ComfyUI shown as coming next, the send switch stays, no setup controls left', { timeout: 300000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer();
  try {
    const { page, errs } = await openEditor(browser, srv);
    await page.evaluate(() => window.ED.draft.openDraft('x2026')); await page.waitForSelector('#dProvSel', { timeout: 15000 }); await sleep(600);
    const d = await page.evaluate(() => ({ chip: document.querySelector('#dKeyRow').textContent.replace(/\s+/g, ' ').trim(), top: document.querySelector('#dKey').textContent, opts: [...document.querySelectorAll('#dProvSel option')].map((o) => o.value + (o.disabled ? ':disabled' : '') + ':' + o.textContent),
      setup: ['#dPvIn', '#dPvOut', '#dPvCheck', '#dKey2', '#kdIn', '#keyDlg'].filter((s) => document.querySelector(s)), sw: document.querySelector('#dSw').textContent, file: document.querySelector('#bTeinKey').textContent }));
    assert.equal(d.chip, 'Higgsfield not signed in Set up in Settings'); assert.equal(d.top, 'Higgsfield not signed in', 'the top-right button is the status link');
    assert.deepEqual(d.opts, ['higgsfield:Higgsfield', 'topview:Topview', 'tein:Tein', 'magnific:Magnific' /* D118 */, 'openart:OpenArt (export only)'], 'round 11: ComfyUI is a real provider now and comes from /api/providers (this stub list has none), no disabled "coming next" entry');
    assert.deepEqual(d.setup, [], 'no sign-in, sign-out, check or key entry on the draft page'); assert.match(d.sw, /paid-sending switch is next to the Send button/); assert.ok(await page.$('#dSwBtn'), 'the switch stays on the draft page (ADR 0006)');
    // D127: the switch sits in the footer, left of Send; off holds the Send button, on frees it; a click on the held button sends nothing
    const arm = () => page.evaluate(() => { const a = document.querySelector('#dSwBtn'), s = document.querySelector('#dSend'), ra = a.getBoundingClientRect(), rs = s.getBoundingClientRect(); return { role: a.getAttribute('role'), on: a.getAttribute('aria-checked'), text: a.textContent, foot: !!a.closest('#dArm'), left: ra.right <= rs.left + 1, row: Math.abs((ra.top + ra.bottom) / 2 - (rs.top + rs.bottom) / 2) < 6, held: s.classList.contains('held'), aria: s.getAttribute('aria-disabled'), op: +getComputedStyle(s).opacity }; });
    let a0 = await arm(); assert.deepEqual([a0.role, a0.on, a0.text, a0.foot, a0.left, a0.row], ['switch', 'false', 'Paid sending off', true, true, true], 'a switch in the footer, left of Send, on its line'); assert.deepEqual([a0.held, a0.aria], [true, 'true'], 'off: Send is held'); assert.ok(a0.op < 0.6, 'held looks held: opacity ' + a0.op);
    const n0 = await page.evaluate(() => window.__calls.length); await page.click('#dSend'); await sleep(300); assert.match(await page.$eval('#dSendMsg', (e) => e.textContent), /Paid sending is off\. Slide the switch next to this button/); assert.deepEqual(await page.evaluate((n) => window.__calls.slice(n).map((c) => c.p).filter((p) => /quote|send$|approve/.test(p)), n0), [], 'the held button asks no price and sends nothing');
    await page.click('#dSwBtn'); await sleep(500); a0 = await arm(); assert.deepEqual([a0.on, a0.text, a0.held, a0.aria], ['true', 'Paid sending on', false, 'false'], 'on: Send is free'); assert.ok(a0.op > 0.9);
    await page.click('#dSwBtn'); await sleep(500); a0 = await arm(); assert.deepEqual([a0.on, a0.held], ['false', true], 'and off again');
    await page.select('#dProvSel', 'openart'); await sleep(400); assert.equal(await page.$('#dSwBtn'), null, 'export only: no switch'); assert.equal(await page.$eval('#dSend', (e) => e.classList.contains('held')), false); await page.select('#dProvSel', 'higgsfield'); await sleep(400);
    assert.equal(d.file, 'Video platforms…');
    // Tein: the chip shows the masked key
    await page.select('#dProvSel', 'tein'); await sleep(400); assert.match(await page.$eval('#dKeyRow', (e) => e.textContent), /Tein key ••beef/); assert.match(await page.$eval('#dKey', (e) => e.textContent), /Tein key ••beef/);
    await page.select('#dProvSel', 'openart'); await sleep(300); assert.equal(await page.$eval('#dKeyRow', (e) => e.textContent), '', 'export only: no chip');
    await page.select('#dProvSel', 'magnific'); await sleep(400); assert.match(await page.$eval('#dKeyRow', (e) => e.textContent), /Magnific not signed in\s*Set up in Settings/, 'D118: Magnific has a status chip like Higgsfield');
    await page.select('#dProvSel', 'higgsfield'); await sleep(400);
    // "Set up in Settings" opens Settings on Video platforms, over the draft page, at Higgsfield's box
    await page.click('#dPvSet'); await sleep(800);
    const s = await page.evaluate(() => { const p = document.querySelector('#tnSetPanel'), r = p.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return { open: getComputedStyle(p).display !== 'none', cat: p.querySelector('[aria-selected=true]').textContent, onTop: p.contains(top), focus: document.activeElement && document.activeElement.closest('[data-pf]') && document.activeElement.closest('[data-pf]').dataset.pf }; });
    assert.deepEqual(s, { open: true, cat: 'Video platforms', onTop: true, focus: 'higgsfield' });
    // sign in there; after Settings closes, the draft's chip reads again
    await page.click('#pfHfIn'); await page.waitForFunction(() => /Signed in/.test(document.querySelector('[data-pf="higgsfield"] .st').textContent), { timeout: 15000 });
    await page.click('#tsX'); await sleep(800); await page.waitForSelector('#dKeyRow', { timeout: 10000 });
    assert.match(await page.$eval('#dKeyRow', (e) => e.textContent), /Signed in to Higgsfield/); assert.match(await page.$eval('#dKey', (e) => e.textContent), /Signed in to Higgsfield/);
    // the top-right status link opens Settings too
    await page.click('#dKey'); await sleep(600); assert.equal(await page.$eval('#tnSetPanel', (e) => getComputedStyle(e).display !== 'none'), true); await page.click('#tsX'); await sleep(300);
    assert.deepEqual(errs, []);
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK97: the Speed graph eye

// ---------------------------------------------------------------- AK98: screenshots Nebula and Light, text 4.5:1 in the new boxes
test('screenshots and reading (AK98): Video platforms and the draft chip in Nebula and Light; the text of the new boxes 4.5:1 in five themes', { timeout: 420000 }, async (t) => {
  const browser = await browserOr(t); if (!browser) return; const srv = await staticServer(); const fails = {};
  try {
    for (const { id } of THEMES) {
      const { page } = await openEditor(browser, srv, { theme: id, width: 1600, height: 1000 });
      await page.click('#tnGear'); await sleep(700);
      await page.click('#pfCfSave'); await sleep(250); await page.click('#pfCfTest'); await sleep(400);
      const low = await page.evaluate(() => { const out = []; for (const e of document.querySelectorAll('#tsPlat *')) { if (!e.getClientRects().length || e.closest('[hidden]')) continue; const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own || e.matches('option')) continue;
        const cs = getComputedStyle(e), fill = window.__rgb(cs.backgroundColor), bg = fill[3] > 0.5 ? window.__over(fill, window.__bg(e.parentElement)) : window.__bg(e), v = window.__ratio(window.__rgb(cs.color), bg); if (v < 4.5) out.push(`"${e.textContent.trim().slice(0, 30)}" ${v.toFixed(2)}`); } return out; });
      if (low.length) fails[id] = low;
      if (id === 'nebula' || id === 'light') {
        await page.$eval('#tnSetPanel .spane', (e) => { e.scrollTop = 0; }); await sleep(100); await page.screenshot({ path: path.join(SHOTS, `settings-platforms-round10-${id}.png`) });
        await page.$eval('[data-pf="comfyui"]', (e) => e.scrollIntoView({ block: 'start' })); await sleep(150); await page.screenshot({ path: path.join(SHOTS, `settings-local-round10-${id}.png`) });
        await page.click('#tsX'); await sleep(300); await page.evaluate(() => window.ED.draft.openDraft('x2026')); await page.waitForSelector('#dProvSel', { timeout: 15000 }); await sleep(700);
        await page.screenshot({ path: path.join(SHOTS, `draft-chip-round10-${id}.png`) });
      }
      await page.close();
    }
    assert.deepEqual(fails, {});
  } finally { await browser.close(); await srv.close(); }
});

// ---------------------------------------------------------------- AK99: budgets, versions, marks
test('budgets and marks (AK99): start layer within 150 KiB, settings-ui.css within 12 KiB, ui-skin.css untouched, cache keys bumped, version 0.1.5-fork.8, the changed spots in Sirio\'s files marked', () => {
  const size = (f) => fs.statSync(path.join(ROOT, f)).size, read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const files = ['theme.css', 'theme-ui.js', 'shell.js', 'shell.css', 'state-ui.js', 'shortcuts.js', 'tools-ui.js', 'windows-ui.js', 'credit-ui.js'], start = files.reduce((n, f) => n + size(f), 0) + size('brand/lucia-si_48.png');
  console.log(`# start layer: ${start} B of 153600 (${153600 - start} B free); settings-ui.css ${size('settings-ui.css')} B; platforms-ui.js ${size('plugins/dev/platforms-ui.js')} B; tein-ui.js ${size('tein-ui.js')} B; ui-skin.css ${size('ui-skin.css')} B`);
  assert.ok(start <= 150 * 1024, 'start layer ' + start); assert.ok(size('settings-ui.css') <= 12 * 1024); assert.equal(size('ui-skin.css'), 12281, 'ui-skin.css untouched'); assert.ok(size('plugins/dev/platforms-ui.js') <= 21 * 1024 /* ADR 0021: + the partner links and channels that left links.js */, 'platforms-ui.js ' + size('plugins/dev/platforms-ui.js'));   // round 11: 16 -> 18 KiB for start folder, Start, Stop; D118: 18 -> 19 KiB for the sign-in of Magnific and OpenArt (loads only when Settings opens, not at the start)
  assert.match(read('shell.js'), /CSS_V = '14'/); assert.match(read('tein-ui.js'), /settings-ui\.css\?v=6/); assert.match(read('tein-ui.js'), /pluginUi\(BR\)/);   /* ADR 0021: the plugin's module, cache key = plugin version */   // round 11 (was v=1), D118 (was v=4), D138 (was v=3 and v=5), D139 (settings v=5)
  assert.match(read('package.json'), /"version": "0\.18\.1"/); assert.match(read('tein-ui.js'), /0\.18\.1/); /* round 11 (was fork.8) */ assert.match(read('CHANGELOG.md'), /## 0\.1\.5-fork\.8 - 2026-11-21/);
  for (const [f, marks] of [['draft.js', ['fork (D75)']], ['bridge.mjs', ['fork (D75)']], ['plugins/dev/plugin.mjs', ['fork (D76)', 'fork (D77, ADR 0014)']] /* ADR 0021: the Topview key and the local platforms moved into 3DBE dev */, ['tein-ui.js', ['fork (D74)']], ['generations.js', ['fork (D75)']], ['shell.css', ['D80']], ['keystore.mjs', ['fork.8, ADR 0014']]]) for (const m of marks) assert.ok(read(f).includes(m), f + ' ' + m);
  assert.doesNotMatch(read('draft.js'), /id = 'keyDlg'|kdSave|\/connect`, '(POST|DELETE)'|type="password"/, 'no setup left in the draft page');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'adr', '0014-local-platform-address.md')), 'ADR 0014');
  const render = read('render.mjs'); for (const f of ['platforms-ui', 'settings-ui', 'comfyui']) assert.doesNotMatch(render, new RegExp(f), 'render.mjs loads no fork file: ' + f);
});

// ---------------------------------------------------------------- D81: four small fixes before fork.8 ships

// ================================================================ the second model's review (M1 to M4, L5, L6), each written red first
const TEIN_KEY = 'sk_test_' + 'e1f0'.repeat(16), TEIN_OK = 'sk_test_' + 'a0b1'.repeat(16), TEIN_OK2 = 'sk_test_' + 'c2d3'.repeat(16), TEIN_SLOW = 'sk_test_' + '5105'.repeat(16);
const leak = (s, k) => String(s).includes(k) || String(s).includes(k.slice(8, 40));
const until = async (fn, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await new Promise((ok) => setTimeout(ok, 200)); } };

test('M1: an upstream error that echoes the key never carries it to the page, the log, error.txt or send-log.txt', async (t) => {
  const tn = await standIn((c) => {   // a Tein stand-in that puts the key it was sent into every error, body and header
    const echo = (c.headers.authorization || '').replace('Bearer ', ''), msg = 'bad key ' + echo + ' (Bearer ' + echo + ')';
    if (c.path === '/v1/jobs') return { status: 400, headers: { 'x-echo': echo }, json: { error: { code: 'odd_error', message: msg } } };
    if (c.path === '/v1/generate') return { status: 400, headers: { 'x-echo': echo }, json: { error: { code: 'invalid_params', message: msg } } };
  });
  const TV = 'tv-echo-key-0123456789', tv = await standIn((c) => {
    const echo = c.headers.authorization || '';
    if (c.path === '/user/credit/detail') return c.headers['topview-uid'] === 'uid-echo' ? { status: 200, headers: { 'x-echo': echo }, json: { code: '4000', message: 'field refused for ' + echo + ' ' + TV } } : { status: 500, json: { code: '500', message: 'down ' + echo } };
  });
  const b = await startBridge({ S3DBE_TEST: '1', TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TOPVIEW_API_BASE: tv.url, TEIN_NETWORK: '1', TEIN_SEND: '1', TEIN_API_KEY: TEIN_KEY, TOPVIEW_UID: 'uid-echo', TOPVIEW_API_KEY: TV });
  t.after(async () => { await b.stop(); await tn.close(); await tv.close(); });
  const answers = [];
  answers.push((await b.api('/key/test', 'POST', {})).json);
  answers.push((await b.api('/api/providers/topview/check', 'POST', {})).json);
  answers.push((await b.api('/api/providers/topview/key', 'POST', { uid: 'uid-other', key: 'tv-other-key-98765' })).json);
  for (const a of answers) { assert.ok(!leak(JSON.stringify(a), TEIN_KEY), 'Tein key in ' + JSON.stringify(a)); assert.ok(!JSON.stringify(a).includes(TV), 'Topview key in ' + JSON.stringify(a)); assert.ok(!JSON.stringify(a).includes('tv-other-key-98765'), 'candidate key in ' + JSON.stringify(a)); }
  assert.ok(answers.every((a) => JSON.stringify(a).length < 2000), 'short answers');
  // a finalize that fails upstream: error.txt, the draft state, send-log.txt
  const { makeDraft } = await import('../../../test/helpers.mjs'); const d = await makeDraft(b, { approve: { provider: 'tein' } }), dir = path.join(b.drafts, d.id);
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify({ id: 'job-1', via: 'rest', provider: 'tein', attempt: 'a20260101000000000-0000aaaa' /* D120 round 4 (F9): a job without an attempt is a job of v0.2.0 and needs the explicit word */ })); fs.writeFileSync(path.join(dir, 'result.mp4'), Buffer.alloc(64));
  assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  const q = (await b.api(`/api/drafts/${d.id}/quote?provider=tein&kind=finalize&resolution=1080p`)).json;
  assert.equal((await b.api(`/api/drafts/${d.id}/finalize`, 'POST', { confirm: 'finalize', resolution: '1080p', quote: q.quoteId })).status, 200);
  const st = await until(async () => { const s = (await b.api(`/api/drafts/${d.id}`)).json; return s.error ? s : null; });
  assert.ok(st && st.error, 'the finalize failed upstream'); assert.match(st.error, /Tein refused a field/);
  const files = ['error.txt', 'send-log.txt'].map((f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { return ''; } });
  for (const text of [JSON.stringify(st), ...files, b.log()]) assert.ok(!leak(text, TEIN_KEY) && !text.includes(TV), 'a key leaked: ' + text.slice(0, 400));
  assert.ok(fs.readFileSync(path.join(dir, 'error.txt'), 'utf8').length < 400, 'error.txt is capped');
});

test('M2: Topview classifies HTTP 401 and 403 first, needs HTTP success for "accepted", saves unchecked only when Topview was unavailable', async (t) => {
  const tv = await standIn((c) => {
    const k = (c.headers.authorization || '').replace('Bearer ', '');
    if (k === 'k401-nobody-0000') return { status: 401, raw: '' };
    if (k === 'k401-code4000-00') return { status: 401, json: { code: '4000', message: 'x' } };
    if (k === 'k403-code200-000') return { status: 403, json: { code: '200', result: { remainCredit: 9 } } };
    if (k === 'k500-code200-000') return { status: 500, json: { code: '200', result: { remainCredit: 9 } } };
    if (k === 'k400-code200-000') return { status: 400, json: { code: '200', result: { remainCredit: 9 } } };
    if (k === 'k200-code4000-00') return { status: 200, json: { code: '4000', message: 'field' } };
    return { status: 200, json: { code: '200', result: { remainCredit: 3.5 } } };
  });
  const b = await startBridge({ S3DBE_TEST: '1', TOPVIEW_API_BASE: tv.url, TEIN_NETWORK: '1' }); t.after(async () => { await b.stop(); await tv.close(); });
  const save = (key) => b.api('/api/providers/topview/key', 'POST', { uid: 'uid-1', key }), saved = async () => (await b.api('/api/providers')).json.providers.find((p) => p.id === 'topview').auth.set;
  for (const k of ['k401-nobody-0000', 'k401-code4000-00', 'k403-code200-000']) { const r = await save(k); assert.equal(r.status, 400, k); assert.equal(r.json.refused, true, k); assert.equal(await saved(), false, k + ' was not saved'); }
  for (const k of ['k400-code200-000', 'k200-code4000-00']) { const r = await save(k); assert.equal(r.status, 400, k); assert.equal(await saved(), false, k + ' (not accepted, not unavailable) was not saved'); }
  let r = await save('k500-code200-000'); assert.equal(r.status, 200); assert.deepEqual([r.json.checked, r.json.auth.set], [false, true], 'a 500 is "unavailable": saved unchecked, never "accepted"'); assert.match(r.json.unchecked, /500/);
  r = await save('good-key-1234567'); assert.deepEqual([r.status, r.json.checked, r.json.balance], [200, true, 3.5]);
});


test('M4: a removal that fails is reported; a removal during a pending save wins; the answer names what is still in use', async (t) => {
  const { delSecret, setSecret } = await import('../../../keystore.mjs');
  const dir = fs.mkdtempSync(path.join(ROOT, 'out', 'ks-')); const old = process.env.STREET_POV_CONFIG_DIR, oldKs = process.env.KEY_STORE;
  process.env.STREET_POV_CONFIG_DIR = dir; process.env.KEY_STORE = 'plain'; t.after(() => { process.env.STREET_POV_CONFIG_DIR = old; process.env.KEY_STORE = oldKs; fs.rmSync(dir, { recursive: true, force: true }); });
  fs.mkdirSync(path.join(dir, 'stuck'));   // a path that cannot be unlinked
  await assert.rejects(delSecret('stuck'), /could not remove|EPERM|EISDIR|EACCES/i, 'an unlink failure is not swallowed');
  await setSecret('gone', 'value-12345'); await delSecret('gone'); await delSecret('gone');   // already absent is fine
  // the helper: DELETE while the Topview check of a save is still running
  let release; const gate = new Promise((ok) => { release = ok; });
  const tv = await standIn(async (c) => { if (c.path === '/user/credit/detail') { await gate; return { json: { code: '200', result: { remainCredit: 1 } } }; } });
  const cred = path.join(dir, 'skill.json'); fs.writeFileSync(cred, JSON.stringify({ uid: 'skill-uid-1', api_key: 'skill-key-123456789' }));
  const b = await startBridge({ S3DBE_TEST: '1', TOPVIEW_API_BASE: tv.url, TEIN_NETWORK: '1', TOPVIEW_CRED_FILE: cred }); t.after(async () => { release(); await b.stop(); await tv.close(); });
  const pending = b.api('/api/providers/topview/key', 'POST', { uid: 'uid-1', key: 'pending-key-123456' }); await new Promise((ok) => setTimeout(ok, 300));
  const del = b.api('/api/providers/topview/key', 'DELETE'); await new Promise((ok) => setTimeout(ok, 100)); release();
  const [p, d] = await Promise.all([pending, del]);
  assert.equal(p.status, 409, 'the save that lost to the removal says so: ' + JSON.stringify(p.json)); assert.match(p.json.error, /removed/);
  assert.ok(!fs.existsSync(path.join(b.cfg, 'topview')), 'nothing written after the removal');
  assert.deepEqual([d.json.auth.set, d.json.auth.from], [true, 'file'], 'the answer names the source that is still in use (the Topview skill)');
});

test('L5: the ComfyUI address may not reach the editor or the helper through another name for this computer', async (t) => {
  const { normAddress, checkHost } = await import('../providers/comfyui.mjs');
  const self = [5812, 5811], look = async (h) => ({ 'comfy-alias.test': [{ address: '127.0.0.1', family: 4 }], 'far.test': [{ address: '100.92.19.57', family: 4 }] }[h] || [{ address: h, family: h.includes(':') ? 6 : 4 }]);
  for (const a of ['http://[::ffff:127.0.0.1]:5812', 'http://0.0.0.0:5811', 'http://[::]:5812', 'http://comfy-alias.test:5812', 'http://127.1.2.3:5811']) { const n = normAddress(a, self); const r = n.error ? n : await checkHost(n.address, self, look); assert.ok(r.error, a + ' ' + JSON.stringify(r)); assert.match(r.error, /editor itself/, a); }
  for (const a of ['http://comfy-alias.test:8190', 'http://far.test:5812', 'http://[::ffff:127.0.0.1]:8190']) { const n = normAddress(a, self); assert.ok(n.address, a); const r = await checkHost(n.address, self, look); assert.ok(!r.error && r.addresses.length, a + ' ' + JSON.stringify(r)); }
  const b = await startBridge({ TEIN_NETWORK: '1' }); t.after(b.stop);
  for (const a of ['http://[::ffff:127.0.0.1]:' + b.port, 'http://0.0.0.0:' + b.port, 'http://localhost.:' + b.port]) { const r = await b.api('/api/local-platforms/comfyui', 'PUT', { address: a, workflow: 'MiniMax H3 Character Swap v1.1' }); assert.equal(r.status, 400, a + ' ' + JSON.stringify(r.json)); }
});

test('L6: a short key never shows whole: the suffix only from 12 characters, for the environment, the skill file and a saved key', async (t) => {
  const cfgFile = path.join(ROOT, 'out', 'l6-skill-' + process.pid + '.json'); fs.mkdirSync(path.dirname(cfgFile), { recursive: true }); fs.writeFileSync(cfgFile, JSON.stringify({ uid: 'u1', api_key: 'sk9' }));
  t.after(() => fs.rmSync(cfgFile, { force: true }));
  const auth = async (b) => (await b.api('/api/providers')).json.providers.find((p) => p.id === 'topview').auth;
  const b1 = await startBridge({ TEIN_NETWORK: '0', TOPVIEW_UID: 'e1', TOPVIEW_API_KEY: 'ab12', TEIN_API_KEY: 'k77' }); t.after(b1.stop);
  let a = await auth(b1); assert.deepEqual([a.set, a.from, a.last4, a.uid4], [true, 'env', null, null]);
  const ks = (await b1.api('/key/status')).json; assert.deepEqual([ks.set, ks.last4], [true, null], 'a short TEIN_API_KEY shows as set only');
  const b2 = await startBridge({ TEIN_NETWORK: '0', TOPVIEW_CRED_FILE: cfgFile }); t.after(b2.stop);
  a = await auth(b2); assert.deepEqual([a.from, a.last4], ['file', null]); assert.ok(!JSON.stringify(await b2.api('/api/providers')).includes('"sk9"'));
  await b2.api('/api/providers/topview/key', 'POST', { uid: 'uid-long-1', key: 'short9key' }); a = await auth(b2); assert.deepEqual([a.from, a.last4, a.uid4], ['editor', null, 'ng-1'.slice(-4)]);
  await b2.api('/api/providers/topview/key', 'POST', { uid: 'uid-long-1', key: 'a-long-enough-key-7788' }); a = await auth(b2); assert.equal(a.last4, '7788');
});
