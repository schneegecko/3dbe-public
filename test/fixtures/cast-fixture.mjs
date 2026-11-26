// D119: the cast both test files use (the figures of the measurement runs, with the new fields) and the check for criteria 6 and 6b.
import assert from 'node:assert/strict';
import * as C from '../../cast-core.js';

// no look and no clothing names a pill colour in use (yellow, magenta); the place never reaches a prompt. The Farmer's pose was set by hand
// in the Cast window (poseBy: "you") and is in the prompt; the Reporter's came from "describe characters" (a studio pose for pictures) and is not
export const CAST = [
  { name: 'Farmer', kind: 'person', pill: 'yellow', pillHex: '#ffcc00', look: 'the man in the reference photo, weathered face, grey stubble', clothing: 'a blue baseball cap and a faded denim work shirt', cue: 'standing alone in the middle of the yard', pose: 'right arm raised', poseBy: 'you', source: 'claude' },
  { name: 'Reporter', kind: 'person', pill: 'magenta', pillHex: '#ff2dd4', look: 'local TV news reporter, slim, dark hair tied back', clothing: 'a plum blazer and dark trousers', cue: 'at the left of the group, holding the small black stick', pose: 'standing with the microphone held out', source: 'claude' },
  { name: 'Saucer', kind: 'object', look: 'silent flying saucer, brushed silver disc about 9 m across with a pale glass dome', cue: 'over the barn' },
  { name: 'Farmyard', kind: 'place', look: 'packed-earth farmyard at dusk', source: 'claude' },
];
const MARKS = /strip(e|es|ed)\b|\bdots?\b|eye height|coloured (pill|capsule|blob|stick)|label colou?r/i;
/** criteria 6 and 6b on a finished prompt: no word of a pill colour in use, no stripe, no dot, no colour of the placeholder */
export function assertNoMarking(prompt, cast, what) {
  const w = C.colourIn(prompt, C.pillWords(cast)); assert.equal(w, '', what + ': names the pill colour "' + w + '"');
  const m = MARKS.exec(prompt); assert.equal(m, null, what + ': describes a marking ("' + (m && prompt.slice(Math.max(0, m.index - 40), m.index + 40)) + '")');
}
