// D144 (23.11.2026): the two-orb logo (Vio + 3DBE in the Steel & Stardust patch style), Vio as the tab icon, Sirio's picture
// and card in the Tein box, Chris Bedford's picture in About. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIV = fs.existsSync(path.join(ROOT, 'tools', 'make-public.mjs')) ? false : 'a tool of the private repository, not in the public edition (D152)';
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const png = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); assert.equal(b.readUInt32BE(0), 0x89504e47, f + ' is a PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const jpgOk = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); assert.deepEqual([b[0], b[1]], [0xff, 0xd8], f + ' is a JPEG'); assert.ok(b.length < 120000, f + ' stays small'); };

test('D144 logo: two orbs in the header and on the pages, the old gizmo files are gone', () => {
  const orbs = rd('brand/3dbe-orbs.svg'), orb = rd('brand/3dbe-orb.svg');
  assert.match(orbs, /^<svg xmlns/); assert.match(orbs, /<image href="data:image\/png;base64,/, 'Vio\'s portrait is the left orb'); assert.match(orbs, /fill="#f08a24" fill-opacity="\.92"/, 'the overlap is orange (Mastercard)');
  assert.match(orb, /^<svg xmlns/); assert.ok(!/<image /.test(orb), 'the 3DBE orb alone carries no Vio (Ko-fi)');
  assert.deepEqual(png('brand/3dbe-orbs-96.png'), [162, 96]);
  assert.match(rd('editor.js'), /brand\/3dbe-orbs-96\.png', import\.meta\.url\)\.href\}" alt="" width="40" height="24"/);
  assert.match(rd('page-chrome.js'), /brand\/3dbe-orbs-96\.png', ROOT\)\.href\)\}" alt="" width="47" height="28"/);
  assert.match(rd('shell.css'), /#tbHome img \{ display: block; width: 40px; height: 24px;/);
  for (const f of ['brand/3dbe-logo-64.png', 'brand/3dbe-mark.svg', 'brand/3dbe-mark-neutral.svg', 'brand/logo-drafts', 'tools/logo-gizmo.mjs', 'tools/render-logo.mjs']) assert.ok(!fs.existsSync(path.join(ROOT, f)), f + ' removed');
  for (const f of ['3dbe-orb-512.png', '3dbe-orbs-864x512.png', 'kofi-profile-400.png', 'kofi-cover-1500x500-neutral.png', 'github-social-1280x640.png', '3dbe-logo-dark-1200x360.png']) assert.ok(fs.existsSync(path.join(ROOT, 'brand', 'logo', f)), f);
});

test('D144 tab icon: Vio\'s portrait as favicon PNGs and favicon.ico', () => {
  assert.deepEqual(png('brand/favicon-32.png'), [32, 32]); assert.deepEqual(png('brand/favicon-16.png'), [16, 16]);
  const t = rd('tools/logo-orb.mjs'); assert.match(t, /'favicon-32\.png'\), 32, 32, round\(32\)/); assert.match(t, /'favicon-16\.png'\), 16, 16, round\(16\)/); assert.match(t, /'vio-logo\.png'/);
  const ico = fs.readFileSync(path.join(ROOT, 'favicon.ico')); assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 2]);
  assert.ok(ico.subarray(ico.readUInt32LE(6 + 12), ico.readUInt32LE(6 + 12) + 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), 'the entries are PNGs');
});

test('D144 Tein box: @heysirio is a link, his picture opens his card (loaded on the click)', () => {
  const s = rd('tein-ui.js');
  assert.match(s, /SIRIO_IG = 'https:\/\/www\.instagram\.com\/heysirio\/'/); assert.match(s, /SIRIO_IMG = new URL\('\.\/brand\/sirio-512\.jpg', import\.meta\.url\)\.href/);
  assert.match(s, /<button type="button" class="sirio-av" id="sirioAv"[^>]*><img src="\$\{SIRIO_IMG\}"/); assert.match(s, /import\('\.\/sirio-card\.js\?v=1'\)/); assert.doesNotMatch(s, /^import .*sirio-card/m, 'not at the start');
  const c = rd('settings-ui.css'); assert.match(c, /#tnSetPanel \.sirio-av \{ position: absolute; left: 0; top: 4px; z-index: 1; width: 96px; height: 96px;/); assert.match(c, /#tnSetPanel \.dflt-who \{ position: relative; \}/);
  jpgOk('brand/sirio-512.jpg');
});

test('D144 Sirio\'s card: one face, his stats with the date, his links; it uses Lucia\'s card and never turns', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'sirio-card.js')).href), h = m.face();
  assert.equal(m.SIRIO.name, 'Sirio Berati'); assert.equal(m.STATS_AS_OF, '23 Nov 2026'); assert.equal(m.SIRIO.stats.length, 4); assert.equal(m.SIRIO.abilities.length, 4);
  assert.match(h, /class="holo-face front sirio"/); assert.doesNotMatch(h, /holo-face back/, 'no back face');
  const links = [...h.matchAll(/class="hc-link" href="([^"]+)"/g)].map((x) => x[1]);
  assert.deepEqual(links, ['https://www.instagram.com/heysirio/', 'https://www.youtube.com/@SirioBerati', 'https://www.skool.com/publicai', 'https://github.com/sirioberati', 'https://enhancor.ai/', 'https://sirioberati.com/']);
  for (const v of ['156K', '4.5M', '8.5K', '1.7K', 'stats 23 Nov 2026', 'Seedance 3D Blockout Editor']) assert.ok(h.includes(v), v);
  assert.match(rd('sirio-card.js'), /openCard\(\{ origin, one: \{ label: 'Sirio collector card'/);
  const l = rd('lucia-card.js'); assert.match(l, /export function open\(\{ origin, ED, NT, one \}\)/); assert.match(l, /const turnTo = \(side\) => \{ if \(!one\) apply/); assert.match(l, /e\.pointerType === 'mouse' && !one\) apply\(exit/);
  assert.match(l, /pics\.forEach\(\(p, i\) => p\.set\(i === \+b && !closing_\)\)/, 'every face plays its own clip, also with one face and no clips');
  assert.match(l, /if \(faces\[\+!b\] && faces\[\+!b\]\.contains\(document\.activeElement\)\)/, 'no back face to look at (the live run threw here)');
});

test('0.14.1 the Windows package carries no private folder: the handbook is clean, pack-windows stops on the patterns', { skip: PRIV }, () => {
  const PRIVATE = new RegExp(['vl Drop' + 'box', 'D' + 'örre', 'schneegecko' + '@'].join('|'));   // in parts: make-public's tripwire reads this file too
  for (const f of ['docs/de/HANDBUCH_de.md', 'docs/de/lesefassung/HANDBUCH_de.html']) assert.doesNotMatch(rd(f), PRIVATE, f);
  const p = rd('tools/pack-windows.mjs');
  assert.ok(p.includes(`const PRIVATE = new RegExp(['vl Drop' + 'box', 'D' + 'örre', 'schneegecko' + '@'].join('|'));`), 'the patterns of make-public, spelled in parts');
  assert.ok(p.includes(`const PRIVATE_CORE = new RegExp(['claude' + '-memory', '_claude_shared' + '_knowledge_'].join('|'));`), 'D154: the two private folders');
  assert.match(p, /const p = PRIVATE\.exec\(t\) \|\| PRIVATE_CORE\.exec\(t\); if \(p\) bad\.push\('private path or name in '/, 'D157: they stop the one package');
  for (const d of ['docs/de/lesefassung/HANDBUCH_de.pdf', 'tools/make-public.mjs', 'tools/pack-windows.mjs']) assert.ok(p.includes(`'${d}'`), d + ' stays out of the package');
});

test('D144 About: Chris Bedford\'s picture instead of the initials, a click opens his Instagram', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'about-ui.js')).href), h = m.html();
  assert.match(h, /<a class="ab-mark" href="https:\/\/www\.instagram\.com\/chrisbedford\.sleep\/" target="_blank" rel="noopener noreferrer"[^>]*><img src="[^"]*brand\/chris-bedford-224\.jpg" alt="Chris Bedford"/);
  assert.doesNotMatch(h, />CB</, 'no initials'); jpgOk('brand/chris-bedford-224.jpg');
});
