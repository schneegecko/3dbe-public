// AK10 #4 (Codex review 25.11.2026): the page server (serve.mjs) serves under /plugins/ only the browser files of plugins the helper
// loaded (addUi), as the helper lists them. A plugin left out, S3DBE_NO_PLUGINS=1, a file no addUi() named: 404. Also: a backslash
// in the address is a slash, so it cannot reach a hidden folder or a plugin file past these checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { ROOT, noKeys } from './helpers.mjs';

const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

async function startServe(env) {
  const [port, bport] = [await freePort(), await freePort()], cfg = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-serve-')), drafts = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-drafts-'));
  const child = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), BRIDGE_PORT: String(bport), TEIN_PRICING: '0', KEY_STORE: 'plain', STREET_POV_CONFIG_DIR: cfg, ...noKeys(cfg), TEIN_API_KEY: '', PROMPT_WRITER: 'simple', S3DBE_TEST: '1', TEIN_SEND: '0', S3DBE_DRAFTS: drafts, ...env } });
  let log = ''; child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
  for (let i = 0; !(log.includes(`localhost:${port}`) && log.includes(`draft bridge on http://127.0.0.1:${bport}`)); i++) {
    if (child.exitCode !== null || i === 150) { child.kill(); throw new Error('serve.mjs did not start:\n' + log); }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  const get = async (p) => { const r = await fetch(`http://127.0.0.1:${port}${p}`); return { status: r.status, text: await r.text() }; };
  const stop = async () => { if (child.exitCode === null) { child.kill(); await new Promise((ok) => child.on('exit', ok)); } fs.rmSync(cfg, { recursive: true, force: true }); fs.rmSync(drafts, { recursive: true, force: true }); };
  return { get, stop, log: () => log };
}

// a throwaway plugin outside the core folder: one browser module named by addUi(), one file it did not name
function tmpPlugin(id, { coreRange } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-uiplug-')), P = path.join(dir, id);
  const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  fs.mkdirSync(path.join(P, 'ui'), { recursive: true });
  fs.writeFileSync(path.join(P, 'plugin.json'), JSON.stringify({ id, name: id, version: '1.0.0', coreRange: coreRange || core }));
  fs.writeFileSync(path.join(P, 'plugin.mjs'), "export function register(core) { core.addUi('ui/mod.js'); }");
  fs.writeFileSync(path.join(P, 'ui', 'mod.js'), 'export const ok = 1;\n');
  fs.writeFileSync(path.join(P, 'notes.txt'), 'not for the page\n');
  return { dir, P };
}

test('AK10 #4: core alone (S3DBE_NO_PLUGINS=1): nothing under /plugins/ is served, the editor is', async (t) => {
  const s = await startServe({ S3DBE_NO_PLUGINS: '1' }); t.after(() => s.stop());
  assert.equal((await s.get('/index.html')).status, 200);
  for (const p of ['/plugins/dev/plugin.json', '/plugins/dev/platforms-ui.js', '/plugins/dev/README.md', '/Plugins/dev/plugin.json', '/plugins%5Cdev%5Cplugin.json', '/./plugins/dev/plugin.json', '/x/../plugins/dev/plugin.json', '/plugins./dev/plugin.json', '/plugins%20/dev/plugin.json'])
    assert.equal((await s.get(p)).status, 404, p);
});

test('AK10 #4: a loaded plugin: only the files its addUi() named; a plugin left out serves nothing', async (t) => {
  const good = tmpPlugin('zzui'), old = tmpPlugin('zzold', { coreRange: '>=9.0.0 <10.0.0' });
  const s = await startServe({ S3DBE_NO_PLUGINS: '', S3DBE_PLUGIN_DIRS: [good.P, old.P].join(path.delimiter) });
  t.after(async () => { await s.stop(); fs.rmSync(good.dir, { recursive: true, force: true }); fs.rmSync(old.dir, { recursive: true, force: true }); });
  const m = await s.get('/plugins/zzui/ui/mod.js'); assert.equal(m.status, 200); assert.match(m.text, /export const ok = 1/);
  for (const p of ['/plugins/zzui/notes.txt', '/plugins/zzui/plugin.json', '/plugins/zzui/plugin.mjs', '/plugins/zzold/ui/mod.js', '/plugins/zzold/plugin.json'])
    assert.equal((await s.get(p)).status, 404, p);
});

const DEV = fs.existsSync(path.join(ROOT, 'plugins', 'dev', 'plugin.json')) ? false : 'no plugin in plugins/dev of this checkout';
test('AK10 #4: the plugin of this checkout (plugins/dev): its browser module loads, its other files do not', { skip: DEV }, async (t) => {
  const s = await startServe({ S3DBE_NO_PLUGINS: '' }); t.after(() => s.stop());
  const I = await (await fetch(s.log().match(/draft bridge on (http:\/\/127\.0\.0\.1:\d+)/)[1] + '/api/info')).json();
  assert.ok(I.pluginFiles.length >= 1, 'the helper lists its UI files');
  for (const f of I.pluginFiles) { const r = await s.get(f.url); assert.equal(r.status, 200, f.url); }
  for (const p of ['/plugins/dev/plugin.json', '/plugins/dev/README.md', '/plugins/dev/plugin.mjs', '/plugins/dev/providers/tein.mjs', '/plugins/dev/test/d118.test.mjs'])
    assert.equal((await s.get(p)).status, 404, p);
});

test('AK10 #4: a backslash in the address is a slash: no hidden folder through it', async (t) => {
  const s = await startServe({ S3DBE_NO_PLUGINS: '1' }); t.after(() => s.stop());
  assert.equal((await s.get('/%5C.git%5CHEAD')).status, 404);
  assert.equal((await s.get('/.git/HEAD')).status, 404);
});
