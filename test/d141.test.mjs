// D141: the take length is chosen on the start screen (10, 15, 20 or 30 s, default 15). The helper writes it to idea.json and
// into the starting page (TAKE), the page fits the take to it, check.mjs holds the page to it, the build message names it.
// D139: the Settings button always reads "Settings"; the Tein box is marked as the default and names Sirio.
// D140: the app shows the 3DBE logo (gizmo, Vio's wings and eye gem) and the small mark as the tab icon.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { startBridge, ROOT } from './helpers.mjs';

const P = path.join(ROOT, 'projects'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('D141 the helper takes 10, 15, 20 or 30 s, writes it to idea.json and the page, and names it in the build view', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }), made = [];
  t.after(async () => { await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); });
  const mk = async (secs, n) => { const r = await b.api('/api/projects', 'POST', { idea: 'A kite over a harbour, test ' + process.pid, name: 'D141 ' + n + ' ' + process.pid, ...(secs === undefined ? {} : { seconds: secs }) }); assert.equal(r.status, 200); made.push(r.json.id); return r.json.id; };
  for (const [secs, want, n] of [[10, 10, 'a'], [20, 20, 'b'], [30, 30, 'c'], [undefined, 15, 'd'], [42, 15, 'e'], ['15', 15, 'f']]) {
    const id = await mk(secs, n), idea = JSON.parse(fs.readFileSync(path.join(P, id, 'idea.json'), 'utf8')), page = fs.readFileSync(path.join(P, id, 'index.html'), 'utf8');
    assert.equal(idea.seconds, want, `idea.json for ${secs}`); assert.match(page, new RegExp(`FPS = 24, TAKE = ${want};`), `page TAKE for ${secs}`);
    const st = await b.api(`/api/projects/${id}/build`); assert.equal(st.json.seconds, want, 'the build view knows the length');
  }
  // the page itself: a new 15 s page fits its take to 15 s, and check.mjs holds it to that (the starting copy is the Street POV scene)
  // (the unbuilt 30 s Street POV squeezed into 15 s turns the camera too fast, so check.mjs exits with 1 here; only its length lines count)
  const id = made[3], out = spawnSync(process.execPath, ['check.mjs', `projects/${id}/index.html`], { cwd: ROOT, env: { ...process.env, PROJECT: 'none' }, encoding: 'utf8', timeout: 45000 }).stdout;
  assert.match(out, /ok\s+take length 15\.00 s \(must be 15/, out); assert.match(out, /fitted to 15\)/);
});

test('D141 the page code, the start screen, the editor and the build guide have no fixed 30 s left', () => {
  const page = rd('index.html');
  assert.match(page, /FPS = 24, TAKE = 30;/, 'Street POV stays a 30 s page'); assert.ok(!/Math\.round\(30 \/ SDT\)|PLAY_TOTAL \/ 30\b/.test(page), 'the speed layer fits to TK(), not to 30');
  assert.match(page, /take: \(\) => TAKE, target: TK/);
  const st = rd('start.js'); assert.match(st, /const LENS = \[10, 15, 20, 30\]/); assert.match(st, /Write your video<span class="lens" id="stLens"/); assert.match(st, /seconds: idea\.seconds/); assert.ok(!/30-second/.test(st.replace(/^\/\/.*$/m, '')), 'no "30-second" text on the start screen');
  const br = rd('bridge.mjs'); assert.match(br, /const TAKE_LENS = \[10, 15, 20, 30\], TAKE_DEFAULT = 15;/); assert.match(br, /Build my \$\{ideaSecs\(id\)\}-second blockout/);
  const ed = rd('editor.js'); assert.match(ed, /<select id="cFitS"/); assert.match(ed, /SK\.get\(\)\.target = /);
  const bp = rd('BUILD-PROMPT.md'); assert.match(bp, /\*\*The take length\*\* is `seconds` in `projects\/<id>\/idea\.json`/); assert.match(bp, /a 10 s take has 2 or 3 beats/);
});

test('D139 Settings always reads Settings; the Tein box is the marked default and names Sirio', () => {
  const s = rd('tein-ui.js'); assert.match(s, /<span class="lb">Settings<\/span>`;/); assert.ok(!/'Connect Tein'\}<\/span>/.test(s));
  assert.match(s, /box\('Tein <span class="tagk dflt">Default<\/span>'/); assert.match(s, /Tein\.ai is the default platform/); assert.match(s, /by Sirio \(<a href="\$\{SIRIO_IG\}"[^>]*>@heysirio<\/a>\)/); assert.match(s, /\$\{affHTML\('tein'\)\}`\) \+ '<\/div>', 'dflt'\)/);   // D144: the handle is a link
  assert.match(rd('settings-ui.css'), /#tnSetPanel \.sg\.dflt > \.bx \{ border: 1px solid var\(--fw-x/); assert.match(s, /settings-ui\.css\?v=6/);
});

// D140's gizmo logo was replaced by D144 (the two orbs, test/d144.test.mjs)
