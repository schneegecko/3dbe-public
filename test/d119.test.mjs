// D119: the Cast window and prompts without any marking of the placeholders (cast-core.js, spec docs/specs/spec-cast.md; handoff
// 2026-11-22 "Figuren-Steckbrief", criteria 1 to 9, 6b, 11). Here the pure functions: lines, warnings, file, pictures, scrub.
// The helper with stand-ins is in d119-helper.test.mjs, the window in the editor in d119-ui.test.mjs. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import * as C from '../cast-core.js';
import { rebasePrompt, checkWindowText } from '../takewin.mjs';
import { CAST, assertNoMarking } from './fixtures/cast-fixture.mjs';


test('D119 pure (criterion 3): clothing missing, cue missing with more than one person, a pill colour in cue or look', () => {
  const codes = (f, cast) => C.warningsOf(f, cast).map((w) => w.code + (w.word ? ':' + w.word : ''));
  assert.deepEqual(codes(CAST[0], CAST), []); assert.deepEqual(codes({ ...CAST[0], clothing: ' ' }, CAST), ['clothing']);
  assert.deepEqual(codes({ ...CAST[0], cue: '' }, CAST), ['cue']); assert.deepEqual(codes({ ...CAST[0], cue: '' }, [CAST[0], CAST[2]]), [], 'one person: no cue needed');
  assert.deepEqual(codes(CAST[2], CAST), [], 'an object needs neither clothing nor a cue');
  // word boundary, upper or lower case; only colours in use as a pill colour
  assert.deepEqual(codes({ ...CAST[1], cue: 'next to the YELLOW capsule' }, CAST), ['colour:yellow']); assert.deepEqual(codes({ ...CAST[1], look: 'Magenta-haired reporter' }, CAST), ['colour:magenta']);
  assert.deepEqual(codes({ ...CAST[1], cue: 'by the yellowish wall, in a blue coat' }, CAST), [], 'yellowish is another word, blue is no pill here');
  assert.deepEqual(codes({ ...CAST[2], look: 'disc with magenta lights' }, CAST), ['colour:magenta'], 'an object\'s text is checked too');
  assert.deepEqual(codes({ ...CAST[0], pose: 'pointing at the Magenta capsule' }, CAST), ['colour:magenta'], 'the pose goes into the prompt, so it is checked too'); assert.deepEqual(codes({ ...CAST[0], pose: 'kneeling' }, CAST), []);
  assert.deepEqual(codes({ ...CAST[1], pose: 'next to the yellow capsule' }, CAST), [], 'an unmarked pose is not in the prompt, so it is not checked');
  assert.deepEqual(C.pillWords([{ name: 'A', kind: 'person', pill: 'Lime Green' }, { name: 'B', kind: 'object', pill: 'red' }]), ['lime green', 'green', 'lime'], 'an object has no pill');
  assert.equal(C.colourIn('a lime-green door', ['lime green']), 'lime green'); assert.equal(C.colourIn('greenish', ['green']), '');
  for (const k of ['clothing', 'cue', 'colour']) assert.equal(C.WARN_TEXT[k]({ name: 'X' }, { word: 'red' }).length, 2);
});

test('D119 pure (criterion 4): an old file opens with empty fields; "describe characters" only adds, Save keeps what the window does not show', () => {
  const old = [{ name: 'Vio', kind: 'person', pill: 'red', pillHex: '#ff2d20', look: 'young woman pilot', pose: 'seated' }, { name: 'Jet', kind: 'object', look: 'delta jet' }];
  assert.deepEqual(C.normCast(old)[0], { name: 'Vio', kind: 'person', look: 'young woman pilot', pose: 'seated', poseBy: '', clothing: '', cue: '', picture: '', pill: 'red', pillHex: '#ff2d20' });
  assert.deepEqual(C.normCast(null), []); assert.deepEqual(C.normCast([null, 3, {}, { name: ' ' }]), []); assert.equal(C.normFigure({ name: 'X', picture: '../../x.jpg' }).picture, '', 'only a file in cast-pictures/');
  // the trap: the describe run returns name, kind, look, pose; nothing of the file is lost and a known name is not rewritten
  const file = [{ ...CAST[0], picture: 'cast-pictures/farmer-0a1b2c3d.jpg', extra: { kept: true } }, CAST[3]];
  const merged = C.mergeCast(file, [{ name: 'Farmer', kind: 'person', look: 'REWRITTEN', pose: 'x' }, { name: 'Van tech', kind: 'person', look: 'crew technician', pose: 'coiling a cable', poseBy: 'you' }, { name: 'No look' }]);
  assert.deepEqual([merged[0].pose, merged[0].poseBy], ['right arm raised', 'you'], 'a pose set by hand is not overwritten and keeps its mark; the describer never sets the mark (Van tech below)');
  assert.deepEqual(merged.slice(0, 2), file, 'what is in the file stays, field for field'); assert.deepEqual(merged[2], { name: 'Van tech', kind: 'person', look: 'crew technician', pose: 'coiling a cable', source: 'claude' }); assert.equal(merged.length, 3);
  // Save: renamed by `was`, unknown fields and places kept, a removed figure gone, an emptied field removed, an object without clothing or pill
  const saved = C.saveCast(file, [{ was: 'Farmer', name: 'Old farmer', kind: 'person', look: 'new look', clothing: 'denim', cue: '', pill: 'green', pillHex: '', picture: 'cast-pictures/farmer-0a1b2c3d.jpg' }, { was: '', name: 'Crate', kind: 'object', look: 'wooden crate', clothing: 'x', pill: 'red' }]);
  assert.deepEqual(saved.slice(1), [{ name: 'Crate', kind: 'object', look: 'wooden crate' }, CAST[3]], 'the object has no clothing and no pill; the place stays');
  assert.deepEqual([saved[0].name, saved[0].look, saved[0].clothing, saved[0].pill, saved[0].pillHex, saved[0].picture, saved[0].extra, saved[0].source, 'cue' in saved[0], 'pose' in saved[0]], ['Old farmer', 'new look', 'denim', 'green', '#3ccf6e', 'cast-pictures/farmer-0a1b2c3d.jpg', { kept: true }, 'claude', false, false]);
  // the mark: Save sets it when the window says the pose was edited, drops it with the pose, never invents it, and an object has none
  const sv = (e) => C.saveCast(file, [{ was: 'Farmer', name: 'Farmer', kind: 'person', ...e }])[0];
  assert.deepEqual([sv({ pose: 'kneeling', poseBy: 'you' }).pose, sv({ pose: 'kneeling', poseBy: 'you' }).poseBy], ['kneeling', 'you']); assert.equal('poseBy' in sv({ pose: 'right arm raised' }), false, 'the window did not say so: no mark');
  assert.deepEqual(['pose' in sv({ pose: '', poseBy: 'you' }), 'poseBy' in sv({ pose: '', poseBy: 'you' })], [false, false]); assert.equal('poseBy' in sv({ kind: 'object', pose: 'x', poseBy: 'you' }), false); assert.equal('poseBy' in sv({ pose: 'x', poseBy: 'claude' }), false);
  assert.throws(() => C.saveCast(file, [{ name: 'A' }, { name: 'a' }]), /Two figures are called/); assert.throws(() => C.saveCast(file, [{ name: '' }]), /needs a name/); assert.throws(() => C.saveCast(file, [{ name: 'Yard', kind: 'place' }]), /not places/);
});


test('D119 pure (criterion 6b): a prompt a model wrote loses every description of a marking, the film itself stays', () => {
  const legacy = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'cast-legacy-prompt.txt'), 'utf8'), cast = [...CAST, { name: 'Cameraman', kind: 'person', pill: 'cyan' }, { name: 'Van tech', kind: 'person', pill: 'lime green' }, { name: 'News van', kind: 'object' }, { name: 'News camera', kind: 'object' }];
  assert.ok(C.markingsIn(legacy, C.pillWords(cast)).length >= 5, 'the prompt of 21.11. describes the markings');
  const out = C.scrubMarkings(legacy, cast);
  assert.deepEqual(C.markingsIn(out, C.pillWords(cast)), []); assert.doesNotMatch(out, /striped|stripes|white dot|dot on the side|only labels|label colou?rs|yellow|magenta|lime/i);
  assert.match(out, /each person is replaced by a tall rounded capsule, as tall as the person, standing exactly where that person stands\. Use it for the camera/);
  assert.doesNotMatch(out, /capsule (in @video1 )?(corresponds to|is) the (Farmer|Reporter|Cameraman|Van tech)|disc over the barn is the Saucer|is the News van:/i, 'who is who comes from the cast block');
  // what the film shows is untouched: the place, the beats, the spoken lines, things that really have a stripe or a colour
  for (const keep of ['The place is a packed-earth farmyard at dusk: a red barn with white X doors', '0 to 3.7 s, Shot 1, drone: over the dusk fields and the news van.', '"Okay... I think we\'ve got enough."', 'its rim of white and cyan lights turning', 'the white news van with its red stripe the same from first frame to last',
    'Never show a capsule: each capsule becomes the person it stands for.', 'no mannequin, clay figure, capsule or doll appears anywhere', 'rebuild every wall, window, piece of furniture, vehicle and prop as a real, fully detailed object']) assert.ok(out.includes(keep), 'kept: ' + keep);
  assert.equal(out.split('\n').filter((l) => /^\d[\d.]* to [\d.]+ s/.test(l)).length, 8, 'all eight beats');
  // a prompt without markings is not changed at all
  const cleanP = 'This is a blockout video (@video1).\n\nThe capsule in the yard in @Video1 is Farmer. It is only a placeholder and never shows.\n\n0 to 3 s: he walks past the red barn.  Two spaces stay.';
  assert.equal(C.scrubMarkings(cleanP, cast), cleanP);
  // the block goes after the first paragraph
  assert.equal(C.withCastBlock('Lead.\n\nRest.', 'BLOCK'), 'Lead.\n\nBLOCK\n\nRest.'); assert.equal(C.withCastBlock('Lead.', 'BLOCK'), 'Lead.\n\nBLOCK'); assert.equal(C.withCastBlock('Lead.\n\nRest.', ''), 'Lead.\n\nRest.');
});

test('D119 pure: the cast block survives the cut to a take window unchanged and names no time', () => {
  const block = C.castBlock(CAST, { pictures: { Farmer: '@image1' } }), p = '@Video1 is a coarse-blockout generation reference.\n\n' + block + '\n\nReal, unedited 30-second footage in one take, no cuts.\n\n0.0–6.0 s: the yard.\n6.0–14.0 s: the barn.\n14.0–30.0 s: the sky.';
  const r = rebasePrompt(p, { start: 6, len: 8 }, 30, {}); assert.deepEqual(r.problems, []); assert.ok(r.text.includes(block), 'the block is in the window\'s prompt'); assert.deepEqual(checkWindowText(r.text, 8), []);
});

