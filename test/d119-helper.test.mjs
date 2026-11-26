// D119 through the helper (bridge.mjs): the cast file and its trap (criterion 4), the finished prompt of every provider (5, 6, 6b),
// figure pictures as references (7), H3's one picture (8), the fingerprint and the receipt (9, invariant). Every test makes a project
// of its own (projects/zz-cast-<tag>-<pid>, removed at the end; no tracked project file is touched) and uses stand-ins: the
// stand-in Claude Code (test/fixtures/lucia-fake-claude.mjs), and nothing else. Nothing is generated,
// nothing is paid, nobody is signed in. The pure functions are in d119.test.mjs. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, startBridge, standIn } from './helpers.mjs';
import * as C from '../cast-core.js';
import { CAST, assertNoMarking } from './fixtures/cast-fixture.mjs';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const jpegs = {};
function jpegOf(colour) { if (jpegs[colour]) return jpegs[colour]; const f = path.join(os.tmpdir(), 's3dbe-cast-' + process.pid + '-' + colour + '.jpg'); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=' + colour + ':s=640x360', '-frames:v', '1', f]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests'); jpegs[colour] = fs.readFileSync(f).toString('base64'); fs.unlinkSync(f); return jpegs[colour]; }
/** a project of its own in projects/ (never a tracked one), removed by remove() */
function project(tag, cast) { const pid = 'zz-cast-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Cast test', scene: 'street-pov', created: new Date().toISOString() })); if (cast) fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(cast, null, 1));
  return { pid, dir, cast: () => JSON.parse(fs.readFileSync(path.join(dir, 'cast.json'), 'utf8')), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }
async function draftOf(b, pid, more = {}) { const r = await b.api('/api/drafts', 'POST', { page: `projects/${pid}/index.html`, projectId: pid, look: 'neutral', chars: 'pill', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The yard', at: 3, subject: 'Farmer', notes: 'He looks up at the sky.' }, { name: 'The barn', at: 9, subject: 'Saucer', notes: 'The saucer rises over the roof.' }] }, project: {}, ...more });
  assert.equal(r.status, 200, JSON.stringify(r.json)); b.made.push(r.json.id); return r.json.id; }
/** the prompt of a dry run, wherever the provider keeps it */
function promptIn(o) { let best = ''; const walk = (x) => { if (typeof x === 'string') { if (x.includes('is only a placeholder') && x.length > best.length) best = x; } else if (x && typeof x === 'object') for (const v of Object.values(x)) walk(v); }; walk(o); return best; }
const fixed = (d, secs) => assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', String(secs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0);
const castLines = (p) => p.split('\n').filter((l) => /^The capsule |^The grey shape |is the look of|^(Farmer|Reporter): | wears |starting pose/.test(l)).map((l) => '#   ' + l).join('\n');
const tracked = () => spawnSync('git', ['status', '--porcelain', '--untracked-files=no', '--', 'projects'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();

test('D119 criterion 4: Save writes cast.json, an old file opens, and "describe characters" (stand-in Claude Code) loses no field', { timeout: 120000 }, async (t) => {
  const old = [{ name: 'Vio', kind: 'person', pill: 'red', pillHex: '#ff2d20', look: 'young woman pilot', pose: 'seated in the cockpit' }, { name: 'Strato Caster', kind: 'object', look: 'flat delta-shaped stealth jet' }, { name: 'Sky', kind: 'place', look: 'open sky above the clouds' }];
  const P = project('file', old), described = JSON.stringify([{ name: 'Vio', kind: 'person', look: 'REWRITTEN BY THE RUN', pose: 'x' }, { name: 'Wingman', kind: 'person', look: 'man in his forties, short grey beard', pose: 'seated', poseBy: 'you' }]);   // the run even claims the mark: it is never taken from it
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_HELPER_RESULT: described }); t.after(async () => { await b.stop(); P.remove(); });
  // an old file: the routes answer, the new fields are simply not there
  let r = await b.api(`/api/projects/${P.pid}/cast.json`); assert.equal(r.status, 200); assert.deepEqual(r.json, old);
  r = await b.api(`/api/projects/${P.pid}/cast`); assert.deepEqual(r.json.cast[0], { name: 'Vio', kind: 'person', look: 'young woman pilot', pose: 'seated in the cockpit', pill: 'red', pillHex: '#ff2d20' }); assert.equal(r.json.running, false);
  // a picture and Save
  r = await b.api(`/api/projects/${P.pid}/cast-picture`, 'POST', { figure: 'Vio', type: 'image/jpeg', data: jpegOf('gray') }); assert.equal(r.status, 200, JSON.stringify(r.json)); const pic = r.json.picture; assert.match(pic, /^cast-pictures\/vio-[0-9a-f]{8}\.jpg$/); assert.ok(fs.existsSync(path.join(P.dir, pic)));
  assert.equal((await fetch(`${b.base}/api/projects/${P.pid}/cast-picture/${pic.split('/')[1]}`)).headers.get('content-type'), 'image/jpeg');
  for (const bad of [{ figure: 'Vio', type: 'image/gif', data: jpegOf('gray') }, { figure: 'Vio', type: 'image/png', data: jpegOf('gray') }, { figure: 'Vio', type: 'image/jpeg', data: '' }]) assert.equal((await b.api(`/api/projects/${P.pid}/cast-picture`, 'POST', bad)).status, 400);
  assert.equal((await b.api(`/api/projects/${P.pid}/cast-picture/..%2Fproject.json`)).status, 404);
  const edited = [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'young woman, late twenties, dark hair in a low bun', clothing: 'olive-grey flight suit, white helmet with the visor up', cue: 'under the glass canopy of the big jet', pose: 'kneeling on the wing', poseBy: 'you', pill: 'red', pillHex: '#ff2d20', picture: pic },
    { was: 'Strato Caster', name: 'Strato Caster', kind: 'object', look: 'flat delta-shaped stealth jet', cue: 'in the middle of the frame' }];
  r = await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', edited); assert.equal(r.status, 200, JSON.stringify(r.json));
  const saved = P.cast(); assert.deepEqual(saved.map((c) => c.name), ['Vio', 'Strato Caster', 'Sky'], 'the place stays'); assert.deepEqual([saved[0].clothing, saved[0].cue, saved[0].picture, saved[0].pill, saved[0].pose, saved[0].poseBy], ['olive-grey flight suit, white helmet with the visor up', 'under the glass canopy of the big jet', pic, 'red', 'kneeling on the wing', 'you']);
  assert.equal((await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ name: 'A' }, { name: 'a' }])).status, 400); assert.equal((await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ name: 'A', kind: 'person', picture: 'cast-pictures/none-00000000.jpg' }])).status, 400, 'a picture that is not in the project');
  assert.deepEqual(P.cast(), saved, 'a refused Save writes nothing');
  // the trap: the draft page asks for the names; "Wingman" is missing, so the helper's Claude run starts and rewrites cast.json
  r = await b.api(`/api/projects/${P.pid}/cast`, 'POST', { names: ['Vio', 'Strato Caster', 'Wingman'] }); assert.equal(r.status, 200);
  for (let i = 0; i < 100; i++) { r = await b.api(`/api/projects/${P.pid}/cast`); if (!r.json.running) break; await sleep(200); }
  assert.equal(r.json.error, null); const after = P.cast();
  assert.deepEqual(after.slice(0, 3), saved, 'every entry that was in the file is there, field for field (clothing, cue, picture, pill)'); assert.deepEqual(after[3], { name: 'Wingman', kind: 'person', look: 'man in his forties, short grey beard', pose: 'seated', source: 'claude' });
  assert.equal(r.json.cast.find((c) => c.name === 'Vio').clothing, 'olive-grey flight suit, white helmet with the visor up');
  assert.deepEqual([after[0].pose, after[0].poseBy, 'poseBy' in after[3]], ['kneeling on the wing', 'you', false], 'the run did not overwrite the pose set by hand, and its own pose has no mark');
  // so a draft's prompt has the hand-set pose and not the describer's
  const idp = await draftOf(b, P.pid), pp = (await b.api(`/api/drafts/${idp}/prompt`, 'POST', {})).json.prompt; assert.match(pp, /\nVio, starting pose: kneeling on the wing\.\n/); assert.doesNotMatch(pp, /Wingman, starting pose|starting pose: seated/);
  assert.equal(tracked(), TRACKED0, 'no tracked project file changed');
});



// ---------------------------------------------------------------- the cast changed after the prompt was written (castStale)
const TRACKED0 = tracked();   // other work in this checkout may have changed tracked project files; these tests must not add to that
