// D151 (25.11.2026, Phase A step 6, spec-editions AK5 and AK6): the public mirror and the core ZIP stop on any of the five
// providers of "3DBE dev" outside tools/public-allow.txt; pack-windows builds two packages from tags. Fork file.
// Every provider name and private name here is spelled in parts: this file is part of the public edition and is scanned.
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

// a small core repo with the real tools and allow list, one clean file and Sirio's card line
function core(t) {
  const d = tmp(t), repo = path.join(d, 'core'); fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  for (const f of ['tools/make-public.mjs', 'tools/public-edition.mjs', 'tools/pack-windows.mjs', 'tools/public-allow.txt']) put(repo, f, fs.readFileSync(path.join(ROOT, f)));
  put(repo, 'package.json', JSON.stringify({ name: 'x', version: '9.9.9' }));
  put(repo, '.gitignore', 'plugins/\ndist/\n');
  put(repo, 'serve.mjs', 'export const ok = 1;\n');
  put(repo, 'sirio-card.js', "export const VIDEO = '" + TITLE + "';\n");
  put(repo, 'CLAUDE.md', 'internal notes about ' + TV + '\n');   // left out of the public edition, so never scanned
  put(repo, 'tools/pack-extra/3DBE Guide.html', '<p>core guide: Tein and the export package</p>\n');
  commit(repo);
  return { d, repo, out: path.join(d, 'public') };
}

test('D151 make-public: a clean tree passes, the allowed title of Sirio\'s video passes, internal files are left out', { skip: PRIV }, (t) => {
  const c = core(t), r = node(c.repo, 'tools/make-public.mjs', c.out);
  assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /tripwire: clean/);
  assert.ok(fs.existsSync(path.join(c.out, 'sirio-card.js'))); assert.ok(fs.existsSync(path.join(c.out, 'tools', 'public-edition.mjs')), 'the shared filter is public: the core tests read FIVE from it');
  for (const f of ['CLAUDE.md', 'tools/make-public.mjs', 'tools/pack-windows.mjs', 'tools/pack-extra']) assert.ok(!fs.existsSync(path.join(c.out, f)), f + ' left out');
});

test('D151 make-public: a smuggled provider name, a provider in a file name and a private name each stop with exit 1', { skip: PRIV }, (t) => {
  for (const [rel, s, hit] of [['docs/guide.md', 'Send it with ' + TV + '.\n', 'docs/guide.md:1: ' + TV], ['test/' + MG + '.test.mjs', 'export {};\n', 'file name'], ['about.js', "const who = '" + 'D' + "örre';\n", 'about.js:1']]) {
    const c = core(t); put(c.repo, rel, s); commit(c.repo);
    const r = node(c.repo, 'tools/make-public.mjs', c.out);
    assert.equal(r.status, 1, rel + ': ' + r.stdout); assert.match(r.stderr, /TRIPWIRE/); assert.ok(r.stderr.includes(hit), rel + ' named: ' + r.stderr);
  }
});

test('D151 make-public: the allow list holds only exact texts of one file with a reason; the same text elsewhere still stops', { skip: PRIV }, (t) => {
  let c = core(t); put(c.repo, 'other.js', "const t = '" + TITLE + "';\n"); commit(c.repo);
  let r = node(c.repo, 'tools/make-public.mjs', c.out); assert.equal(r.status, 1); assert.ok(r.stderr.includes('other.js:1: ' + HF), r.stderr);
  c = core(t); fs.appendFileSync(path.join(c.repo, 'tools', 'public-allow.txt'), 'docs/x.md | ' + TV + '\n'); commit(c.repo);
  r = node(c.repo, 'tools/make-public.mjs', c.out); assert.equal(r.status, 1); assert.match(r.stderr, /public-allow\.txt:\d+: needs "<file> \| <exact text> \| <reason>"/);
  c = core(t); fs.appendFileSync(path.join(c.repo, 'tools', 'public-allow.txt'), 'gone.js | ' + TITLE + ' | a file that is not there\n'); commit(c.repo);
  r = node(c.repo, 'tools/make-public.mjs', c.out); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /allow line not needed any more: tools\/public-allow\.txt:\d+ \(gone\.js\)/);
});

test('D151 the allow list of this repository: three parts per line, and every line names a file that holds its text', () => {
  const lines = fs.readFileSync(path.join(ROOT, 'tools', 'public-allow.txt'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  assert.ok(lines.length >= 1);
  for (const l of lines) { const [f, txt, why] = l.split(' | ').map((s) => s.trim()); assert.ok(f && txt && why, l); assert.ok(fs.readFileSync(path.join(ROOT, f), 'utf8').includes(txt), f + ' holds ' + txt); }
});

test('D151 pack-windows --list: two packages from tags, the core one is the public mirror without the package trims, the dev one adds the plugin and its guide', { skip: PRIV }, async (t) => {
  const c = core(t), plug = path.join(c.repo, 'plugins', 'dev');
  git(c.repo, 'tag', 'v9.9.9');
  fs.mkdirSync(plug, { recursive: true }); git(plug, 'init', '-q', '-b', 'main');
  put(plug, 'plugin.json', JSON.stringify({ id: 'dev', coreRange: '>=9.9.0 <10.0.0' })); put(plug, 'providers/' + MG + '.mjs', 'export const name = 1;\n');
  put(plug, 'pack-extra/3DBE Guide.html', '<p>full guide with ' + TV + '</p>\n'); put(plug, 'test/x.test.mjs', 'export {};\n');
  commit(plug, 'v9.9.9');
  put(c.repo, 'serve.mjs', 'export const ok = 2; // after the tag: never in the package\n');   // the working folder is never packed
  const r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const L = (n) => JSON.parse(fs.readFileSync(path.join(c.repo, 'dist', n + '.files.json'), 'utf8'));
  const pub = L('3dbe-v9.9.9-windows'), dev = L('3dbe-dev-v9.9.9-windows');
  assert.equal(pub.edition, 'core'); assert.equal(dev.edition, 'dev'); assert.equal(dev.devTag, 'v9.9.9');
  assert.ok(!pub.app.some((f) => f.startsWith('plugins/')), 'no plugin in the core package');
  assert.ok(dev.app.includes('plugins/dev/plugin.json') && dev.app.includes('plugins/dev/providers/' + MG + '.mjs'), 'the plugin in the dev package');
  assert.ok(!dev.app.some((f) => f.startsWith('plugins/dev/test/') || f.startsWith('plugins/dev/pack-extra/')), 'the plugin\'s tests and guide source stay out');
  for (const l of [pub, dev]) { assert.ok(l.root.includes('3DBE Guide.html')); assert.ok(!l.app.some((f) => /^(tools\/(make-public|pack-windows|public-edition)\.mjs|tools\/pack-extra\/|CLAUDE\.md$)/.test(f)), 'internal tools stay out'); }
  assert.match(fs.readFileSync(path.join(c.repo, 'dist', '3dbe-v9.9.9-windows', 'app', 'serve.mjs'), 'utf8'), /ok = 1/, 'the app comes from the tag, not from the working folder');
  const rd = (n) => fs.readFileSync(path.join(c.repo, 'dist', n, '3DBE Guide.html'), 'utf8');
  assert.match(rd('3dbe-v9.9.9-windows'), /core guide/); assert.match(rd('3dbe-dev-v9.9.9-windows'), /full guide/, 'the plugin\'s guide replaces the core guide in the dev package');
  // the core package equals the public mirror at the same tag, minus what no package carries
  const m = path.join(c.d, 'm'); git(c.repo, 'stash', '-u', '-q'); git(c.repo, 'checkout', '-q', 'v9.9.9');
  const rm = node(c.repo, 'tools/make-public.mjs', m); assert.equal(rm.status, 0, rm.stderr);
  const mirror = (d, b = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? mirror(path.join(d, e.name), b) : [path.relative(b, path.join(d, e.name)).replace(/\\/g, '/')]);
  assert.deepEqual(pub.app, mirror(m).filter((f) => f !== 'tools/public-edition.mjs' /* the one package trim this small repo has */).sort());
});

test('D151 pack-windows: a provider name in a file of the core stops the core package; a plugin tag that is missing is named', { skip: PRIV }, (t) => {
  let c = core(t); put(c.repo, 'docs/handbook.md', 'Sign in to ' + HF + '.\n'); commit(c.repo, 'v9.9.9');
  let r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list'); assert.equal(r.status, 1, r.stdout); assert.match(r.stderr, /STOP, the core package names what only "3DBE dev" may name/); assert.ok(r.stderr.includes('docs/handbook.md:1: ' + HF));
  c = core(t); put(c.repo, 'tools/pack-extra/3DBE Guide.html', '<p>' + TV + '</p>\n'); commit(c.repo, 'v9.9.9');
  r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list'); assert.equal(r.status, 1, 'the guide next to the start file is read too'); assert.ok(r.stderr.includes('3DBE Guide.html:1: ' + TV), r.stderr);
  c = core(t); git(c.repo, 'tag', 'v9.9.9');
  r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--dev', 'v1.0.0', '--list'); assert.equal(r.status, 1); assert.match(r.stderr, /plugins\/dev has no tag v1\.0\.0/);
  r = node(c.repo, 'tools/pack-windows.mjs', 'v9.9.9', '--list'); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /only the core package is built/);
});

test('D151 the shared filter: FIVE and TRIPWIRE come from tools/public-edition.mjs, and it does not trip over itself', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'tools', 'public-edition.mjs')).href);
  for (const w of [HF, TV, MG, 'Open' + 'Art', 'Com' + 'fyUI']) assert.match(w, m.FIVE, w);
  assert.doesNotMatch('Tein, export package, Seedance', m.FIVE);
  assert.deepEqual(m.scan('tools/public-edition.mjs', fs.readFileSync(path.join(ROOT, 'tools', 'public-edition.mjs'), 'utf8'), []), [], 'the filter is public and clean');
  assert.deepEqual(m.scan('test/d151.test.mjs', fs.readFileSync(fileURLToPath(import.meta.url), 'utf8'), []), [], 'this test is public and clean');
  assert.ok(!m.DROP.includes('tools/public-edition.mjs')); assert.ok(m.DROP.includes('tools/make-public.mjs'));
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
