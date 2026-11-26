// D135: revise a prompt with Lucia. She proposes, the user decides: the helper answers with a proposal and writes nothing.
// The pure functions (revise-core.js) and the route POST /api/drafts/<id>/revise against the helper with the stand-in Claude Code
// (test/fixtures/lucia-fake-claude.mjs). No model, no network, nothing is sent, nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, startBridge, makeDraft } from './helpers.mjs';
import * as R from '../revise-core.js';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs');
const EXAMPLE = fs.readFileSync(path.join(ROOT, 'seedance', 'prompt.txt'), 'utf8').trim();
const REVISED = EXAMPLE.replace('GoPro Hero 12', 'small action camera').replace('iPhone 15 Pro', 'phone');
assert.notEqual(REVISED, EXAMPLE, 'the example prompt names the two products this test replaces');

test('D135 pure: what a revision must keep', () => {
  const p = '【Goal】\n@video1 is the blockout. @image1 is Vio.\nThe capsule on the left is Vio.\n\n【Script】\n0 to 3 s: she runs.\n3 to 7.5 s: she jumps over a Nike sign.\n';
  assert.deepEqual(R.tagsOf(p), ['@image1', '@video1']); assert.deepEqual(R.headsOf(p), ['【Goal】', '【Script】']); assert.deepEqual(R.beatsOf(p), ['0-3', '3-7.5']);
  assert.deepEqual(R.keepProblems(p, p.replace('a Nike sign', 'a shop sign'), ['The capsule on the left is Vio.']), [], 'a changed word is fine');
  assert.deepEqual(R.keepProblems(p, p.replace('@Video1', '@video1')), [], 'the case of a tag does not matter');
  assert.match(R.keepProblems(p, p.replace(' @image1 is Vio.', ''))[0], /dropped the reference @image1/);
  assert.match(R.keepProblems(p, p + '@audio2 is the voice.')[0], /added the reference @audio2/);
  assert.match(R.keepProblems(p, p.replace('【Script】', '【Camera】'))[0], /block headings/);
  assert.match(R.keepProblems(p, p.replace('3 to 7.5 s:', '3 to 8 s:'))[0], /times of the timed blocks/);
  assert.match(R.keepProblems(p, p.replace('0 to 3 s: she runs.\n', ''))[0], /times of the timed blocks/, 'a dropped block');
  assert.match(R.keepProblems(p, p.replace('on the left is Vio', 'on the left is a girl'), ['The capsule on the left is Vio.'])[0], /cast line/);
  assert.deepEqual(R.keepProblems(p, p, ['A line the prompt never had.']), [], 'a cast line that was not in the prompt is not asked for');
});

test('D135 pure: the answer, the message, the refusal and the difference', () => {
  assert.deepEqual(R.splitReply('```\nThe prompt.\nLine two.\n=====\nI replaced   the brand.\n```'), { text: 'The prompt.\nLine two.', note: 'I replaced the brand.' });
  assert.deepEqual(R.splitReply('Only the prompt.'), { text: 'Only the prompt.', note: '' });
  const m = R.reviseMessage({ prompt: 'P @video1', asks: [R.PRESETS.copyright.ask(), 'no hats'], castLines: ['The capsule is Vio.'] });
  assert.match(m, /1\. Remove everything a video model can refuse for copyright/); assert.match(m, /2\. no hats/); assert.match(m, /<prompt>\nP @video1\n<\/prompt>/); assert.match(m, / {4}The capsule is Vio\./); assert.match(m, /Do not use any tools/);
  assert.match(R.PRESETS.shorten.ask({ limit: 5000, length: 6100 }), /at most 5000 characters \(it has 6100 now\)/); assert.match(R.PRESETS.shorten.ask(), /about a quarter/);
  assert.equal(R.fixPreset('Refused for copyright. Nothing was charged.'), 'copyright'); assert.equal(R.fixPreset('Blocked by content moderation. Nothing was charged.'), 'safe');
  assert.equal(R.fixPreset('A reference shows a real face. Nothing was charged.'), null, 'a picture is not fixed in the prompt'); assert.equal(R.fixPreset('Tein is out of credits.'), null);
  assert.match(R.fixAsk('Refused for\ncopyright.'), /refused the last send: "Refused for copyright\."/);
  const d = R.diffWords(EXAMPLE, REVISED), join = (keep) => d.filter((x) => x.t === 'eq' || x.t === keep).map((x) => x.s).join('');
  assert.equal(join('del'), EXAMPLE); assert.equal(join('ins'), REVISED);
  assert.ok(d.filter((x) => x.t === 'ins').map((x) => x.s).join('|').includes('small action camera'), 'the new words are marked');
  assert.ok(d.filter((x) => x.t !== 'eq').reduce((n, x) => n + x.s.length, 0) < 200, 'only the changed words are marked, not the whole line');
  assert.deepEqual(R.diffWords('a b', 'a b'), [{ t: 'eq', s: 'a b' }]);
});


test('D135 route: an answer that is no prompt is an error in plain words', { timeout: 120000 }, async (t) => {
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_HELPER_RESULT: 'I cannot do that.' }); t.after(() => b.stop());
  const { id } = await makeDraft(b, { ref: false }), r = await b.api(`/api/drafts/${id}/revise`, 'POST', { presets: ['copyright'] });
  assert.equal(r.status, 422); assert.match(r.json.error, /Lucia answered, but not with a prompt/); assert.match(r.json.error, /Nothing was changed/);
});
