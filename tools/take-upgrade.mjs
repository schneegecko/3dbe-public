// fork (D141): gives a page built before 0.13.0 the take length: TAKE and TK() instead of the fixed 30 s in its speed layer,
// so the editor's "Fit to" can pick 10, 15, 20 or 30 s. Exact text swaps; a page whose speed layer differs is left alone.
// node tools/take-upgrade.mjs projects/<id>/index.html [--dry]
import fs from 'node:fs';
const [file, flag] = process.argv.slice(2), dry = flag === '--dry';
const SWAPS = [
  ['const W = 1280, H = 720, DUR = 30, FPS = 24;', 'const W = 1280, H = 720, DUR = 30, FPS = 24, TAKE = 30;   // fork (D141): the take length this page fits to; the editor\'s "Fit to" can set another (speed target)'],
  ['const SDT = 1 / 240; let UMAP = null, ULEN = 30, UK = PLAY_TOTAL / 30;', 'const SDT = 1 / 240; const TK = () => (SPD && SPD.target >= 4 && SPD.target <= 30 ? SPD.target : TAKE); let UMAP = null, ULEN = TAKE, UK = PLAY_TOTAL / TAKE;'],
  ['function defaultSpeed() { const N = 30 * 240, m = (i) => rateAt(storyAt((i / 240) * PLAY_TOTAL / 30)), blocks = []; let st = -1;', 'function defaultSpeed() { const N = TAKE * 240, m = (i) => rateAt(storyAt((i / 240) * PLAY_TOTAL / TAKE)), blocks = []; let st = -1;'],
  ['function buildSpeed() { SPV++; UMAP = null; ULEN = 30; UK = PLAY_TOTAL / 30; if (SPD) { const a = [0]; let cum = 0, i = 0;', 'function buildSpeed() { SPV++; UMAP = null; ULEN = TK(); UK = PLAY_TOTAL / TK(); if (SPD) { const a = [0]; let cum = 0, i = 0;'],
  ['if (SPD.fit !== false) { const n = Math.round(30 / SDT);', 'if (SPD.fit !== false) { const n = Math.round(TK() / SDT);'],
  ['const storyOf = (pt) => { if (!UMAP) return storyAt(cl(pt, 0, 30) * PLAY_TOTAL / 30);', 'const storyOf = (pt) => { if (!UMAP) return storyAt(cl(pt, 0, TK()) * PLAY_TOTAL / TK());'],
  ['SPD = o ? { v: 2, fit: o.fit !== false, blocks:', 'SPD = o ? { v: 2, fit: o.fit !== false, ...(o.target ? { target: +o.target } : {}), blocks:'],
  ['speedAt: (pt) => (UMAP ? UK * mulAt(pt) : rateAt(storyOf(pt)) * PLAY_TOTAL / 30), storyOf, playOf, len: () => ULEN, k: () => UK };', 'speedAt: (pt) => (UMAP ? UK * mulAt(pt) : rateAt(storyOf(pt)) * PLAY_TOTAL / TK()), storyOf, playOf, len: () => ULEN, k: () => UK, take: () => TAKE, target: TK };'],
];
let s = fs.readFileSync(file, 'utf8'); const miss = SWAPS.filter(([a]) => s.split(a).length !== 2).map(([a]) => a.slice(0, 60));
if (miss.length) { console.log('left alone, its speed layer differs at:\n  ' + miss.join('\n  ')); process.exit(2); }
for (const [a, b] of SWAPS) s = s.split(a).join(b);
if (!dry) fs.writeFileSync(file, s); console.log((dry ? 'would upgrade ' : 'upgraded ') + file);
