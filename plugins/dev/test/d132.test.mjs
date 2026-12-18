// D132, delivery 1 (docs/specs/spec-character-library.md): the character library and what a figure brings into a scene from it.
// Everything runs against the helper with a characters folder of its own (S3DBE_CHARACTERS with S3DBE_TEST=1), projects of its own
// (projects/zz-lib-<pid>, removed at the end) and media made here with ffmpeg. Nothing is sent, nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, ORIGIN, startBridge } from '../../../test/helpers.mjs';
import * as C from '../../../cast-core.js';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d132-')), ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests: ' + String(r.stderr).slice(0, 200)); };
const media = (name, args) => { const f = path.join(TMP, name); if (!fs.existsSync(f)) ff(...args, f); return fs.readFileSync(f); };
const jpg = (colour, size = '640x360') => media(`p-${colour}-${size}.jpg`, ['-f', 'lavfi', '-i', `color=c=${colour}:s=${size}`, '-frames:v', '1']);
const png = (colour) => media(`p-${colour}.png`, ['-f', 'lavfi', '-i', `color=c=${colour}:s=800x450`, '-frames:v', '1']);
const video = (name, secs, { sound = true, src = 'testsrc=size=640x360:rate=24' } = {}) => media(name, ['-f', 'lavfi', '-i', src, ...(sound ? ['-f', 'lavfi', '-i', 'sine=frequency=440'] : []), '-t', String(secs), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', ...(sound ? ['-c:a', 'aac'] : [])]);
const wav = (secs) => media(`v-${secs}.wav`, ['-f', 'lavfi', '-i', 'sine=frequency=330', '-t', String(secs)]);
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const up = async (b, slug, name, buf, origin = ORIGIN) => { const r = await fetch(`${b.base}/api/characters/${slug}/media?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { ...(origin ? { origin } : {}), 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, json: await r.json() }; };
function project(tag, cast) { const pid = 'zz-lib-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Library test', scene: 'street-pov', created: new Date().toISOString() })); fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(cast, null, 1));
  return { pid, dir, cast: () => JSON.parse(fs.readFileSync(path.join(dir, 'cast.json'), 'utf8')), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }
async function draftOf(b, pid) { const r = await b.api('/api/drafts', 'POST', { page: `projects/${pid}/index.html`, projectId: pid, look: 'neutral', chars: 'pill', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The field', at: 3, subject: 'Vio', notes: 'She walks to the jet.' }] }, project: {} });
  assert.equal(r.status, 200, JSON.stringify(r.json)); b.made.push(r.json.id); return r.json.id; }



test('D132 a figure from the library: its pictures and voice are copied into the scene and go up as references; the library is not read again', { timeout: 180000 }, async (t) => {
  const chars = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-chars-')), P = project('cast', [{ name: 'Pilot', kind: 'person', pill: 'red', pillHex: '#ff2d20', look: 'her own look stays', cue: 'standing by the jet' }]);
  const b = await startBridge({ S3DBE_CHARACTERS: chars }); t.after(async () => { await b.stop(); P.remove(); fs.rmSync(chars, { recursive: true, force: true }); });
  const slug = (await b.api('/api/characters', 'POST', { name: 'Vio', look: 'young woman, long white hair', clothing: 'white sports top and leggings' })).json.slug;
  for (const [n, buf] of [['sheet.jpg', jpg('gray')], ['relight.png', png('white')], ['voicesheet.mp4', video('vs.mp4', 4)], ['basis.mp4', video('motion.mp4', 3, { sound: false })]]) assert.equal((await up(b, slug, n, buf)).status, 200, n);
  assert.equal((await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug }, { origin: '' })).status, 403); assert.equal((await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug: 'nobody' })).status, 404);
  let r = await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug }); assert.equal(r.status, 200, JSON.stringify(r.json)); const got = r.json;
  assert.match(got.picture, /^cast-pictures\/vio-[0-9a-f]{8}\.jpg$/); assert.equal(got.extras.length, 2, 'the still of the voicesheet and the second picture'); assert.match(got.voice, /^cast-media\/vio-voice-[0-9a-f]{8}\.mp3$/); assert.ok(got.voiceSecs > 3 && got.voiceSecs < 5); assert.equal(got.videos.length, 2); assert.deepEqual([got.name, got.look, got.clothing, got.library.slug], ['Vio', 'young woman, long white hair', 'white sports top and leggings', slug]);
  for (const rel of [got.picture, ...got.extras, got.voice]) assert.ok(fs.existsSync(path.join(P.dir, rel)), rel); assert.deepEqual(fs.readdirSync(path.join(P.dir, 'cast-media')).map((n) => n.replace(/-[0-9a-f]{8}\./, '.')).sort(), ['vio-motion.mp4', 'vio-voice.mp3', 'vio-voicesheet.mp4'], 'D136: the videos are copied into the project too; a draft sends one only when it is added there');
  assert.deepEqual((await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug })).json, got, 'bringing it in again gives the same files');
  // the Cast window fills empty fields only and saves
  r = await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ was: 'Pilot', name: 'Vio', kind: 'person', pill: 'red', pillHex: '#ff2d20', look: 'her own look stays', clothing: got.clothing, cue: 'standing by the jet', picture: got.picture, extras: got.extras, voice: got.voice, voiceSecs: got.voiceSecs, library: got.library }]); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual([P.cast()[0].extras.length, P.cast()[0].voice, P.cast()[0].library.slug], [2, got.voice, slug]);
  assert.equal((await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'x', clothing: 'y', voice: 'cast-media/vio-voice-00000000.mp3', voiceSecs: 3 }])).status, 400, 'a library file that is not in the project is refused');
  const g = await fetch(`${b.base}/api/projects/${P.pid}/cast-media/${got.voice.split('/')[1]}`); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'audio/mpeg');

  const id = await draftOf(b, P.pid); let st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json;
  assert.deepEqual(st.refs.map((x) => [x.tag, x.kind, x.role, x.character, x.cast, x.from]), [['@image1', 'image', 'character', 'Vio', 'Vio', got.picture], ['@image2', 'image', 'character', 'Vio', 'Vio', got.extras[0]], ['@image3', 'image', 'character', 'Vio', 'Vio', got.extras[1]], ['@audio1', 'audio', 'voice', 'Vio', 'Vio', got.voice]]);
  const pr = fs.readFileSync(path.join(b.drafts, id, 'prompt.txt'), 'utf8'); assert.match(pr, /@image1 is the look of Vio: face, hair and clothing only/); assert.match(pr, /@image2 is the look of Vio/); assert.match(pr, /@image3 is the look of Vio/); assert.match(pr, /@audio1 is the voice of Vio: timbre and accent only, not the words/);
  for (const pid of ['higgsfield', 'tein', 'magnific']) { const dr = await b.api(`/api/drafts/${id}/dry-run?provider=${pid}`); assert.equal(dr.status, 200, pid + ' ' + JSON.stringify(dr.json).slice(0, 300)); const txt = JSON.stringify(dr.json); for (const x of st.refs) assert.ok(txt.includes(path.basename(x.file)), pid + ' names ' + x.file); }

  await t.test('the library changes or is gone: the scene sends what it has', async () => { const before = JSON.stringify(st.refs.map((x) => [x.file, x.bytes, x.tag]));
    fs.rmSync(path.join(chars, slug), { recursive: true, force: true }); st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json; assert.equal(JSON.stringify(st.refs.map((x) => [x.file, x.bytes, x.tag])), before); assert.equal(st.castStale, false); });

  await t.test('a draft\'s own picture or voice of the figure wins; a voice over the 30 s stays out', async () => { const id2 = await draftOf(b, P.pid);
    assert.equal((await b.api(`/api/drafts/${id2}/refs`, 'POST', { kind: 'audio', role: 'sound', type: 'audio/wav', name: 'room.wav', data: wav(28).toString('base64') })).status, 200);
    let s2 = (await b.api(`/api/drafts/${id2}/prompt`, 'POST', {})).json; assert.deepEqual(s2.refs.filter((x) => x.kind === 'audio').map((x) => x.role), ['sound'], '28 s are taken: the 4 s voice does not fit and is left out, nothing fails');
    const id3 = await draftOf(b, P.pid); assert.equal((await b.api(`/api/drafts/${id3}/refs`, 'POST', { kind: 'image', role: 'character', character: 'Vio', type: 'image/jpeg', name: 'mine.jpg', data: jpg('green').toString('base64') })).status, 200);
    s2 = (await b.api(`/api/drafts/${id3}/prompt`, 'POST', {})).json; assert.deepEqual(s2.refs.filter((x) => x.kind === 'image').map((x) => x.cast || null), [null], 'the picture put on the draft is the only one of Vio'); assert.equal(s2.refs.filter((x) => x.kind === 'audio').length, 1); });

  await t.test('the figure leaves the cast: its library files leave the draft', async () => { fs.writeFileSync(path.join(P.dir, 'cast.json'), JSON.stringify([{ name: 'Vio', kind: 'person', look: 'x', clothing: 'y', cue: 'by the jet' }]));
    st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json; assert.deepEqual(st.refs, []); assert.deepEqual(fs.readdirSync(path.join(b.drafts, id, 'refs')).filter((n) => !fs.statSync(path.join(b.drafts, id, 'refs', n)).isDirectory()), []); });
});

