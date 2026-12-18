// D151, D157 (ADR 0022): the public mirror carries the core and the plugin "3DBE dev"; it stops on a private name, folder or
// key (tripwire) and on any finding of the secret scan. pack-windows builds one package from the tags of both. Fork file.
// Every private name and key here is spelled in parts: this file is part of the public edition and is scanned.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIV = fs.existsSync(path.join(ROOT, 'tools', 'make-public.mjs')) ? false : 'a tool of the private repository, not in the public edition (D152)';
const TV = 'Top' + 'view', HF = 'Higgs' + 'field', MG = 'mag' + 'nific', TITLE = 'Dear ' + HF + ', I reverse engineered you in 12 hours';

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), '3dbe-d151-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const put = (d, rel, s) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), s); };
const git = (d, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd: d, encoding: 'utf8' });
const commit = (d, tag) => { git(d, 'add', '-A'); git(d, 'commit', '-q', '-m', 'x'); if (tag) git(d, 'tag', tag); };
const node = (d, ...a) => spawnSync(process.execPath, a, { cwd: d, encoding: 'utf8' });

// a small core repo with the real tools, one clean file and Sirio's card line, and the plugin checked out in plugins/dev
function core(t) {
  const d = tmp(t), repo = path.join(d, 'core'); fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  for (const f of ['tools/make-public.mjs', 'tools/public-edition.mjs', 'tools/pack-windows.mjs']) put(repo, f, fs.readFileSync(path.join(ROOT, f)));
  put(repo, 'package.json', JSON.stringify({ name: 'x', version: '9.9.9' }));
  put(repo, '.gitignore', 'plugins/\ndist/\n');
  put(repo, 'serve.mjs', 'export const ok = 1;\n');
  put(repo, 'sirio-card.js', "export const VIDEO = '" + TITLE + "';\n");
  put(repo, 'CLAUDE.md', 'internal notes\n');   // left out of the public edition
  put(repo, 'tools/pack-extra/3DBE Guide.html', '<p>core guide: Tein and the export package</p>\n');
  commit(repo);
  const plug = path.join(repo, 'plugins', 'dev'); fs.mkdirSync(plug, { recursive: true }); git(plug, 'init', '-q', '-b', 'main');
  put(plug, 'plugin.json', JSON.stringify({ id: 'dev', coreRange: '>=9.9.0 <10.0.0' })); put(plug, 'providers/' + MG + '.mjs', 'export const name = 1;\n');
  put(plug, 'pack-extra/3DBE Guide.html', '<p>full guide with ' + TV + '</p>\n'); put(plug, 'test/x.test.mjs', 'export {};\n');
  commit(plug);
  return { d, repo, plug, out: path.join(d, 'public') };
}

test('D157 make-public: core and plugin in one copy, every provider name passes, internal files are left out, the copy keeps plugins/dev', { skip: PRIV }, (t) => {
  const c = core(t); put(c.repo, 'docs/guide.md', 'Send it with ' + TV + ' or ' + HF + '.\n'); commit(c.repo);
  const r = node(c.repo, 'tools/make-public.mjs', c.out);
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /tripwire: clean/); assert.match(r.stdout, /secret scan \(gitleaks\): clean/);
  for (const f of ['sirio-card.js', 'docs/guide.md', 'tools/public-edition.mjs', 'plugins/dev/plugin.json', 'plugins/dev/providers/' + MG + '.mjs', 'plugins/dev/test/x.test.mjs', '.gitleaksignore']) assert.ok(fs.existsSync(path.join(c.out, f)), f);
  for (const f of ['CLAUDE.md', 'tools/make-public.mjs', 'tools/pack-windows.mjs', 'tools/pack-extra', 'plugins/dev/pack-extra', 'plugins/dev/.git']) assert.ok(!fs.existsSync(path.join(c.out, f)), f + ' left out');
  assert.match(fs.readFileSync(path.join(c.out, '.gitignore'), 'utf8'), /^plugins\/\*\n!plugins\/dev\/$/m, 'the public repository tracks plugins/dev');
});

test('D157 make-public: a private name, a key and a missing plugin each stop with exit 1', { skip: PRIV }, (t) => {
  for (const [rel, s, hit, re] of [['about.js', "const who = '" + 'D' + "örre';\n", 'about.js:1', /TRIPWIRE/], ['plugins/dev/x.mjs', "const t = 'gh" + "p_" + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8' + "';\n", 'plugins/dev/x.mjs:1', /TRIPWIRE/],
    ['cfg.json', '{ "aws": "AK' + 'IAQ3EGRJ5VNPD7XT2Y" }\n', 'cfg.json:1', /TRIPWIRE/]]) {
    const c = core(t), inPlug = rel.startsWith('plugins/dev/'); put(inPlug ? c.plug : c.repo, inPlug ? rel.slice(12) : rel, s); commit(inPlug ? c.plug : c.repo);
    const r = node(c.repo, 'tools/make-public.mjs', c.out);
    assert.equal(r.status, 1, rel + ': ' + r.stdout); assert.match(r.stderr, re); assert.ok(r.stderr.includes(hit), rel + ' named: ' + r.stderr);
  }
  const c = core(t); fs.rmSync(c.plug, { recursive: true, force: true });
  const r = node(c.repo, 'tools/make-public.mjs', c.out); assert.equal(r.status, 1); assert.match(r.stderr, /plugins\/dev is missing/);
});

test('D157 make-public: the secret scan (gitleaks) stops on a key the tripwire does not know', { skip: PRIV }, (t) => {
  const c = core(t); put(c.repo, 'cfg.js', "const stripe_api_key = 'sk_li" + "ve_51HxQ2bLkMfN8aZr4TpQ7wYv3';\n"); commit(c.repo);
  const r = node(c.repo, 'tools/make-public.mjs', c.out);
  assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /SECRET SCAN, stop/);
});

test('D157 pack-windows --list: one package from tags with the core and the plugin, without the plugin\'s tests and guide source', { skip: PRIV }, async (t) => {
  const c = core(t); git(c.repo, 'tag', 'v9.9.9'); git(c.plug, 'tag', 'v9.9.9');
  put(c.repo, 'serve.mjs', 'export const ok = 2; // after the tag: never in the package\n');   // the working folder is never packed
  const r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const L = JSON.parse(fs.readFileSync(path.join(c.repo, 'dist', '3dbe-v9.9.9-windows.files.json'), 'utf8'));
  assert.ok(!fs.existsSync(path.join(c.repo, 'dist', '3dbe-dev-v9.9.9-windows.files.json')), 'no second package');
  assert.equal(L.devTag, 'v9.9.9');
  assert.ok(L.app.includes('plugins/dev/plugin.json') && L.app.includes('plugins/dev/providers/' + MG + '.mjs'), 'the plugin is in the package');
  assert.ok(!L.app.some((f) => f.startsWith('plugins/dev/test/') || f.startsWith('plugins/dev/pack-extra/')), 'the plugin\'s tests and guide source stay out');
  assert.ok(L.root.includes('3DBE Guide.html')); assert.ok(!L.app.some((f) => /^(tools\/(make-public|pack-windows|public-edition)\.mjs|tools\/pack-extra\/|CLAUDE\.md$)/.test(f)), 'internal tools stay out');
  assert.match(fs.readFileSync(path.join(c.repo, 'dist', '3dbe-v9.9.9-windows', 'app', 'serve.mjs'), 'utf8'), /ok = 1/, 'the app comes from the tag, not from the working folder');
  assert.match(fs.readFileSync(path.join(c.repo, 'dist', '3dbe-v9.9.9-windows', '3DBE Guide.html'), 'utf8'), /full guide/, 'the plugin\'s guide replaces the core guide');
});

test('D157 pack-windows: a private name stops the package; a plugin tag that is missing is named', { skip: PRIV }, (t) => {
  let c = core(t); put(c.repo, 'docs/handbook.md', 'See ' + 'D' + 'örre.\n'); commit(c.repo, 'v9.9.9'); git(c.plug, 'tag', 'v9.9.9');
  let r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list'); assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /STOP, the package names something private/); assert.ok(r.stderr.includes('docs/handbook.md:1'));
  c = core(t); git(c.repo, 'tag', 'v9.9.9');
  r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list'); assert.equal(r.status, 1); assert.match(r.stderr, /plugins\/dev has no tag v9\.9\.9/);
  r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--dev', 'v1.0.0', '--list'); assert.equal(r.status, 1); assert.match(r.stderr, /plugins\/dev has no tag v1\.0\.0/);
});

test('D157 the shared filter: every exclusion has its reason, TRIPWIRE comes from tools/public-edition.mjs, and it does not trip over itself', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'tools', 'public-edition.mjs')).href);
  for (const w of [HF, TV, MG, 'Open' + 'Art', 'Com' + 'fyUI']) assert.match(w, m.FIVE, w);
  for (const [p, why] of m.DROP_WHY) { assert.ok(p && why && why.length > 15, p); }
  assert.deepEqual(m.scan('tools/public-edition.mjs', fs.readFileSync(path.join(ROOT, 'tools', 'public-edition.mjs'), 'utf8')), [], 'the filter is public and clean');
  assert.deepEqual(m.scan('test/d151.test.mjs', fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')), [], 'this test is public and clean');
  assert.ok(!m.DROP.includes('tools/public-edition.mjs')); assert.ok(m.DROP.includes('tools/make-public.mjs'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'tools', 'public-allow.txt')), 'ADR 0022: the allow list for provider names is gone');
});

test('D152 the public edition: no decision records, no specs, no notes for co-developers, no record of a paid run, and the CHANGELOG from the first public version on', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'tools', 'public-edition.mjs')).href);
  for (const f of ['docs/adr/0021-plugins.md', 'docs/specs/spec-editions.md', 'docs/de/MITENTWICKLER_de.md', 'docs/de/ABLAUF_de.md']) assert.ok(m.dropped(f), f);
  for (const f of ['docs/wiki/10-getting-started.md', 'docs/handbook/HANDBOOK.md', 'docs/de/SCHNELLSTART_de.md', 'CHANGELOG.md']) assert.ok(!m.dropped(f), f);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d152-'));
  try {
    const log = '# Changelog\n\n## Unreleased\n\n- new\n\n## 0.16.1 - 2026-11-24\n\n- old, private\n';
    fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), log);
    const r = m.filterTree(dir, ['CHANGELOG.md']), out = fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
    assert.deepEqual(r.hits, []); assert.match(out, /## Unreleased\n\n- new/); assert.doesNotMatch(out, /0\.16\.1|old, private/); assert.match(out, /Earlier versions/);
    fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), '# Changelog\n\n## Unreleased\n');
    assert.throws(() => m.filterTree(dir, ['CHANGELOG.md']), /cut mark not found: CHANGELOG\.md/, 'a missing mark stops, nothing older slips through');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
