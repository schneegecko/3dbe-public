// D116 (backlog A, Christian 22.11.2026): the take window. Pure functions of takewin.mjs: the window on the frame grid, the
// migration of D114's Length of the local provider, the prompt cut to the window (A3), the look still on the window. Fork file, no helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import { normWindow, winOfApproval, winOfRequest, rebasePrompt, momentsOf, trimFilter, isLookStill, atIn } from '../takewin.mjs';

test('D116: a window snaps to the 24 fps grid, stays in the take, and the whole take is no window', () => {
  assert.deepEqual(normWindow({ start: 7, len: 10 }, 30), { start: 7, len: 10 });
  assert.deepEqual(normWindow({ start: 7.01, len: 9.99 }, 30), { start: 7, len: 10 }, 'on whole frames');
  assert.deepEqual(normWindow({ start: 25, len: 12 }, 30), { start: 25, len: 5 }, 'cut at the end of the take');
  assert.equal(normWindow({ start: 0, len: 30 }, 30), null); assert.equal(normWindow({ start: 0, len: 31 }, 29.958), null, 'the whole take is no window');
  assert.equal(normWindow(null, 30), null); assert.equal(normWindow(undefined, 30), null);
  for (const bad of [{ start: 31, len: 5 }, { start: -1, len: 5 }, { start: 0, len: 0.5 }, { start: 'x', len: 5 }, { start: 29.5, len: 5 }]) assert.throws(() => normWindow(bad, 30), /window/, JSON.stringify(bad));
  assert.equal(winOfRequest({ take: { seconds: 30 }, window: { start: 40, len: 5 } }), null, 'a request window that does not fit is ignored, not guessed');
  assert.deepEqual(winOfRequest({ take: { seconds: 30 }, window: { start: 2, len: 12 } }), { start: 2, len: 12 });
});



test('D116: the look still is a scene picture for the window\'s first half second', () => {
  const sc = { kind: 'image', role: 'scene', at: 7.2 }, w = { start: 7, len: 10 };
  assert.equal(isLookStill(sc, w), true); assert.equal(isLookStill(sc, null), false); assert.equal(isLookStill({ ...sc, at: 0 }, w), false, 'the take\'s first moment is outside');
  assert.equal(isLookStill({ ...sc, at: 0.3 }, null), true, 'without a window as before (D94)'); assert.equal(atIn(sc, w), 0.2); assert.equal(atIn({ kind: 'image' }, w), null);
});

// the simple writer's format (bridge.mjs simplePrompt): beats "a–b s:", spoken lines "at N s", the notes lists, the take length
const SIMPLE = ['@Video1 is a coarse-blockout generation reference. Follow its camera and motion exactly, second by second.',
  '', 'Real, unedited 30-second footage cut into 3 shots with hard cuts at the same moments as the blockout (no dissolves, no extra cuts), natural daylight.',
  'Dialogue, exact words (the film holds exactly these lines and no other words): at 1.0 s Rider to Bob: "Hi"; at 12.0 s Courier: "Go"; at 20.0 s Rider: "Bye".',
  '', '0.0–4.0 s: the river.', '4.0–9.0 s: the ridge.', '9.0–16.5 s: the city.', '16.5–30.0 s: the sea.', '',
  'The user requires these actions, exactly at these times (they override the scene text above): 2.0–3.0 s: a wave; 10.0–12.0 s: a jump; 25.0–27.0 s: a dive.',
  '', 'Cinematography of the whole film: handheld.', 'Camera, shot by shot: 0.0–8.0 s: wide. 8.0–30.0 s: tight.', '', 'Natural sound only, no music. No text or logos.'].join('\n');

test('D116 A3: the simple prompt cut to 7–17 s: beats outside go, cut ones are shortened, all times count from 0', () => {
  const r = rebasePrompt(SIMPLE, { start: 7, len: 10 }, 30, { shots: [{ a: 0, b: 8 }, { a: 8, b: 20 }, { a: 20, b: 30 }] });
  assert.deepEqual(r.problems, []);
  assert.match(r.text, /Real, unedited 10-second footage cut into 2 shots with hard cuts/, 'the take length and the shots in the window');
  assert.match(r.text, /Dialogue, exact words \(the film holds exactly these lines and no other words\): at 5\.0 s Courier: "Go"\.\n/, 'only the line in the window, moved');
  assert.match(r.text, /\n0\.0–2\.0 s: the ridge\.\n2\.0–9\.5 s: the city\.\n9\.5–10\.0 s: the sea\.\n/);
  assert.doesNotMatch(r.text, /the river/); assert.match(r.text, /\): 3\.0–5\.0 s: a jump\.\n/); assert.doesNotMatch(r.text, /a wave|a dive/);
  assert.match(r.text, /Camera, shot by shot: 0\.0–1\.0 s: wide\. 1\.0–10\.0 s: tight\./); assert.match(r.text, /Cinematography of the whole film: handheld\./);
  for (const t of momentsOf(r.text)) assert.ok(t >= 0 && t <= 10, 'every time between 0 and 10 s: ' + t);
  assert.equal(r.kept, 7); assert.equal(r.dropped, 5, 'two spoken lines, the river, the wave and the dive');
  assert.match(rebasePrompt(SIMPLE, { start: 9.5, len: 5 }, 30, { shots: [{ a: 0, b: 8 }, { a: 8, b: 20 }, { a: 20, b: 30 }] }).text, /5-second footage in one take, no cuts, natural/, 'one shot: no cuts');
});

test('D116 A3: Christian\'s own format ("0 to 3 s:" lines, "30 seconds") cut to the window; a decade stays', () => {
  const t = fs.readFileSync(path.join(ROOT, 'seedance', 'prompt.txt'), 'utf8'), r = rebasePrompt(t, { start: 7, len: 10 }, 30);
  assert.deepEqual(r.problems, []); assert.match(r.text, /live-action footage, 10 seconds, in a single take/); assert.match(r.text, /1990s sports coupe/);
  assert.match(r.text, /^0 to 3 s: /m); assert.match(r.text, /^7 to 10 s: /m); assert.doesNotMatch(r.text, /^(3 to 7|17 to|21 to|25 to|27 to) /m);
  for (const x of momentsOf(r.text)) assert.ok(x >= 0 && x <= 10, 'time ' + x);
  assert.equal(rebasePrompt(t, null, 30).text, t, 'no window: word for word (A5)');
});

test('D116: a time the cut cannot place is a problem, so the send is refused instead of going out wrong', () => {
  const w = { start: 7, len: 10 };
  assert.deepEqual(rebasePrompt('The eagle lands by 12 s.', w, 30).problems, ['"12 s" in "The eagle lands by 12 s."']);
  assert.equal(rebasePrompt('0 to 9 s: the eagle lands at 3 s and climbs.', w, 30).problems.length, 1, 'a moment inside a kept beat that lies before the window');
  assert.deepEqual(rebasePrompt('0 to 9 s: the eagle lands at 8 s and climbs.', w, 30), { text: '0 to 2 s: the eagle lands at 1 s and climbs.', problems: [], kept: 1, dropped: 0 });
  assert.deepEqual(rebasePrompt('A 2-second pause, then a slow pan for 3 seconds.', w, 30).problems, [], 'durations stay');
  assert.equal(rebasePrompt('A 12-second pause.', w, 30).problems.length, 1, 'a duration longer than the window');
  assert.deepEqual(rebasePrompt('At 12 s the camera rises.', w, 30).text, 'At 5 s the camera rises.');
  assert.equal(rebasePrompt('At 20 s the camera rises.\nRest.', w, 30).text, 'Rest.', 'a line that starts at a moment outside goes');
});

// D120 (third Codex pass, B3): a timing cue (at, by, from, until, to, after, before, second) makes the number after it a time of the take, before the
// decade exception; a clock time after such a cue and every "second N" are problems also when they lie beyond the take.
test('D120-B3: "Cut at 35s.", "Cut at 0:35." and "Cut at second 35." on a 30-s take are problems; a decade and what a clock shows are not', async () => {
  const { checkWindowText } = await import('../takewin.mjs'); const w = { start: 7, len: 10 }, n = (x) => rebasePrompt(x, w, 30).problems.length;
  for (const x of ['Cut at 35s.', 'Cut at 0:35.', 'Cut at second 35.', 'Hold until 40s.', 'By 35s the bike is gone.', 'From 31s on it rains.', 'After 45s nothing moves.', 'Before 1:10 the door opens.', 'Cut at 35 s.']) assert.equal(n(x), 1, x);
  for (const x of ['A 1990s coupe and 80s music.', 'The clock reads 11:59 at 9 s.', 'A sign says "back at 35s".', 'Rider: "Meet me at 0:35."']) assert.equal(n(x), 0, x);
  assert.equal(rebasePrompt('The clock reads 11:59 at 9 s.', w, 30).text, 'The clock reads 11:59 at 2 s.');
  for (const x of ['Cut at 35s.', 'Cut at 0:35.', 'Cut at second 35.']) assert.equal(checkWindowText(x, 10).length, 1, 'the final check: ' + x);
});
