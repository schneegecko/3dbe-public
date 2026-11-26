// D132, delivery 1 (docs/specs/spec-character-library.md): the character library and what a figure brings into a scene from it.
// Everything runs against the helper with a characters folder of its own (S3DBE_CHARACTERS with S3DBE_TEST=1), projects of its own
// (projects/zz-lib-<pid>, removed at the end) and media made here with ffmpeg. Nothing is sent, nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, ORIGIN, startBridge } from './helpers.mjs';
const PRIV = fs.existsSync(path.join(ROOT, 'tools', 'make-public.mjs')) ? false : 'a tool of the private repository, not in the public edition (D152)';
import * as C from '../cast-core.js';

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

test('D132 the cast file: extras, voice and library are kept, checked and left out when empty', () => {
  const plain = C.normFigure({ name: 'Vio', kind: 'person', look: 'x' }); assert.ok(!('extras' in plain) && !('voice' in plain) && !('library' in plain), 'a figure without them is what it was');
  const f = { name: 'Vio', kind: 'person', look: 'x', picture: 'cast-pictures/vio-1.png', extras: ['cast-pictures/vio-1.png', 'cast-pictures/vio-2.jpg', '../x.jpg', 'cast-pictures/vio-2.jpg'], voice: 'cast-media/vio-voice-ab.mp3', voiceSecs: 14.04, library: { slug: 'vio', rev: 'abcdef0123' } }, n = C.normFigure(f);
  assert.deepEqual(n.extras, ['cast-pictures/vio-2.jpg'], 'only pictures of this project, once, never the main picture again'); assert.equal(n.voice, 'cast-media/vio-voice-ab.mp3'); assert.equal(n.voiceSecs, 14.04); assert.deepEqual(n.library, { slug: 'vio', rev: 'abcdef0123' });
  assert.ok(!('voice' in C.normFigure({ ...f, voice: '../../secret.mp3' })) && !('library' in C.normFigure({ ...f, library: { slug: '../x', rev: 'zz' } })));
  assert.equal(C.normFigure({ ...f, extras: Array.from({ length: 20 }, (x, i) => `cast-pictures/e-${i}.jpg`) }).extras.length, C.EXTRAS_MAX);
  const saved = C.saveCast([{ ...f, source: 'claude' }], [{ ...f, was: 'Vio' }])[0]; assert.deepEqual([saved.extras, saved.voice, saved.voiceSecs, saved.library.slug, saved.source], [['cast-pictures/vio-2.jpg'], 'cast-media/vio-voice-ab.mp3', 14.04, 'vio', 'claude']);
  const gone = C.saveCast([f], [{ name: 'Vio', kind: 'person', look: 'x', was: 'Vio' }])[0]; assert.ok(!gone.extras && !gone.voice && !gone.library, 'the window can take them away');
  const obj = C.saveCast([f], [{ ...f, was: 'Vio', kind: 'object' }])[0]; assert.ok(!obj.voice && !obj.voiceSecs && obj.extras.length === 1, 'an object has no voice');
});

test('D132 the library: a character with pictures, a voicesheet and videos; limits with the numbers; it stays after a restart', { timeout: 180000 }, async (t) => {
  const chars = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-chars-')); let b = await startBridge({ S3DBE_CHARACTERS: chars }); t.after(async () => { await b.stop(); fs.rmSync(chars, { recursive: true, force: true }); });
  assert.deepEqual((await b.api('/api/characters')).json.characters, [], 'no folder yet: an empty library');
  assert.equal((await b.api('/api/characters', 'POST', { name: 'X' }, { origin: '' })).status, 403, 'only the editor page makes a character');
  assert.equal((await b.api('/api/characters', 'POST', { name: '  ' })).status, 400);
  let r = await b.api('/api/characters', 'POST', { name: 'Vio Lucia', look: 'young woman, long white hair', clothing: 'white sports top and leggings' }); assert.equal(r.status, 200, JSON.stringify(r.json)); const slug = r.json.slug; assert.equal(slug, 'vio-lucia');
  assert.equal((await b.api('/api/characters', 'POST', { name: 'vio lucia' })).status, 400, 'no second one of the same name');

  await t.test('pictures: the first is the main picture, the same file twice is one file', async () => {
    r = await up(b, slug, 'Vio Sheet A.jpg', jpg('gray')); assert.equal(r.status, 200, JSON.stringify(r.json)); const f1 = r.json.file; assert.match(f1, /^vio-sheet-a-[0-9a-f]{8}\.jpg$/); assert.equal(r.json.character.main, f1); assert.equal(r.json.character.media[0].role, 'sheet');
    r = await up(b, slug, 'relight.png', png('white')); assert.equal(r.status, 200); assert.equal(r.json.character.media[1].role, 'extra'); assert.deepEqual(r.json.character.counts, { images: 2, audio: 0, videos: 0 });
    r = await up(b, slug, 'again.jpg', jpg('gray')); assert.equal(r.json.added, false); assert.equal(r.json.character.media.length, 2);
    const g = await fetch(`${b.base}/api/characters/${slug}/media/${f1}`); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'image/jpeg'); });

  await t.test('a voicesheet video gives a voice and a still; the video itself stays', async () => {
    r = await up(b, slug, 'vio_voicesheet.mp4', video('vs.mp4', 4)); assert.equal(r.status, 200, JSON.stringify(r.json)); const m = r.json.character.media, v = m.find((x) => x.kind === 'video');
    assert.deepEqual([v.role, v.audio, v.codec, v.w, v.h, Math.round(v.seconds)], ['voicesheet', true, 'h264', 640, 360, 4]); assert.ok(!v.deriveNote, v.deriveNote);
    const voice = m.find((x) => x.kind === 'audio'), still = m.find((x) => x.derived === v.file && x.kind === 'image'); assert.deepEqual([voice.role, voice.derived, /\.mp3$/.test(voice.file), voice.seconds > 3 && voice.seconds < 5], ['voice', v.file, true, true]); assert.deepEqual([still.role, still.w, still.h], ['face', 640, 360]);
    for (const x of [voice, still]) assert.ok(fs.statSync(path.join(chars, slug, 'media', x.file)).size > 500);
    assert.deepEqual(fs.readdirSync(path.join(chars, slug, 'media')).filter((n) => n.startsWith('.up-')), [], 'no upload leftovers'); });

  await t.test('a second video is a motion video; a black one that becomes the voicesheet gives no still and says so', async () => {
    r = await up(b, slug, 'basis.mp4', video('motion.mp4', 3, { sound: false })); assert.equal(r.status, 200, JSON.stringify(r.json)); const mv = r.json.character.media.find((x) => x.name === 'basis.mp4'); assert.equal(mv.role, 'motion');
    r = await up(b, slug, 'black.mp4', video('black.mp4', 3, { src: 'color=c=black:s=640x360:r=24' })); const bl = r.json.character.media.find((x) => x.name === 'black.mp4'); assert.equal(bl.role, 'motion', 'one voicesheet is there already');
    r = await b.api(`/api/characters/${slug}/media/${bl.file}/meta`, 'POST', { role: 'voicesheet' }); assert.equal(r.status, 200, JSON.stringify(r.json)); const now = r.json.media.find((x) => x.file === bl.file); assert.match(now.deriveNote, /black frame/); assert.ok(r.json.media.some((x) => x.derived === bl.file && x.kind === 'audio')); assert.ok(!r.json.media.some((x) => x.derived === bl.file && x.kind === 'image'));
    r = await b.api(`/api/characters/${slug}/media/${bl.file}`, 'DELETE'); assert.equal(r.status, 200); assert.ok(!r.json.media.some((x) => x.derived === bl.file || x.file === bl.file), 'what was taken from it goes with it'); });

  await t.test('what does not fit is refused with the measure and the limit, and leaves nothing behind', async () => {
    const before = fs.readdirSync(path.join(chars, slug, 'media')).length;
    r = await up(b, slug, 'long.mp4', video('long.mp4', 31, { sound: false, src: 'testsrc=size=320x320:rate=24' })); assert.equal(r.status, 400); assert.match(r.json.error, /2 to 30 s long; this one is 31\.0 s/);
    r = await up(b, slug, 'small.jpg', jpg('red', '200x200')); assert.equal(r.status, 400); assert.match(r.json.error, /200x200; it needs at least 300 px/);
    r = await up(b, slug, 'slow.mp4', video('slow.mp4', 3, { sound: false, src: 'testsrc=size=640x360:rate=12' })); assert.equal(r.status, 400); assert.match(r.json.error, /24 to 60 frames per second; this one has 12\.0/);
    r = await up(b, slug, 'long.wav', wav(31)); assert.equal(r.status, 400); assert.match(r.json.error, /up to 30 s; this one is 31\.0 s/);
    r = await up(b, slug, 'notes.txt', Buffer.from('hello hello hello')); assert.equal(r.status, 400); assert.match(r.json.error, /not a picture/);
    r = await up(b, slug, 'x.jpg', jpg('blue'), ''); assert.equal(r.status, 403, 'only the editor page adds a file');
    assert.equal((await up(b, '..', 'x.jpg', jpg('blue'))).status, 404); assert.equal((await b.api('/api/characters/no-such-one')).status, 404); assert.equal((await fetch(`${b.base}/api/characters/${slug}/media/..%2Fcharacter.json`)).status, 404);
    assert.equal(fs.readdirSync(path.join(chars, slug, 'media')).length, before); });

  await t.test('after a restart of the helper the character is there; rename, main picture, trash and Undo', async () => {
    const was = (await b.api(`/api/characters/${slug}`)).json; b.keepDrafts = true; await b.stop(); b = await startBridge({ S3DBE_CHARACTERS: chars, S3DBE_DRAFTS: b.drafts });
    const again = (await b.api(`/api/characters/${slug}`)).json; assert.equal(again.rev, was.rev); assert.equal(again.media.length, was.media.length);
    const other = again.media.find((x) => x.kind === 'image' && x.file !== again.main && !x.derived); r = await b.api(`/api/characters/${slug}`, 'POST', { name: 'Vio', main: other.file }); assert.equal(r.status, 200); assert.deepEqual([r.json.name, r.json.main, r.json.slug], ['Vio', other.file, slug]); assert.notEqual(r.json.rev, was.rev, 'a change is a new revision');
    assert.equal((await b.api(`/api/characters/${slug}`, 'POST', { main: 'nope.jpg' })).status, 400);
    r = await b.api(`/api/characters/${slug}/trash`, 'POST', {}); assert.equal(r.status, 200); assert.deepEqual((await b.api('/api/characters')).json.characters, []); assert.ok(fs.existsSync(path.join(chars, '_trash', r.json.trash, 'character.json')), 'deleting moves, it never removes');
    r = await b.api('/api/characters/restore', 'POST', { trash: r.json.trash }); assert.equal(r.status, 200); assert.equal((await b.api('/api/characters')).json.characters[0].name, 'Vio'); });
});


test('D132 the library never reaches git or the Windows package', { skip: PRIV }, () => {
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'); assert.match(gi, /^characters\/$/m);
  const pack = fs.readFileSync(path.join(ROOT, 'tools', 'pack-windows.mjs'), 'utf8'); assert.match(pack, /\^app\\\/\(drafts\|characters\|/, 'the tripwire names the folder');
  assert.equal(spawnSync('git', ['ls-files', 'characters'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(), '');
});
