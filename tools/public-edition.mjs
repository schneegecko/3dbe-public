// public-edition (fork file, D151, ADR 0021 step 6): what the public edition leaves out, rewrites and must never contain.
// make-public.mjs (the public mirror) and pack-windows.mjs (the core ZIP) both use it, so the mirror and the core ZIP are
// filtered the same way. This file is part of the public edition (the core's tests read FIVE from it), so every private
// name and every provider name in it is spelled in parts: the public copy is scanned with these very patterns.
import fs from 'node:fs';
import path from 'node:path';

// internal: build reports, review books, research notes, mock-ups, the German working papers with paths of one computer,
// the instructions for the coding agent of this checkout, and the parts of the Windows package made for one person.
// D152: the decision records and specs (they tell how the providers of 3DBE dev were built), the notes for co-developers and
// the walk-through of one real paid run (its numbers are a provider's credits) stay in the private repository; nothing in
// their history is rewritten.
export const DROP = ['CLAUDE.md', 'docs/dev', 'docs/research', 'docs/reviews', 'docs/mockups', 'docs/de/lesefassung', 'docs/de/ENTWICKLUNG_de.md', 'docs/de/HANDBUCH_de.md',
  'docs/adr', 'docs/specs', 'docs/de/MITENTWICKLER_de.md', 'docs/de/ABLAUF_de.md',
  'docs/reviews/ux-review.md', 'docs/specs/ui-inventory.md', 'docs/research/h3-ultra-v3-analyse_de.md', 'tools/pack-extra', 'tools/build-schnellstart.py', 'tools/make-public.mjs',
  'tools/pack-windows.mjs', 'start-windows-test.cmd'];
const H = 'Hei' + 'ko';
export const REWRITE = [
  ['docs/de/SCHNELLSTART_de.md', 'Für = ' + H + ' | Von = Christian', 'Für = Einsteiger'],
];
// D152: the public CHANGELOG starts with the first public version; from the mark on, the history stays private
export const CUT = [['CHANGELOG.md', '\n## 0.16.1 - ', '\nEarlier versions are in the history of the private repository.\n']];
// a private person, a private folder, a key: never in the public edition, no exception
export const TRIPWIRE = new RegExp(['vl Drop' + 'box', H, 'D' + 'örre', 'schneegecko' + '@', 'claude' + '-memory', '_claude_shared' + '_knowledge_' /* D154 */, '\\bgen_[0-9a-f]{8}', '\\bsk-[A-Za-z0-9_-]{20,}', 'BEGIN [A-Z ]*PRIVATE ' + 'KEY'].join('|'));
// the five providers of the plugin "3DBE dev" (spec-editions AK5); exceptions only from tools/public-allow.txt
export const FIVE = new RegExp(['higgs' + 'field', 'top' + 'view', 'mag' + 'nific', 'open' + 'art', 'com' + 'fy'].join('|'), 'i');
export const TEXT = /\.(m?js|json|jsonl|md|html|css|txt|cmd|py|svg|ya?ml|glsl)$/i;
export const ALLOW_FILE = 'tools/public-allow.txt';

export const dropped = (rel) => DROP.some((d) => rel === d || rel.startsWith(d + '/'));

// tools/public-allow.txt: one exception per line, "<file> | <exact text> | <reason>"; a line without all three stops
export function readAllow(root) {
  const f = path.join(root, ALLOW_FILE); if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim() && !l.startsWith('#')).map(([l, n]) => {
    const p = l.split(' | ').map((s) => s.trim());
    if (p.length !== 3 || p.some((s) => !s)) throw new Error(ALLOW_FILE + ':' + n + ': needs "<file> | <exact text> | <reason>": ' + l);
    return { file: p[0], text: p[1], reason: p[2], line: n, used: false };
  });
}

// hits of one file: the path itself, then every line; allowed texts of this file are taken out before the five are looked for
export function scan(rel, text, allow) {
  const hits = [];
  if (FIVE.test(rel)) hits.push(rel + ': file name: ' + rel.match(FIVE)[0]);
  if (text == null) return hits;
  let five = text;
  for (const a of allow) if (a.file === rel && five.includes(a.text)) { five = five.split(a.text).join(''); a.used = true; }
  text.split('\n').forEach((line, i) => { const m = TRIPWIRE.exec(line); if (m) hits.push(rel + ':' + (i + 1) + ': ' + m[0]); });
  five.split('\n').forEach((line, i) => { const m = FIVE.exec(line); if (m) hits.push(rel + ':' + (i + 1) + ': ' + m[0]); });
  return hits;
}

// filters a tree in place: removes what the public edition leaves out, applies the rewrites, scans what stays.
// dir holds the files of rels (paths with "/"); allow is read from the tree before anything is removed.
export function filterTree(dir, rels) {
  const allow = readAllow(dir), kept = [], left = [], hits = [];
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
    hits.push(...scan(rel, s, allow)); kept.push(rel);
  }
  for (const d of DROP) fs.rmSync(path.join(dir, d), { recursive: true, force: true });
  return { kept, left, hits, unused: allow.filter((a) => !a.used) };
}
