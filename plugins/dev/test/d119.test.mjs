// D119: the Cast window and prompts without any marking of the placeholders (cast-core.js, spec docs/specs/spec-cast.md; handoff
// 2026-11-22 "Figuren-Steckbrief", criteria 1 to 9, 6b, 11). Here the pure functions: lines, warnings, file, pictures, scrub.
// The helper with stand-ins is in d119-helper.test.mjs, the window in the editor in d119-ui.test.mjs. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadDev } from '../../../test/helpers.mjs';
import * as C from '../../../cast-core.js';
import { rebasePrompt, checkWindowText } from '../../../takewin.mjs';
import { CAST, assertNoMarking } from '../../../test/fixtures/cast-fixture.mjs';
await loadDev();   // ADR 0021: the tags of the pro providers come from the plugin

test('D119 pure (criterion 5): the lines of a person and of an object, in each provider\'s tags', () => {
  assert.deepEqual(C.figureLines(CAST[0]), ['The capsule standing alone in the middle of the yard in @Video1 is Farmer. It is only a placeholder and never shows.',
    'Farmer: the man in the reference photo, weathered face, grey stubble.', 'He wears a blue baseball cap and a faded denim work shirt.', 'Farmer, starting pose: right arm raised.']);
  assert.equal(C.figureLines(CAST[1]).some((l) => /starting pose|microphone/.test(l)), false, 'a pose that was not set by hand (written for pictures) is no line'); assert.equal(C.figureLines({ ...CAST[1], poseBy: 'you' })[3], 'Reporter, starting pose: standing with the microphone held out.');
  assert.equal(C.figureLines({ ...CAST[0], pose: ' ' }).some((l) => /starting pose/.test(l)), false, 'no pose, no line'); assert.equal(C.figureLines({ ...CAST[0], poseBy: 'claude' }).some((l) => /starting pose/.test(l)), false, 'only the mark "you" counts'); assert.equal(C.figureLines({ ...CAST[2], pose: 'hovering' }).some((l) => /starting pose/.test(l)), false, 'an object has no pose');
  assert.deepEqual(C.figureLines(CAST[2]), ['The grey shape over the barn in @Video1 is Saucer: silent flying saucer, brushed silver disc about 9 m across with a pale glass dome. Rebuild it as a real object of the same size in the same place.']);
  assert.deepEqual(C.figureLines(CAST[3]), [], 'a place is no figure');
  // tags: Higgsfield @Video1 / @Image n, Topview <<<Video1>>> / <<<Image n>>>, H3 <Video 1> / <Picture n>
  for (const [pid, v, p] of [['higgsfield', '@Video1', '@Image1'], ['topview', '<<<Video1>>>', '<<<Image1>>>'], ['comfyui', '<Video 1>', '<Picture 2>']]) {
    const T = C.TAGS[pid], L = C.figureLines({ ...CAST[0], picture: 'cast-pictures/farmer-0a1b2c3d.jpg' }, { ref: T.video, picture: T.image(T.first) });
    assert.equal(L[0], `The capsule standing alone in the middle of the yard in ${v} is Farmer. It is only a placeholder and never shows.`);
    assert.equal(L[1], `${p} is the look of Farmer: face, hair and clothing only; ignore its background and lighting.`, 'criterion 7'); }
  // without a cue, a look or clothing the line says only what is there; the subject is the name when the look names no gender
  assert.deepEqual(C.figureLines({ name: 'Wingman', kind: 'person' }), ['The capsule in @Video1 is Wingman. It is only a placeholder and never shows.']);
  assert.equal(C.subjectOf(CAST[1]), 'Reporter'); assert.equal(C.subjectOf({ name: 'Vio', look: 'young woman, late twenties' }), 'She'); assert.equal(C.subjectOf({ name: 'Pair', look: 'a woman and her husband' }), 'Pair');
  assert.equal(C.figureLines({ name: 'Case', kind: 'object' })[0], 'The grey shape in @Video1 is Case. Rebuild it as a real object of the same size in the same place.');
  const block = C.castBlock(CAST, { pictures: { Saucer: '@image2' } });
  assert.equal(block.split('\n\n').length, 3, 'one paragraph per figure, no place'); assert.match(block, /^The capsule standing alone/); assert.match(block, /\n@image2 is the look of Saucer: shape, colour and materials only; ignore its background and lighting\.$/);
  assertNoMarking(block, CAST, 'the cast block'); assert.doesNotMatch(block, /#ffcc00|#ff2dd4/, 'pillHex stays in the editor'); assert.equal(block.split('starting pose').length, 2, 'one figure has a pose');
  assert.match(block, /\nHe wears a blue baseball cap and a faded denim work shirt\.\nFarmer, starting pose: right arm raised\.\n\n/, 'the pose follows the clothing');
});



test('D119 pure (criteria 7, 8): the paid providers take every figure picture, H3 one: the first person\'s', () => {
  const cast = [{ name: 'Saucer', kind: 'object', look: 'disc', picture: 'cast-pictures/saucer-1.jpg' }, { name: 'Farmer', kind: 'person', picture: 'cast-pictures/farmer-1.jpg' }, { name: 'Reporter', kind: 'person', picture: 'cast-pictures/reporter-1.png' }, { name: 'Tech', kind: 'person' }];
  assert.deepEqual(C.previewPictures(cast, 'higgsfield'), { Farmer: '@Image1', Reporter: '@Image2', Saucer: '@Image3' }); assert.deepEqual(C.previewPictures(cast, 'topview'), { Farmer: '<<<Image1>>>', Reporter: '<<<Image2>>>', Saucer: '<<<Image3>>>' });
  assert.deepEqual(C.previewPictures(cast, 'comfyui'), { Farmer: '<Picture 2>' }, '<Picture 1> stays the look still');
  const refs = [{ kind: 'image', role: 'scene', scene: 'Yard' }, { kind: 'image', role: 'character', character: 'Saucer', figure: 'object', file: 'refs/saucer.jpg' }, { kind: 'image', role: 'character', character: 'Farmer', figure: 'person', file: 'refs/farmer.jpg' }, { kind: 'audio', role: 'voice', character: 'Farmer' }];
  assert.equal(C.h3Figure(refs).character, 'Farmer'); assert.equal(C.h3Figure([refs[0], refs[1]]).character, 'Saucer', 'no person has a picture: the first figure'); assert.equal(C.h3Figure([refs[0], refs[3]]), null);
  const p = '<Video 1> lead.\n<Picture 2> is the look of Farmer: face, hair and clothing only; ignore its background and lighting.\n<Picture 3> is the look of Saucer: shape, colour and materials only; ignore its background and lighting.\nFarmer: a man.';
  assert.equal(C.dropPictureLines(p, ['<Picture 3>']), '<Video 1> lead.\n<Picture 2> is the look of Farmer: face, hair and clothing only; ignore its background and lighting.\nFarmer: a man.');
});



test('D119 pure (criterion 8): many figure pictures do not stop H3 (one goes up); a paid provider counts them all against its own limit', async () => {
  const { providerOf, checkLimits } = await import('../../../providers/index.mjs'); await (await import('../../../test/helpers.mjs')).loadDev();
  const fig = (i) => ({ ref: { kind: 'image', role: 'character', character: 'Figure ' + i, figure: i ? 'object' : 'person', tag: '@image' + (i + 2) } }), scene = { ref: { kind: 'image', role: 'scene', scene: 'Yard', at: 0, tag: '@image1' } };
  const job = (n) => ({ secs: 10, refSecs: 10, prompt: 'x', video: { file: 'v' }, images: [scene, ...Array.from({ length: n }, (x, i) => fig(i))], audios: [] }), pic = (l) => l.filter((x) => /reference pictures/.test(x));
  assert.deepEqual(pic(checkLimits(providerOf('comfyui'), job(12))), [], 'the look still and one figure picture: 2 of 9');
  assert.equal(providerOf('comfyui').imageCount(job(12)), 2); assert.equal(providerOf('comfyui').imageCount(job(0)), 1);
  for (const pid of ['higgsfield', 'topview', 'tein', 'magnific']) { const p = providerOf(pid); assert.deepEqual(pic(checkLimits(p, job(p.limits.images - 1))), [], pid + ' takes all within its limit');
    assert.deepEqual(pic(checkLimits(p, job(p.limits.images))), [`${p.label} takes up to ${p.limits.images} reference pictures; this draft has ${p.limits.images + 1}`], pid + ': one too many is said before anything is sent'); }
});
