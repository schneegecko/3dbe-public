// public-edition (fork file, D151, ADR 0021 step 6, ADR 0022): what the public edition leaves out, rewrites and must never
// contain. make-public.mjs (the public mirror) and pack-windows.mjs (the ZIP) both use it, so the mirror and the ZIP are
// filtered the same way. Since ADR 0022 (D157) the public edition carries every provider and the plugin "3DBE dev" in
// plugins/dev/; the tripwire for provider names is gone. The tripwire for private names, folders and keys stays, and
// make-public runs a secret scan (gitleaks) over the copy on top. This file is part of the public edition, so every private
// name in it is spelled in parts: the public copy is scanned with these very patterns.
import fs from 'node:fs';
import path from 'node:path';

// left out of the public edition, one reason per entry (Masterprompt 4, AK3). A folder takes everything below it.
export const DROP_WHY = [
  ['CLAUDE.md', 'the instructions for the coding agent of this checkout, with paths of one computer'],
  ['docs/dev', 'build reports and working notes of the private repository'],
  ['docs/research', 'research notes for decisions, not documentation'],
  ['docs/reviews', 'review books of single releases'],
  ['docs/mockups', 'mock-ups of screens that were built or dropped'],
  ['docs/adr', 'decision records: the history of how the money path was built stays private (D152)'],
  ['docs/specs', 'specs with acceptance criteria and measured runs (D152)'],
  ['docs/de/lesefassung', 'German reading versions rendered on one computer; they carry its paths'],
  ['docs/de/ENTWICKLUNG_de.md', 'the German development log with paths of one computer'],
  ['docs/de/HANDBUCH_de.md', 'the German handbook for one person, with private folders'],
  ['docs/de/MITENTWICKLER_de.md', 'notes for co-developers of the private repository'],
  ['docs/de/ABLAUF_de.md', 'the walk-through of one real paid run: its numbers are a provider\'s credits'],
  ['tools/pack-extra', 'the guide next to the start file: it ships inside the ZIP, not in the repository'],
  ['tools/build-schnellstart.py', 'builds the German quick start of one person'],
  ['tools/make-public.mjs', 'writes this copy; it names the private repository'],
  ['tools/pack-windows.mjs', 'builds the ZIP from tags of the private repositories'],
  ['start-windows-test.cmd', 'a start file for the tests of the private checkout'],
  ['plugins/dev/.gitleaksignore', 'merged into the one .gitleaksignore at the root of the copy'],
  ['plugins/dev/pack-extra', 'the guide next to the start file: it ships inside the ZIP, not in the repository'],
];
export const DROP = DROP_WHY.map(([p]) => p);
const H = 'Hei' + 'ko';
export const REWRITE = [
  ['docs/de/SCHNELLSTART_de.md', 'Für = ' + H + ' | Von = Christian', 'Für = Einsteiger'],
  ['plugins/dev/docs/de/SCHNELLSTART_de.md', 'Für = ' + H + ' | Von = Christian', 'Für = Einsteiger'],
];
// D152: the public CHANGELOG starts with the first public version; from the mark on, the history stays private
export const CUT = [['CHANGELOG.md', '\n## 0.16.1 - ', '\nEarlier versions are in the history of the private repository.\n']];
// a private person, a private folder, a key: never in the public edition, no exception. D157: more kinds of keys
export const TRIPWIRE = new RegExp(['vl Drop' + 'box', H, 'D' + 'örre', 'schneegecko' + '@', 'claude' + '-memory', '_claude_shared' + '_knowledge_' /* D154 */,
  '\\bgen_[0-9a-f]{8}', '\\bsk-[A-Za-z0-9_-]{20,}', 'BEGIN [A-Z ]*PRIVATE ' + 'KEY',
  '\\bgh[pousr]_[A-Za-z0-9]{30,}', 'github_' + 'pat_[A-Za-z0-9_]{30,}', '\\bAIza[0-9A-Za-z_-]{35}', '\\bAKIA[0-9A-Z]{16}', '\\bxox[abprs]-[A-Za-z0-9-]{10,}',
  '\\beyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}'].join('|'));
// the names of the five providers that came back from "3DBE dev" (ADR 0022): no tripwire any more, the tests use the names
export const FIVE = new RegExp(['higgs' + 'field', 'top' + 'view', 'mag' + 'nific', 'open' + 'art', 'com' + 'fy'].join('|'), 'i');
export const TEXT = /\.(m?js|json|jsonl|md|html|css|txt|cmd|py|svg|ya?ml|glsl)$/i;

export const dropped = (rel) => DROP.some((d) => rel === d || rel.startsWith(d + '/'));

// hits of one file: every line against the tripwire
export function scan(rel, text) {
  const hits = [];
  if (text == null) return hits;
  text.split('\n').forEach((line, i) => { const m = TRIPWIRE.exec(line); if (m) hits.push(rel + ':' + (i + 1) + ': ' + m[0].slice(0, 24)); });
  return hits;
}

// filters a tree in place: removes what the public edition leaves out, applies the rewrites, scans what stays.
// dir holds the files of rels (paths with "/").
export function filterTree(dir, rels) {
  const kept = [], left = [], hits = [];
  for (const rel of rels) {
    const f = path.join(dir, rel);
    if (dropped(rel)) { left.push(rel); fs.rmSync(f, { force: true }); continue; }
    if (!fs.existsSync(f)) continue;
    let s = null;
    if (TEXT.test(rel)) {
      s = fs.readFileSync(f, 'utf8');
      for (const [file, a, b] of REWRITE) if (file === rel) { if (!s.includes(a)) throw new Error('rewrite not found: ' + file + ': ' + a); s = s.split(a).join(b); fs.writeFileSync(f, s); }
      for (const [file, mark, tail] of CUT) if (file === rel) { const i = s.indexOf(mark); if (i < 0) throw new Error('cut mark not found: ' + file + ': ' + mark.trim()); s = s.slice(0, i) + tail; fs.writeFileSync(f, s); }
    }
    hits.push(...scan(rel, s)); kept.push(rel);
  }
  for (const d of DROP) fs.rmSync(path.join(dir, d), { recursive: true, force: true });
  return { kept, left, hits };
}

// D157: the secret scan over a finished copy (gitleaks, no git history: the copy has none). ignore = fingerprints of known
// test placeholders ("<file>:<rule>:<line>"), written to <dir>/.gitleaksignore. Returns { ok, out }; a missing gitleaks stops.
export function secretScan(dir, spawnSync) {
  // run inside the copy: the fingerprints carry paths relative to it, like the lines of .gitleaksignore
  const r = spawnSync('gitleaks', ['detect', '--no-git', '--source', '.', '--redact', '--no-banner', '--exit-code', '1', '--gitleaks-ignore-path', '.gitleaksignore'], { cwd: dir, encoding: 'utf8' });
  if (r.error) return { ok: false, out: 'gitleaks is not installed or does not start (' + r.error.code + '): the secret scan is required' };
  return { ok: r.status === 0, out: (r.stdout + r.stderr).trim() };
}
