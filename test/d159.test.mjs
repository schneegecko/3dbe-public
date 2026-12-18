// D159 (Masterprompt 4 AK16): the prompt style for HappyWan, in 3DBE's own words. The blockout gives camera and room only, no
// placeholder is described by a mark, references are named by kind and number when they go out, and a closing line lists what
// spoils the take. Where Joey's skills are on this computer, no style shares a run of 12 words with them. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import * as PS from '../prompt-styles.mjs';
import { modelOf, viewOf, translateTags } from '../providers/index.mjs';
import { adapter as tein } from '../providers/tein.mjs';

test('D159 style H: family happywan, its parts in order, the blockout for camera and room only, a closing line of what spoils the take', () => {
  const h = PS.styleOf('h'); assert.equal(h.id, 'h'); assert.equal(h.family, 'happywan'); assert.match(h.label, /HappyWan/);
  assert.deepEqual(PS.listStyles().map((s) => s.id), ['s', 'd', 'j', 'c'], 'the Seedance list is unchanged'); assert.deepEqual(PS.listStyles('happywan').map((s) => s.id), ['h']);
  const t = PS.styleText(h, { skill: 'SK', blocks: 'BL', rules: 'RU', anatomy: 'AN' }), heads = ['SHOT:', 'CAMERA AND SPACE FROM @video1:', 'REFERENCES:', 'FIRST FRAME:', 'PEOPLE:', 'LIGHT AND LOOK:', 'SPOKEN WORDS:', 'SOUND:', 'THE TAKE IS WRONG IF:'];
  let at = -1; for (const x of heads) { const i = t.indexOf('\n' + x); assert.ok(i > at, x + ' in order'); at = i; }
  assert.match(t, /gives the camera and the layout of the room and nothing else/); assert.ok(t.includes('"0 to 3.7 s:'), 'the beat lines the helper cuts by'); assert.ok(t.includes(PS.SHARED_RULES));
  assert.match(t, /"video 1", "image 1", "audio 1" at Tein, Higgsfield and Magnific, as <<<Video1>>> at Topview/, 'it says how the tags go out (D160: Topview keeps its own spelling)');
  assert.equal(translateTags('@video1 camera, @image1 face.', viewOf(tein, modelOf(tein, 'happywan-standard'))), 'video 1 camera, image 1 face.');
});

test('D159 no style shares a run of 12 words with Joey\'s skills (where they are on this computer)', (t) => {
  const dir = 'C:\\dev\\claude-skills\\skills'; if (!fs.existsSync(dir)) return t.skip('Joey\'s skills are not on this computer');
  const words = (s) => s.toLowerCase().match(/[a-z0-9']+/g) || [], grams = (w) => new Set(w.map((_, i) => w.slice(i, i + 12).join(' ')).filter((_, i) => i + 12 <= w.length));
  const theirs = new Set(); for (const d of fs.readdirSync(dir).filter((d) => /shotcaller|happydirector|castkit|scenecraft|voicesheet|magicut|motiondojo/.test(d))) for (const f of fs.readdirSync(path.join(dir, d), { recursive: true })) { const p = path.join(dir, d, String(f)); if (/\.(md|txt|json|ya?ml)$/i.test(p) && fs.statSync(p).isFile()) for (const g of grams(words(fs.readFileSync(p, 'utf8')))) theirs.add(g); }
  assert.ok(theirs.size > 1000, 'their texts were read');
  for (const f of fs.readdirSync(path.join(ROOT, 'prompt-styles'))) { const hit = [...grams(words(fs.readFileSync(path.join(ROOT, 'prompt-styles', f), 'utf8')))].find((g) => theirs.has(g)); assert.equal(hit, undefined, f); }
});
