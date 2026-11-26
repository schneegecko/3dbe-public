// Test helpers: start the local helper (bridge.mjs) on a spare port with paid sending locked off and an empty,
// temporary secret store, and make a small draft to test with. Nothing here talks to a real provider.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIVE } from '../tools/public-edition.mjs';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const PAGE_PORT = 5911;
export const ORIGIN = `http://localhost:${PAGE_PORT}`;

/** ADR 0021: register the plugins of this checkout (3DBE dev) in the provider list, as the helper does at start. For
 * tests that import providers/index.mjs and expect the pro providers. Once per test process. */
let pro = null;
export function loadDev() {
  return pro || (pro = (async () => { const { loadPlugins } = await import('../plugin-host.mjs'), idx = await import('../providers/index.mjs');
    const R = await loadPlugins({ root: ROOT, coreVersion: JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version, coreProviders: idx.CORE_PROVIDERS });
    const bad = R.plugins.filter((p) => !p.ok); if (bad.length) throw new Error('plugin did not load: ' + bad.map((p) => p.problem).join('; '));
    idx.usePlugins(R); return R; })());
}

/** A port nobody listens on right now, handed out by the system. Test files run at the same time; a port drawn at
 * random from a fixed range once hit another file's helper (and 5939 belongs to TeamViewer). */
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

/** the key provider of 3DBE dev reads no key of this computer in a test (its name from the filter, spelled in parts) */
const KP = FIVE.source.split('|')[1].toUpperCase();
export const noKeys = (dir) => ({ [KP + '_CRED_FILE']: path.join(dir, 'no-key.json'), [KP + '_UID']: '', [KP + '_API_KEY']: '' });

/** `opts.port` is only for the helper's own test (a port that is already taken).
 * D116 (flaky tests, 22.11.2026): every helper keeps its drafts in a folder of its own (`b.drafts`, S3DBE_DRAFTS with
 * S3DBE_TEST=1), unless the test passes one. Test files run at the same time; with one shared drafts/ two helpers made the
 * same draft id in the same second, and one test's stop() deleted the other's draft while it rendered. */
export async function startBridge(env = {}, opts = {}) {
  const port = opts.port || await freePort(), cfg = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-test-'));
  const own = !env.S3DBE_DRAFTS, drafts = env.S3DBE_DRAFTS ? path.resolve(env.S3DBE_DRAFTS) : fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-drafts-'));
  const child = spawn(process.execPath, ['bridge.mjs'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, BRIDGE_PORT: String(port), PORT: String(port), PAGE_PORT: String(PAGE_PORT), TEIN_PRICING: '0', KEY_STORE: 'plain', STREET_POV_CONFIG_DIR: cfg, ...noKeys(cfg), TEIN_API_KEY: '', PROMPT_WRITER: 'simple', S3DBE_TEST: '1', ...env, S3DBE_DRAFTS: drafts } });
  let log = ''; child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`, mine = `draft bridge on ${base}`;
  // Ready means: our own child says it listens. An answer on the port alone could come from another process.
  for (let i = 0; ; i++) {
    if (log.includes(mine)) break;
    if (child.exitCode !== null || i === 100) { child.kill(); fs.rmSync(cfg, { recursive: true, force: true }); if (own) fs.rmSync(drafts, { recursive: true, force: true }); throw new Error('the helper did not start on ' + base + ':\n' + log); }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  const made = [];
  const api = async (p, method = 'GET', body, headers = {}) => { const r = await fetch(base + p, { method, headers: { origin: ORIGIN, ...(body != null ? { 'content-type': 'application/json' } : {}), ...headers }, body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch (e) { j = t; } return { status: r.status, json: j }; };
  // stop: only this helper's own drafts, in its own folder; b.keepDrafts keeps the folder for a second helper (a restart)
  const b = { port, base, cfg, drafts, api, made, keepDrafts: false, log: () => log };
  b.stop = async () => { if (child.exitCode === null) { child.kill(); await new Promise((ok) => child.on('exit', ok)); } if (!b.keepDrafts) { for (const id of made) fs.rmSync(path.join(drafts, id), { recursive: true, force: true }); if (own) fs.rmSync(drafts, { recursive: true, force: true }); } fs.rmSync(cfg, { recursive: true, force: true }); };
  return b;
}

let jpeg = null;
export function refJpeg() { if (jpeg) return jpeg; const f = path.join(os.tmpdir(), 's3dbe-ref-' + process.pid + '.jpg'); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=640x360', '-frames:v', '1', f]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests'); jpeg = fs.readFileSync(f).toString('base64'); fs.unlinkSync(f); return jpeg; }

/** A 12 s draft with the example prompt and one reference picture; approved when `approve` is given (an object merged into the approval). */
export async function makeDraft(b, { approve = null, ref = true, seconds = 12 } = {}) {
  const r = await b.api('/api/drafts', 'POST', { page: 'projects/midnight-courier-2/index.html', look: 'sketch', take: { seconds }, directions: { general: '', scenes: [] }, project: {} });
  const id = r.json.id; b.made.push(id);
  await b.api(`/api/drafts/${id}/dev-prompt`, 'POST', {});
  if (ref) await b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'character', character: 'Rider', type: 'image/jpeg', name: 'rider.jpg', data: refJpeg() });
  let st = (await b.api(`/api/drafts/${id}`)).json;
  if (approve) st = (await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds, look: 'sketch', prompt: st.prompt, ...approve })).json;
  return { id, state: st };
}
export const scrub = (o, id) => JSON.parse(JSON.stringify(o).split(id).join('<ID>'));

/** A stand-in HTTP server for a provider. `handler(req, body)` returns { status, json, headers } or undefined (404). */
export async function standIn(handler) {
  const calls = [];
  const server = http.createServer(async (req, res) => { const ch = []; for await (const c of req) ch.push(c); const raw = Buffer.concat(ch), text = raw.toString('utf8'); let json = null; try { json = JSON.parse(text); } catch (e) {}
    const call = { method: req.method, url: req.url, path: req.url.split('?')[0], query: new URL(req.url, 'http://x').searchParams, headers: req.headers, json, text, bytes: raw.length }; calls.push(call);
    const out = (await handler(call)) || { status: 404, json: { error: 'not found' } }; res.writeHead(out.status || 200, { 'content-type': 'application/json', ...(out.headers || {}) }); res.end(out.raw != null ? out.raw : JSON.stringify(out.json ?? {})); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, calls, close: () => new Promise((ok) => server.close(ok)) };
}
