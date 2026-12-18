// Prompt style (spec docs/specs/spec-prompt-style.md, AK9 to AK13): the four style files and their loader, Lucia's check of every
// style's block heads, the example without placeholder colours, and one run per style through the helper with the stand-in
// Claude Code (test/fixtures/lucia-fake-claude.mjs): the style's instruction is in the message, the answer loses every marking of a
// placeholder, the style is saved with the draft, the dry run spells the tags for the service and the take window cuts the beats.
// Own project per test (projects/zz-style-<tag>-<pid>, removed at the end). Nothing is generated, nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, startBridge } from './helpers.mjs';
import * as PS from '../prompt-styles.mjs';
import * as R from '../revise-core.js';
import * as C from '../cast-core.js';
import * as TWN from '../takewin.mjs';
import { providerOf, translateTags } from '../providers/index.mjs';
import { CAST } from './fixtures/cast-fixture.mjs';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const PILL_WORDS = Object.keys(C.PILLS);

// one finished prompt per style, as a writer might answer (beats on the draft's windows 0 to 6 s and 6 to 12 s); each carries one
// sentence with a marking of a placeholder that the helper must take out (rule 6b)
const MARK = 'The yellow capsule with stripes is the Farmer.';
const FIXTURE = {
  s: `【Generation Goal】\nGenerate a live-action film of 12 seconds on a farmyard at dusk. ${MARK}\n\n【Reference Asset Roles】\n@video1 is a coarse-blockout reference: use it for the camera and the positions only.\n\n【Subjects and Relationships】\nThe Farmer wears a blue baseball cap and a faded denim work shirt.\n\n【Camera and Event Script】\nFIRST FRAME: the drone already flies forward over the dark fields.\n0 to 6 s: the drone flies over the fields toward the yard, the Farmer looks up at the sky.\n6 to 12 s: the saucer rises over the barn roof, the Farmer points at it.\n\n【Maintain Consistency】\nKeep the Farmer, the barn and the camera path of @video1 the same from first frame to last.`,
  d: `[GOAL]\nLive-action dry comedy clip, 12 seconds, 16:9, a farmyard at dusk. ${MARK}\n[REFERENCES]\n@video1 - Take: camera path, positions, timing. Ignore: all surfaces and shapes.\n[SUBJECTS]\nFARMER - blue baseball cap, faded denim work shirt.\n[CONTINUITY]\nFARMER - same cap and shirt in every stage.\n[SCENE]\nPacked-earth farmyard at dusk, a red barn, round hay bales.\nFIRST FRAME: the drone already flies forward over the dark fields.\n0 to 6 s: [STAGE 1 | Fly-in] Initial state: dark fields. Primary event: the drone flies toward the yard, the Farmer looks up. End state: the yard fills the frame. NO CUT.\n6 to 12 s: [STAGE 2 | The saucer] Initial state: the barn in frame. Primary event: the saucer rises over the roof. End state: the Farmer points at it. NO CUT.\n[LOOK]\n35 mm film, shallow depth of field.\n[CAMERA AND PERFORMANCE]\nOne smooth drone move, natural gestures.\n[AUDIO]\nCrickets, wind. No music.\n[EXCLUSIONS]\nOn-screen text, logos, extra people, the clay look.\n[MAINTAIN CONSISTENCY]\nSame farmer, place and camera as @video1.`,
  j: `FORMAT: 1 shot, total 12 seconds, no cuts, real-time motion, no transitions.\nLOOK: live-action, 35 mm film, natural grain. ${MARK}\nNO TEXT: no on-screen text, captions, subtitles, logos or watermarks.\nBLOCKOUT - CRITICAL: @video1 is only a camera and staging guide; follow its path, timing and every position.\nKEY MOMENT - CRITICAL: the saucer is fully above the barn roof at the end.\nASSETS: Farmer - blue baseball cap, faded denim work shirt.\nGEOMETRY: the barn at the back, the Farmer in the middle of the yard.\nFIRST FRAME: the drone already flies forward over the dark fields.\nOPTICS: 24 mm feel, moderate depth of field.\nCAMERA: a drone flies forward and sinks toward the yard.\nLIGHT: deep blue dusk, a warm lamp over the barn doors.\nACTION TIMING:\n0 to 6 s: the drone flies toward the yard, the Farmer looks up at the sky.\n6 to 12 s: the saucer rises over the barn roof, the Farmer points at it.\nPHYSICS: boots on dry earth, straw shifts.\nACTING: weary patience, then surprise.\nAUDIO: crickets, wind, no music.\nLOCKS: camera path, positions and timing of @video1, cast and wardrobe.`,
  c: `THE SCRIPT - CRITICAL: nobody speaks in this clip.\nNO ON-SCREEN TEXT - CRITICAL: no captions, subtitles, titles or logos.\nGOAL: a 12-second live-action scene on a farmyard at dusk. ${MARK}\nREFERENCES:\n@video1 - camera path, timing and positions only; never its grey surfaces or capsules.\nCONTINUITY: one farmer, one barn, one saucer.\nFIRST FRAME: the drone already flies forward over the dark fields.\n0 to 6 s: [STAGE 1 | fly-in] Initial state: dark fields. Primary event: the drone flies toward the yard, the Farmer looks up. End state: the yard in frame. NO CUT.\n6 to 12 s: [STAGE 2 | the saucer] Initial state: the barn in frame. Primary event: the saucer rises over the roof. End state: the Farmer points at it. NO CUT.\nLOCATION: a packed-earth farmyard at dusk with a red barn.\nPEOPLE: the farmer, a blue baseball cap and a faded denim work shirt.\nVISUAL STYLE: 35 mm film, fine grain.\nCAMERA AND PERFORMANCE: one drone shot, weighted gestures.\nAUDIO: crickets, wind, no music.\nEXCLUSIONS: no clay surfaces, no extra people, no text.\nMAINTAIN CONSISTENCY: the same farmer, yard and camera as @video1.`,
};
const BODY_MARK = { s: "Write the prompt in the skill's six blocks", d: 'PROMPT STYLE D', j: 'PROMPT STYLE J', c: 'PROMPT STYLE C' };

test('AK9, AK13: four styles S, D, J, C in this order, S the default, each with a one-line info text and the family seedance', () => {
  const list = PS.listStyles();
  assert.deepEqual(list.map((s) => s.id), ['s', 'd', 'j', 'c']);
  assert.equal(PS.DEFAULT_STYLE, 's');
  for (const s of list) { assert.ok(s.label && s.info && !/\n/.test(s.info), s.id); assert.equal(s.family, 'seedance'); assert.equal(s.body, undefined, 'the page gets no instruction'); }
  assert.equal(PS.styleOf('nope').id, 's'); assert.equal(PS.styleOf('').id, 's'); assert.equal(PS.styleOf('D').id, 'd');
  assert.deepEqual(PS.listStyles('kling'), [], 'no other dialect yet');
  assert.equal(PS.parseStyle('no head'), null); assert.equal(PS.parseStyle('---\nid: Bad Id\nlabel: x\n---\nbody'), null);
});

test('AK10: every style asks for FIRST FRAME and the beat lines, fills in the skill paths and keeps the shared rules', () => {
  for (const id of ['s', 'd', 'j', 'c']) { const t = PS.styleText(PS.styleOf(id), { skill: 'SK', blocks: 'BL', rules: 'RU', anatomy: 'AN' });
    assert.match(t, /FIRST FRAME: \.\.\./, id); assert.ok(t.includes(PS.SHARED_RULES), id); assert.ok(t.includes('"0 to 3.7 s:"'), id); assert.ok(t.includes(BODY_MARK[id]), id);
    assert.doesNotMatch(t, /\{(skill|blocks|rules|anatomy)\}/, id + ': every path filled in'); assert.ok(t.includes('RU'), id); }
});

test('AK12: no example the writer reads names a placeholder colour (prompt.txt, the style files, the skill\'s prompt blocks)', () => {
  const files = [path.join(ROOT, 'seedance', 'prompt.txt'), ...fs.readdirSync(path.join(ROOT, 'prompt-styles')).map((f) => path.join(ROOT, 'prompt-styles', f))];
  for (const dir of [process.env.SEEDANCE_SKILL_DIR, path.join(ROOT, 'seedance-skill')].filter(Boolean)) { const f = path.join(dir, 'camera-control', 'references', 'prompt-blocks.md'); if (fs.existsSync(f)) files.push(f); }
  for (const f of files) { const t = fs.readFileSync(f, 'utf8');
    assert.deepEqual(C.markingsIn(t, PILL_WORDS), [], path.basename(f));
    assert.doesNotMatch(t, /colours? of the placeholder|placeholder figures? \(|label colou?rs?/i, path.basename(f)); }
  for (const f of fs.readdirSync(path.join(ROOT, 'prompt-styles'))) { const t = fs.readFileSync(path.join(ROOT, 'prompt-styles', f), 'utf8');
    assert.equal(C.colourIn(t, PILL_WORDS.filter((w) => w !== 'grey')), '', f + ' names no pill colour at all'); }
});

test('AK11: Lucia keeps every style\'s block heads, stage labels and beats (keepProblems)', () => {
  for (const id of ['s', 'd', 'j', 'c']) { const p = FIXTURE[id], heads = R.headsOf(p);
    assert.ok(heads.includes('FIRST FRAME'), id + ': the first-frame line is a head'); assert.deepEqual(R.beatsOf(p), ['0-6', '6-12'], id);
    assert.deepEqual(R.keepProblems(p, p.replace('ruler', 'x')), [], id + ': an unchanged prompt has no problem');
    const lost = heads.find((h) => h !== 'FIRST FRAME'), cut = p.split('\n').filter((l) => !l.startsWith(lost)).join('\n');
    assert.ok(R.keepProblems(p, cut).some((x) => /block headings/.test(x)), id + ': dropping ' + lost + ' is a problem'); }
  assert.deepEqual(R.headsOf(FIXTURE.d).slice(0, 3), ['[GOAL]', '[REFERENCES]', '[SUBJECTS]']);
  assert.ok(R.headsOf(FIXTURE.c).includes('THE SCRIPT - CRITICAL') && R.headsOf(FIXTURE.c).includes('[STAGE 2'));
  assert.ok(R.keepProblems(FIXTURE.d, FIXTURE.d.replace('[STAGE 2 | The saucer]', 'The saucer:')).some((x) => /block headings/.test(x)), 'a stage label is kept');
  assert.ok(R.headsOf('Sound: crickets.\nThe Farmer: a man.').length === 0, 'ordinary lines are no heads');
});

test('AK10: the take window cuts every style by its beat lines', () => {
  for (const id of ['s', 'd', 'j', 'c']) { const r = TWN.rebasePrompt(FIXTURE[id], { start: 6, len: 6 }, 12);
    assert.deepEqual(r.problems, [], id); assert.equal(r.kept, 1, id); assert.equal(r.dropped, 1, id);
    assert.match(r.text, /^0 to 6 s: /m, id); assert.doesNotMatch(r.text, /looks up at the sky/, id); }
});

/** a project of its own in projects/ (never a tracked one) */
function project(tag) { const pid = 'zz-style-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Style test', scene: 'street-pov', created: new Date().toISOString() })); fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(CAST, null, 1));
  return { pid, remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }
function promptIn(o) { let best = ''; const walk = (x) => { if (typeof x === 'string') { if (x.includes('is only a placeholder') && x.length > best.length) best = x; } else if (x && typeof x === 'object') for (const v of Object.values(x)) walk(v); }; walk(o); return best; }

for (const id of ['s', 'd', 'j', 'c']) test(`AK10 through the helper, style ${id.toUpperCase()}: the instruction in the message, no marking, the style saved, tags for Tein, the window`, { timeout: 120000 }, async (t) => {
  const P = project(id), log = path.join(os.tmpdir(), 's3dbe-style-fake-' + id + '-' + process.pid + '.log');
  const b = await startBridge({ PROMPT_WRITER: 'claude', BRIDGE_CLAUDE: FAKE, FAKE_HELPER_RESULT: FIXTURE[id], FAKE_LOG: log }); t.after(async () => { await b.stop(); P.remove(); fs.rmSync(log, { force: true }); });
  if (id === 's') { const r = await b.api('/api/prompt-styles'); assert.equal(r.status, 200); assert.deepEqual(r.json.styles.map((s) => s.id), ['s', 'd', 'j', 'c', 'h'] /* D159: HappyWan's style too */); assert.equal(r.json.default, 's'); }
  const r0 = await b.api('/api/drafts', 'POST', { page: `projects/${P.pid}/index.html`, projectId: P.pid, look: 'neutral', chars: 'pill', style: 's', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The yard', at: 3, subject: 'Farmer', notes: 'He looks up at the sky.' }, { name: 'The barn', at: 9, subject: 'Saucer', notes: 'The saucer rises over the roof.' }] }, project: {} });
  assert.equal(r0.status, 200, JSON.stringify(r0.json)); const did = r0.json.id; b.made.push(did);
  let st = (await b.api(`/api/drafts/${did}/prompt`, 'POST', { style: id })).json;   // the write call's style wins over request.json's
  for (let i = 0; i < 150 && (!st.writing || st.writing.running); i++) { await sleep(200); st = (await b.api(`/api/drafts/${did}`)).json; }
  assert.equal(st.writing.error, null); assert.equal(st.promptStyle, id);
  const msg = (() => { const run = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).pop(); return run.argv[run.argv.indexOf('-p') + 1]; })();
  assert.ok(msg.includes(BODY_MARK[id]), 'the style body is in the message'); assert.ok(msg.includes(PS.SHARED_RULES.trim()), 'the shared rules');
  for (const other of ['s', 'd', 'j', 'c'].filter((x) => x !== id)) assert.ok(!msg.includes(BODY_MARK[other]), 'no other style: ' + other);
  if (id !== 's') assert.ok(msg.includes(PS.styleOf(id).refs + ' block'), 'the reference block has the style\'s name');
  const p = st.prompt; assert.deepEqual(C.markingsIn(p, C.pillWords(CAST)), [], 'rule 6b'); assert.ok(!p.includes(MARK));
  assert.deepEqual(R.beatsOf(p), ['0-6', '6-12']); assert.ok(R.headsOf(p).includes('FIRST FRAME'));
  const dry = (await b.api(`/api/drafts/${did}/dry-run?provider=tein`)).json, pr = promptIn(dry);
  assert.ok(pr, 'the dry run has the prompt: ' + JSON.stringify(dry).slice(0, 300)); assert.ok(pr.includes(translateTags('@video1', providerOf('tein'))), 'the tag as Tein spells it');
  assert.deepEqual(C.markingsIn(pr, C.pillWords(CAST)), []);
  const w = TWN.rebasePrompt(p, { start: 6, len: 6 }, 12); assert.deepEqual(w.problems, []); assert.equal(w.kept, 1);
  // AK11 (gap of 25.11.): Lucia's proposal is checked for rule 6b like the writer's answer (the stand-in answers with the marked fixture)
  const rv = await b.api(`/api/drafts/${did}/revise`, 'POST', { ask: 'make it shorter' }); assert.equal(rv.status, 200, JSON.stringify(rv.json));
  assert.ok(rv.json.problems.some((x) => /rule 6b/.test(x)), 'a marking in her answer is a problem: ' + JSON.stringify(rv.json.problems));
  assert.ok(!rv.json.problems.some((x) => /block headings|times of the timed blocks/.test(x)), 'heads and beats kept: ' + JSON.stringify(rv.json.problems));
});
