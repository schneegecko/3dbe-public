// D116 (backlog A, Christian 22.11.2026): the take window. Pure functions of takewin.mjs: the window on the frame grid, the
// migration of D114's ComfyUI Length, the prompt cut to the window (A3), the look still on the window. Fork file, no helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../../test/helpers.mjs';
import { normWindow, winOfApproval, winOfRequest, rebasePrompt, momentsOf, trimFilter, isLookStill, atIn } from '../../../takewin.mjs';


test('D116 A11: an approval from before the window (ComfyUI Length local.sec, D114) becomes a window from 0 s', () => {
  const req = { take: { seconds: 12 } };
  assert.deepEqual(winOfApproval({ seconds: 12, local: { mode: 'ref', res: '480p', sec: 5 } }, req), { start: 0, len: 5 });
  assert.equal(winOfApproval({ seconds: 12, local: { mode: 'ref', res: '480p', sec: 15 } }, req), null, '15 s of a 12-s take is the whole take');
  assert.equal(winOfApproval({ seconds: 12, local: { mode: 'ref', res: '480p', sec: null } }, req), null);
  assert.equal(winOfApproval({ seconds: 12, provider: 'higgsfield' }, req), null);
  assert.equal(winOfApproval({ seconds: 5, window: null, local: { sec: 5 } }, req), null, 'an approval with the field means what it says');
  assert.deepEqual(winOfApproval({ seconds: 4, take: 12, window: { start: 3, len: 4 } }, req), { start: 3, len: 4 });
});

test('D116: ffmpeg keeps exactly the window\'s frames (half a frame of slack), and ComfyUI may ask for more frames', () => {
  assert.equal(trimFilter({ start: 7, len: 10 }), 'fps=24,trim=start=6.979167:end=16.979167,setpts=PTS-STARTPTS');
  assert.equal(trimFilter({ start: 0, len: 5 }, 124), 'fps=24,trim=start=0.000000:end=5.145833,setpts=PTS-STARTPTS');
});


// the simple writer's format (bridge.mjs simplePrompt): beats "a–b s:", spoken lines "at N s", the notes lists, the take length
const SIMPLE = ['@Video1 is a coarse-blockout generation reference. Follow its camera and motion exactly, second by second.',
  '', 'Real, unedited 30-second footage cut into 3 shots with hard cuts at the same moments as the blockout (no dissolves, no extra cuts), natural daylight.',
  'Dialogue, exact words (the film holds exactly these lines and no other words): at 1.0 s Rider to Bob: "Hi"; at 12.0 s Courier: "Go"; at 20.0 s Rider: "Bye".',
  '', '0.0–4.0 s: the river.', '4.0–9.0 s: the ridge.', '9.0–16.5 s: the city.', '16.5–30.0 s: the sea.', '',
  'The user requires these actions, exactly at these times (they override the scene text above): 2.0–3.0 s: a wave; 10.0–12.0 s: a jump; 25.0–27.0 s: a dive.',
  '', 'Cinematography of the whole film: handheld.', 'Camera, shot by shot: 0.0–8.0 s: wide. 8.0–30.0 s: tight.', '', 'Natural sound only, no music. No text or logos.'].join('\n');




// D120 (third Codex pass, B3): a timing cue (at, by, from, until, to, after, before, second) makes the number after it a time of the take, before the
// decade exception; a clock time after such a cue and every "second N" are problems also when they lie beyond the take.
