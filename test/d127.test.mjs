// D127 (the paid-sending switch next to Send; its page test is in round10, AK96), D128 (About: who makes 3DBE),
// D129 (the wait step says that nothing runs), and "Check" on every button that asks a platform.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('every button that asks a platform reads "Check", none reads "Test"', () => {
  // the settings of 3DBE dev only where the plugin sits in plugins/dev/ (ADR 0021)
  const here = (f) => fs.existsSync(path.join(ROOT, f));
  for (const f of ['plugins/dev/platforms-ui.js', 'tein-ui.js'].filter(here)) { const s = read(f), labels = [...s.matchAll(/<button[^>]*>([^<$]*)<\/button>/g)].map((m) => m[1].trim());
    assert.deepEqual(labels.filter((l) => /^test\b/i.test(l)), [], f + ': no Test button'); assert.doesNotMatch(s, /Testing…|Press Test/, f + ': no "Testing" word left'); }
  const ids = { 'plugins/dev/platforms-ui.js': ['pfTvTest', 'pfCfTest'], 'tein-ui.js': ['tnTest', 'tsTest'] };
  for (const [f, list] of Object.entries(ids).filter(([f]) => here(f))) for (const id of list) assert.match(read(f), new RegExp(`id="${id}">Check</button>`), id + ' reads Check');
});

test('D127: one slide is one paid send: the page switches paid sending off after a send and after a finalize, and the helper routes are untouched', () => {
  const d = read('draft.js'), g = read('generations.js');
  assert.match(d, /if \(!LO\) \{ D\.provs\.sending = false; api\('\/api\/sending', 'POST', \{ on: false \}\)/, 'draft page: off after a paid send, not after a local one');
  assert.equal((g.match(/started\.'; api\('\/api\/sending', 'POST', \{ on: false \}\)/g) || []).length, 3, 'Generations: off after each of the three ways a finalize starts');
  assert.match(d, /id="dArm"[^`]*<button class="pri" id="dSend"/, 'the switch sits right before Send in the footer');
  assert.doesNotMatch(read('bridge.mjs'), /D127/, 'the helper keeps its send contract (ADR 0018)');
});

test('D128: About names who makes 3DBE, three kinds of work, the mail address and four links; nothing is loaded from the net', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'about-ui.js')).href), h = m.html(), src = read('about-ui.js');
  assert.equal(m.about.name, 'Chris Bedford'); assert.equal(m.about.mail, 'violetta.lucia.marini.biz@gmail.com'); assert.equal(m.about.work.length, 3);   // D156: three kinds of work for clients
  assert.match(h, /href="mailto:violetta\.lucia\.marini\.biz@gmail\.com\?subject=3DBE%3A%20project%20request"/);   // D156: with the subject
  const links = [...h.matchAll(/<a href="(https:[^"]+)" target="_blank" rel="noopener noreferrer"/g)].map((x) => x[1]);
  assert.deepEqual(links, ['https://www.instagram.com/chrisbedford.sleep/', 'https://www.instagram.com/violetta.lucia.marini/', 'https://vio-lucia.de/', 'https://www.youtube.com/@violuciamarini', 'https://www.instagram.com/lucia.labs/']);   // D156: and YouTube
  assert.match(h, /<div class="ab-cta" id="abSup">.*<a class="ab-mail" href="https:\/\/ko-fi\.com\/schneegecko" target="_blank" rel="noopener noreferrer">Support on Ko-fi<\/a>/, 'D138: the support card, its address from links.js');
  assert.doesNotMatch(src.replace("new URL('./brand/chris-bedford-224.jpg', import.meta.url)", ''), /@import|url\(|<script|fetch\(|https?:\/\/[^'"]*\.(jpe?g|png|webp|svg|gif)/, 'no font or script, no picture from the web');   // D144: his picture, from brand/
  assert.equal((h.match(/<img /g) || []).length, 2, 'two pictures: his (D144) and the work sample (D156), both from brand/');
  assert.match(read('tein-ui.js'), /id=\\"tsAbout\\"|id="tsAbout"/); assert.match(read('tein-ui.js'), /import\('\.\/about-ui\.js\?v=4'\)/, 'loads with Settings, not at the start');
});

test('D129: while nobody builds, the wait step says so and its spinner stands still', () => {
  const s = read('start.js');
  assert.match(s, /Waiting for your agent: nothing runs until you paste the message into it \(step 2\)\./); assert.match(s, /p\.changed \? '' : ' idle'/); assert.match(s, /#st \.spin\.idle\{animation:none/);
});

// fork (D134, Christian 23.11.2026): the start screen's looping videos can be paused, and the choice is kept.
test('D134 the start screen has a play/pause button on the compare video', () => {
  const s = fs.readFileSync(path.join(ROOT, 'start.js'), 'utf8');
  assert.match(s, /<button type="button" class="cmpPlay" id="stCmpPlay">/); assert.match(s, /s3dbe-start-video/); assert.match(s, /aria-pressed/);
  assert.match(s, /'Play the video' : 'Pause the video'/); assert.match(s, /section\.card video/, 'the left card\'s video stops with it');
  assert.match(s, /if \(paused\) t0 = /, 'the moving bar rests while paused');
});
