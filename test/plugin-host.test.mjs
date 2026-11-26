// Plugin loader of the core (D148, ADR 0021). Every case builds its own plugin folder in a temp dir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { loadPlugins, satisfies, pluginDirs } = await import('../plugin-host.mjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-plug-'));
function plugin(root, id, { json, code } = {}) {
  const d = path.join(root, id); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'plugin.json'), typeof json === 'string' ? json : JSON.stringify({ id, name: 'Test ' + id, version: '0.17.0', coreRange: '>=0.17.0 <0.18.0', ...(json || {}) }));
  fs.writeFileSync(path.join(d, 'plugin.mjs'), code || 'export function register(core) {}');
  return d;
}
const adapter = (id, more = '') => `{ id: '${id}', label: '${id}', mode: 'api', limits: { secs: [4, 15] }, draft: { resolution: '480p' }, finalizeTo: [], tags: { video: () => '@Video1', image: (n) => '@Image' + n, audio: (n) => '@Audio' + n }, auth: async () => ({ set: false }), check: async () => ({ ok: false }), price: async () => ({ amount: null }), buildRequest: () => ({}), submit: async () => ({ id: 'j' }), poll: async () => ({ state: 'unknown' })${more} }`;

test('satisfies reads the ranges of plugin.json', () => {
  assert.equal(satisfies('0.17.0', '>=0.17.0 <0.18.0'), true);
  assert.equal(satisfies('0.17.3', '>=0.17.0 <0.18.0'), true);
  assert.equal(satisfies('0.18.0', '>=0.17.0 <0.18.0'), false);
  assert.equal(satisfies('0.16.9', '>=0.17.0 <0.18.0'), false);
  assert.equal(satisfies('1.2.3', '1.2.3'), true);
  assert.equal(satisfies('1.2.3', '>1.2.3'), false);
  assert.equal(satisfies('1.2.3', '<=1.2.3'), true);
  assert.equal(satisfies('1.2.3', 'nonsense'), false, 'a range that cannot be read never fits');
  assert.equal(satisfies('1.2.3', ''), false);
});

test('folders: plugins/<id> with plugin.json, then S3DBE_PLUGIN_DIRS; folders without plugin.json are skipped', () => {
  const root = tmp(), extra = tmp();
  plugin(path.join(root, 'plugins'), 'pro'); fs.mkdirSync(path.join(root, 'plugins', 'empty'));
  const e = plugin(extra, 'other');
  const dirs = pluginDirs(root, { S3DBE_PLUGIN_DIRS: [e, path.join(extra, 'missing')].join(path.delimiter) });
  assert.deepEqual(dirs, [path.join(root, 'plugins', 'pro'), e]);
  assert.deepEqual(pluginDirs(tmp(), {}), [], 'no plugins folder: no plugin, no error');
});

test('a fitting plugin registers providers, sign-ins, routes, local mode, ui and cast tags', async () => {
  const root = tmp();
  plugin(path.join(root, 'plugins'), 'pro', { code: `
    export function register(core) {
      core.addProvider(${adapter('alpha')}, { order: 10 });
      core.addProvider(${adapter('beta', ", mode: 'local'")}, { order: 40 });
      core.addSignIn('alpha', { connectStart: () => 1, connectFinish: () => 1, disconnect: () => 1 });
      core.addRoute('POST', '/api/providers/alpha/key', () => 'ok', { origin: true });
      core.addRoute('GET', '/api/p/pro/status', () => 'ok');
      core.addLocalMode({ provider: 'beta', send: async () => {}, cancel: async () => {}, label: 'Beta' });
      core.addUi('ui/pro.js');
      core.addCastTags('alpha', { label: 'Alpha', video: '@Video1', image: '@Image{n}', first: 1, max: 30 });
    }` });
  fs.mkdirSync(path.join(root, 'plugins', 'pro', 'ui')); fs.writeFileSync(path.join(root, 'plugins', 'pro', 'ui', 'pro.js'), '');
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: () => {} });
  assert.deepEqual(R.plugins.map((p) => [p.id, p.ok]), [['pro', true]]);
  assert.deepEqual(R.providers.map((p) => [p.adapter.id, p.order, p.plugin]), [['alpha', 10, 'pro'], ['beta', 40, 'pro']]);
  assert.deepEqual(Object.keys(R.signIns), ['alpha']);
  assert.deepEqual(R.routes.map((r) => [r.method, r.path, r.origin]), [['POST', '/api/providers/alpha/key', true], ['GET', '/api/p/pro/status', true]], 'origin is checked unless a route says otherwise');
  assert.equal(R.localMode.provider, 'beta');
  assert.deepEqual(R.ui.map((u) => u.url), ['/plugins/pro/ui/pro.js']);
  assert.equal(R.ui[0].file, path.join(root, 'plugins', 'pro', 'ui', 'pro.js'));
  assert.equal(R.castTags.alpha.label, 'Alpha');
});

test('a plugin that does not fit is left out with one readable problem, the core starts', async () => {
  const root = tmp(), P = path.join(root, 'plugins'), lines = [];
  plugin(P, 'old', { json: { coreRange: '>=0.16.0 <0.17.0', version: '0.16.1' } });
  plugin(P, 'broken', { json: '{ not json' });
  plugin(P, 'throws', { code: `export function register(core) { core.addProvider(${adapter('gamma')}, { order: 5 }); throw new Error('boom'); }` });
  plugin(P, 'noreg', { code: 'export const x = 1;' });
  plugin(P, 'wrongid', { json: { id: 'other' } });
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: (l) => lines.push(l) });
  const by = Object.fromEntries(R.plugins.map((p) => [path.basename(p.dir), p]));
  assert.equal(R.providers.length, 0, 'what a throwing plugin registered before the throw is dropped');
  assert.match(by.old.problem, /0\.16\.1 needs core >=0\.16\.0 <0\.17\.0, started without it/);
  assert.match(by.broken.problem, /plugin\.json/);
  assert.match(by.throws.problem, /boom/);
  assert.match(by.noreg.problem, /register/);
  assert.match(by.wrongid.problem, /folder/);
  assert.ok(R.plugins.every((p) => p.ok === false));
  assert.equal(lines.length, 5, 'one log line per plugin left out');
});

test('the API refuses what would break the core or another plugin', async () => {
  const root = tmp(), P = path.join(root, 'plugins');
  const bad = {
    coreid: `core.addProvider(${adapter('tein')}, { order: 1 })`,
    badid: `core.addProvider(${adapter('Has Space')}, { order: 1 })`,
    noauth: `core.addProvider({ id: 'delta', label: 'd', mode: 'api', tags: {} }, { order: 1 })`,
    route: `core.addProvider(${adapter('eps')}, { order: 1 }); core.addRoute('POST', '/api/drafts/x/send', () => 1)`,
    route2: `core.addRoute('GET', '/api/providers/tein/key', () => 1)`,
    signin: `core.addSignIn('tein', { connectStart() {}, connectFinish() {}, disconnect() {} })`,
    ui: `core.addUi('../../bridge.mjs')`,
    ui2: `core.addUi('missing.js')`,
  };
  for (const [id, body] of Object.entries(bad)) plugin(P, id, { code: `export function register(core) { ${body}; }` });
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: () => {}, coreProviders: ['tein', 'export'] });
  for (const p of R.plugins) assert.equal(p.ok, false, p.id + ' must be refused');
  assert.equal(R.providers.length + R.routes.length + R.ui.length + Object.keys(R.signIns).length, 0);
});

test('AK10 #7: an adapter without what the core calls later is refused at registration', async () => {
  const root = tmp(), P = path.join(root, 'plugins');
  const bad = {
    nosubmit: `core.addProvider(${adapter('a1', ', submit: undefined')}, { order: 1 })`,
    nopoll: `core.addProvider(${adapter('a2', ', poll: undefined')}, { order: 1 })`,
    nosecs: `core.addProvider(${adapter('a3', ', limits: {}')}, { order: 1 })`,
    badsecs: `core.addProvider(${adapter('a4', ", limits: { secs: [4, 'x'] }")}, { order: 1 })`,
    novideo: `core.addProvider(${adapter('a5', ', tags: { image: (n) => n, audio: (n) => n }')}, { order: 1 })`,
    noaudio: `core.addProvider(${adapter('a6', ', tags: { image: (n) => n, video: () => 1 }')}, { order: 1 })`,
    nolocalmode: `core.addProvider(${adapter('a7', ", mode: 'local'")}, { order: 1 })`,
    sparse: `core.addProvider(${adapter('a8', ', limits: { secs: [, 15] }')}, { order: 1 })`,
    reversed: `core.addProvider(${adapter('a9', ', limits: { secs: [30, 4] }')}, { order: 1 })`,
    nodraft: `core.addProvider(${adapter('b1', ', draft: undefined')}, { order: 1 })`,
    nofinal: `core.addProvider(${adapter('b2', ", finalizeTo: ['1080p']")}, { order: 1 })`,
  };
  for (const [id, body] of Object.entries(bad)) plugin(P, id, { code: `export function register(core) { ${body}; }` });
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: () => {} });
  const by = Object.fromEntries(R.plugins.map((p) => [p.id, p]));
  for (const p of R.plugins) assert.equal(p.ok, false, p.id + ' must be refused');
  assert.equal(R.providers.length, 0);
  assert.match(by.nosubmit.problem, /"a1" has no submit\(\)/); assert.match(by.nopoll.problem, /"a2" has no poll\(\)/);
  assert.match(by.nosecs.problem, /"a3" has no limits\.secs/); assert.match(by.badsecs.problem, /"a4" has no limits\.secs/);
  assert.match(by.novideo.problem, /"a5" has no tags/); assert.match(by.noaudio.problem, /"a6" has no tags/);
  assert.match(by.nolocalmode.problem, /"a7" is a local provider without the plugin's local mode/);
  assert.match(by.sparse.problem, /"a8" has no limits\.secs/); assert.match(by.reversed.problem, /"a9" has no limits\.secs/);
  assert.match(by.nodraft.problem, /"b1" has no draft\.resolution/); assert.match(by.nofinal.problem, /"b2" offers finalizeTo but has no finalize\(\)/);
});

test('AK10 #7: an export-only adapter needs no submit or poll', async () => {
  const root = tmp();
  plugin(path.join(root, 'plugins'), 'exp', { code: `export function register(core) { core.addProvider(${adapter('ex1', ", mode: 'export', submit: undefined, poll: undefined")}, { order: 1 }); }` });
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: () => {} });
  assert.deepEqual(R.plugins.map((p) => [p.id, p.ok, p.problem]), [['exp', true, null]]);
});

test('two plugins cannot claim the same provider; the second is left out', async () => {
  const root = tmp(), P = path.join(root, 'plugins');
  plugin(P, 'a1', { code: `export function register(core) { core.addProvider(${adapter('same')}, { order: 1 }); }` });
  plugin(P, 'a2', { code: `export function register(core) { core.addProvider(${adapter('same')}, { order: 2 }); }` });
  const R = await loadPlugins({ root, coreVersion: '0.17.0', env: {}, log: () => {} });
  assert.deepEqual(R.plugins.map((p) => [p.id, p.ok]), [['a1', true], ['a2', false]]);
  assert.equal(R.providers.length, 1);
});
