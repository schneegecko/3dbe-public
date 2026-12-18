// D136, delivery 2 of the character library (ADR 0020, docs/specs/spec-character-library.md AK9 to AK12): reference videos of a figure go out
// next to the blockout. The pure rules first, then the whole way through the helper against a stand-in for Tein: library, project,
// draft, prompt, limits, price, manifest, snapshot, request. Media are made here with ffmpeg. Nothing is sent to a real provider,
// nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, ORIGIN, startBridge, standIn } from '../../../test/helpers.mjs';
import * as C from '../../../cast-core.js';
import { providerOf, checkLimits, translateTags } from '../../../providers/index.mjs';
await (await import('../../../test/helpers.mjs')).loadDev();   // ADR 0021
import { genBodies, billedSeconds } from '../../../providers/tein.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d136-')), ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests: ' + String(r.stderr).slice(0, 200)); };
const media = (name, args) => { const f = path.join(TMP, name); if (!fs.existsSync(f)) ff(...args, f); return fs.readFileSync(f); };
const jpg = (colour) => media(`p-${colour}.jpg`, ['-f', 'lavfi', '-i', `color=c=${colour}:s=640x360`, '-frames:v', '1']);
const video = (name, secs, { sound = true, src = 'testsrc=size=640x360:rate=24' } = {}) => media(name, ['-f', 'lavfi', '-i', src, ...(sound ? ['-f', 'lavfi', '-i', 'sine=frequency=440'] : []), '-t', String(secs), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', ...(sound ? ['-c:a', 'aac'] : [])]);
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(100); } }
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// ---------------------------------------------------------------- the pure rules


test('D136 tags: every provider spells @Video2 in its own way, and @Video1 stays the blockout', () => {
  const p = '@Video1 is the blockout. @Video2 is a motion reference of Vio. @image1 the look.';
  assert.equal(translateTags(p, providerOf('higgsfield')), '@Video1 is the blockout. @Video2 is a motion reference of Vio. @Image1 the look.');
  assert.equal(translateTags(p, providerOf('magnific')), '@Video1 is the blockout. @Video2 is a motion reference of Vio. @Image1 the look.');
  assert.match(translateTags(p, providerOf('topview')), /<<<Video1>>> is the blockout\. <<<Video2>>> is a motion/);
  assert.equal(providerOf('tein').tags.video(), '@Video1'); assert.equal(providerOf('tein').tags.video(3), '@Video3');
});

const job = (over = {}) => ({ secs: 15, seconds: 15, blockSecs: 15, refSecs: 15, frames: false, prompt: 'x', video: { label: 'blockout.mp4' }, images: [], audios: [], refVideos: [], audioSecs: 0, ...over });
const rv = (secs, role = 'motion') => ({ label: 'refs/vio-' + role + '.mp4', seconds: secs, role, tag: '@Video2' });
test('D136 limits: a provider that takes only the blockout refuses; Tein keeps all videos together under 30 s, with the numbers; frames mode refuses', () => {
  for (const id of ['tein', 'higgsfield', 'magnific']) assert.deepEqual(checkLimits(providerOf(id), job({ refVideos: [rv(10.1)], refSecs: 25.1 })), [], id + ' takes a second video');
  for (const id of ['topview', 'comfyui']) assert.match(checkLimits(providerOf(id), job({ secs: 10, seconds: 10, blockSecs: 10, refVideos: [rv(5)], refSecs: 15 })).join(' | '), /takes only the blockout as video/, id);
  const over = checkLimits(providerOf('tein'), job({ refVideos: [rv(10.1), rv(5)], refSecs: 30.1 })); assert.equal(over.length, 1, over.join(' | ')); assert.match(over[0], /under 30 s/); assert.match(over[0], /15\.0 s/); assert.match(over[0], /15\.1 s/);
  assert.match(checkLimits(providerOf('tein'), job({ refVideos: [rv(15)], refSecs: 30 }))[0], /under 30 s/, 'exactly 30 s is not under 30 s');
  assert.deepEqual(checkLimits(providerOf('higgsfield'), job({ refVideos: [rv(14), rv(14)], refSecs: 43 })), [], 'no sum is named for Higgsfield; the blockout alone is checked against its 30 s');
  assert.match(checkLimits(providerOf('higgsfield'), job({ refVideos: Array.from({ length: 10 }, () => rv(2)), refSecs: 35 }))[0], /up to 10 videos.*blockout/);
  assert.match(checkLimits(providerOf('tein'), job({ frames: true, video: null, blockSecs: 0, refVideos: [rv(5)], refSecs: 5 })).join(' | '), /frames sheet/);
  assert.deepEqual(checkLimits(providerOf('tein'), job()), [], 'a draft without reference videos is checked as before');
});


// ---------------------------------------------------------------- through the helper
const up = async (b, slug, name, buf) => { const r = await fetch(`${b.base}/api/characters/${slug}/media?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, json: await r.json() }; };
function project(tag, cast) { const pid = 'zz-vid-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Reference video test', scene: 'street-pov', created: new Date().toISOString() })); fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(cast, null, 1));
  return { pid, dir, cast: () => JSON.parse(fs.readFileSync(path.join(dir, 'cast.json'), 'utf8')), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }

test('D136 a figure\'s videos: from the library into the project, into a draft by a click, into prompt, price, manifest and the request, the blockout first', { timeout: 300000 }, async (t) => {
  const S = { gen: null, ups: [] }, tn = await standIn((c) => {
    if (c.method === 'PUT') return { status: 200, json: {} };
    if (c.path === '/v1/uploads') { S.ups.push(c.headers['x-filename']); return { json: { url: tn.url + '/up/' + c.headers['x-filename'] } }; }
    if (c.path === '/v1/generate') { S.gen = c.json; return { status: 202, json: { id: 'tein-1', created_at: 'now' } }; }
    if (c.path.startsWith('/v1/jobs/')) return { json: { status: 'running' } };
    if (c.path === '/v1/jobs') return { json: { data: [] } };
  });
  const chars = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-chars-')), P = project('flow', [{ name: 'Vio', kind: 'person', look: 'young woman, long white hair', cue: 'standing by the jet' }]);
  const b = await startBridge({ S3DBE_CHARACTERS: chars, TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }); await b.api('/api/sending', 'POST', { on: true });
  t.after(async () => { await b.stop(); await tn.close(); P.remove(); fs.rmSync(chars, { recursive: true, force: true }); });

  // library -> project
  const slug = (await b.api('/api/characters', 'POST', { name: 'Vio', look: 'young woman, long white hair', clothing: 'white sports top' })).json.slug;
  for (const [n, buf] of [['sheet.jpg', jpg('gray')], ['voicesheet.mp4', video('vs.mp4', 4)], ['basis.mp4', video('motion.mp4', 3, { sound: false })], ['long.mp4', video('long.mp4', 20, { sound: false, src: 'testsrc2=size=640x360:rate=24' })]]) assert.equal((await up(b, slug, n, buf)).status, 200, n);
  let r = await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug }); assert.equal(r.status, 200, JSON.stringify(r.json)); const got = r.json;
  assert.equal(got.videos.length, 3); for (const v of got.videos) { assert.match(v.file, /^cast-media\/vio-(voicesheet|motion)-[0-9a-f]{8}\.mp4$/); assert.ok(fs.existsSync(path.join(P.dir, v.file)), v.file + ' is a copy in the project'); assert.ok(v.seconds > 2 && v.seconds < 21); }
  assert.deepEqual(got.videos.map((v) => v.role).sort(), ['motion', 'motion', 'voicesheet']);
  const VS = got.videos.find((v) => v.role === 'voicesheet'), MO = got.videos.find((v) => v.role === 'motion' && v.seconds < 5), LONG = got.videos.find((v) => v.seconds > 15);
  const fig = { was: 'Vio', name: 'Vio', kind: 'person', look: got.look, clothing: got.clothing, cue: 'standing by the jet', picture: got.picture, extras: got.extras, voice: got.voice, voiceSecs: got.voiceSecs, library: got.library, videos: got.videos };
  assert.equal((await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ ...fig, videos: [{ file: 'cast-media/vio-motion-00000000.mp4', role: 'motion', seconds: 3 }] }])).status, 400, 'a video that is not in the project is refused');
  r = await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [fig]); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(P.cast()[0].videos.length, 3);
  { const g = await fetch(`${b.base}/api/projects/${P.pid}/cast-media/${MO.file.split('/')[1]}`); assert.equal(g.status, 200); assert.equal(g.headers.get('content-type'), 'video/mp4'); await g.arrayBuffer(); }

  // a draft with a fixed stand-in blockout of 12 s: no video goes with it until one is added
  r = await b.api('/api/drafts', 'POST', { page: `projects/${P.pid}/index.html`, projectId: P.pid, look: 'neutral', chars: 'pill', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The field', at: 3, subject: 'Vio', notes: 'She walks to the jet.' }] }, project: {} });
  assert.equal(r.status, 200, JSON.stringify(r.json)); const id = r.json.id, d = path.join(b.drafts, id); b.made.push(id);
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...readJ(path.join(d, 'request.json')), fixedBlockout: true }, null, 1)); ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '12', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4'));
  let st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json; const p0 = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8');
  assert.ok(!st.refs.some((x) => x.kind === 'video'), 'no video goes along by itself'); assert.ok(!/@Video[2-9]/.test(p0));
  const quote = async (prov = 'tein') => (await b.api(`/api/drafts/${id}/quote?provider=${prov}`)).json, dry = async (prov) => (await b.api(`/api/drafts/${id}/dry-run?provider=${prov}`)).json;
  const q0 = await quote(); assert.deepEqual(q0.problems, []); assert.equal(q0.billedSeconds, 24); assert.ok(!q0.videos || !q0.videos.length);
  { const o = (await dry('tein')).videoOffers; assert.deepEqual(o.map((x) => [x.character, x.role, x.added, x.can]).sort(), [['Vio', 'motion', false, false], ['Vio', 'motion', false, true], ['Vio', 'voicesheet', false, true]].sort(), 'the 20 s video does not fit next to the 12 s blockout on Tein'); assert.match(o.find((x) => !x.can).why, /12\.0 s of 30 s used; this video is 20\.\d s/);
    assert.ok((await dry('higgsfield')).videoOffers.every((x) => x.can)); const tv = (await dry('topview')).videoOffers; assert.ok(tv.every((x) => !x.can)); assert.match(tv[0].why, /takes only the blockout as video/); }

  // add by a click: a copy in the draft, a tag after the blockout, its line in the prompt
  const add = (file, character = 'Vio') => b.api(`/api/drafts/${id}/refs/video`, 'POST', { character, file });
  assert.equal((await add('cast-media/vio-motion-00000000.mp4')).status, 400); assert.equal((await add(MO.file, 'Nobody')).status, 400); assert.equal((await b.api(`/api/drafts/${id}/refs/video`, 'POST', { character: 'Vio', file: MO.file }, { origin: '' })).status, 403);
  r = await add(MO.file); assert.equal(r.status, 200, JSON.stringify(r.json)); st = r.json; let vids = st.refs.filter((x) => x.kind === 'video');
  assert.deepEqual(vids.map((x) => [x.tag, x.role, x.character, x.from, x.type]), [['@Video2', 'motion', 'Vio', MO.file, 'video/mp4']]); assert.match(vids[0].file, /^refs\/vio-motion[\w-]*\.mp4$/); assert.ok(fs.readFileSync(path.join(d, vids[0].file)).equals(fs.readFileSync(path.join(P.dir, MO.file))));
  assert.equal(st.refs[st.refs.length - 1].kind, 'video', 'videos come after pictures and sound');
  assert.equal(fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), C.withVideoLines(p0, [{ tag: '@Video2', line: C.videoLine('@Video2', 'Vio', 'motion') }]));
  assert.equal((await add(MO.file)).json.refs.filter((x) => x.kind === 'video').length, 1, 'the same video is not added twice');
  r = await add(VS.file); st = r.json; vids = st.refs.filter((x) => x.kind === 'video'); assert.deepEqual(vids.map((x) => [x.tag, x.role]), [['@Video2', 'motion'], ['@Video3', 'voicesheet']]);
  const p2 = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'); assert.match(p2, /@Video2 is a motion reference of Vio/); assert.match(p2, /@Video3 is a speaking reference of Vio/);
  assert.equal((await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).status, 200); assert.equal(fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), p2, 'the prompt writer writes the same lines');
  assert.deepEqual((await b.api(`/api/drafts/${id}`)).json.refs.filter((x) => x.kind === 'video').map((x) => x.tag), ['@Video2', '@Video3'], 'writing the prompt leaves the videos alone');

  // the request of each provider: the blockout is the first video
  { const t1 = await dry('tein'); assert.equal(t1.rest.body.reference_video.length, 3); assert.match(t1.rest.body.reference_video[0], /blockout/); assert.match(t1.rest.body.reference_video[1], /vio-motion/); assert.match(t1.rest.body.reference_video[2], /vio-voicesheet/);
    assert.deepEqual(t1.rest.body.reference_roles, { '@Video1': 'blockout_coarse', '@Video2': 'motion' }); assert.equal(t1.mcp.arguments.videos.length, 3); assert.match(t1.mcp.arguments.videos[0], /blockout/); assert.deepEqual(t1.checks.filter((x) => x !== 'references: ok'), []);
    assert.deepEqual(t1.tags.filter((x) => /video/i.test(x.tag)).map((x) => x.tag.toLowerCase()), ['@video1', '@video2', '@video3']); assert.deepEqual(t1.videoOffers.filter((x) => x.added).map((x) => x.role).sort(), ['motion', 'voicesheet']);
    assert.match(t1.videoOffers.find((x) => !x.added).why, /19\.\d s of 30 s used; this video is 20\.\d s/);
    const h = (await dry('higgsfield')).mcp.arguments.params.medias.filter((m) => m.role === 'video_references'); assert.equal(h.length, 3); assert.match(h[0].value, /blockout/); assert.match(h[1].value, /vio-motion/);
    const m = (await dry('magnific')).mcp.arguments.references.filter((x) => x.type === 'video'); assert.equal(m.length, 3); assert.match(m[0].url, /blockout/); assert.match(m[2].url, /vio-voicesheet/);
    for (const prov of ['topview', 'comfyui']) assert.match((await dry(prov)).checks.join(' | '), /takes only the blockout as video/, prov); }

  // the price: measured seconds of every video, each video with what it adds
  const q1 = await quote(); assert.deepEqual(q1.problems, []); const secs = vids.reduce((a, x) => a + x.seconds, 0); assert.ok(secs > 6.9 && secs < 7.3, String(secs));
  assert.equal(q1.billedSeconds, billedSeconds(12 + secs, 12, false)); assert.ok(q1.amount > q0.amount); assert.notEqual(q1.manifestHash, q0.manifestHash);
  assert.deepEqual(q1.videos.map((x) => [x.tag, x.role, x.character]), [['@Video2', 'motion', 'Vio'], ['@Video3', 'voicesheet', 'Vio']]); for (const x of q1.videos) { assert.ok(x.adds > 0, JSON.stringify(x)); assert.ok(x.seconds > 2); }
  assert.ok(Math.abs(q1.videos.reduce((a, x) => a + x.adds, 0) - (q1.amount - q0.amount)) < 0.03, 'on Tein the surcharges add up to the difference');
  { const mq = await quote('magnific'); assert.equal(mq.amount, 120 * (12 + Math.round(12 + secs)), 'Magnific: 120 credits per second of the take and of every video that goes up'); assert.ok(mq.videos.every((x) => x.adds > 0)); }
  { const hq = await quote('higgsfield'); assert.ok(hq.videos.every((x) => x.adds == null)); assert.match(hq.videoNote, /after the upload/); }
  // a length in refs.json is never believed
  { const L = readJ(path.join(d, 'refs.json')); for (const x of L) if (x.kind === 'video') x.seconds = 0.5; fs.writeFileSync(path.join(d, 'refs.json'), JSON.stringify(L, null, 1)); const qx = await quote(); assert.equal(qx.billedSeconds, q1.billedSeconds); assert.equal(qx.manifestHash, q1.manifestHash); }
  // a video nobody mentions, a tag without a video
  await b.api(`/api/drafts/${id}/prompt`, 'PUT', C.dropVideoLine(p2, C.videoLine('@Video3', 'Vio', 'voicesheet'))); assert.match((await quote()).problems.join(' | '), /does not name @Video3/);
  await b.api(`/api/drafts/${id}/prompt`, 'PUT', p2 + '\n@Video4 shows the jet.'); assert.match((await quote()).problems.join(' | '), /names @Video4, but this draft has no such reference video/);
  await b.api(`/api/drafts/${id}/prompt`, 'PUT', p2);

  // the send: a video that changed after the price is not sent; then the real request
  const approve = async () => { const a = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 12, look: 'neutral', prompt: p2, provider: 'tein', plan: 'Starter' }); assert.equal(a.status, 200, JSON.stringify(a.json)); return a.json; };
  const sendIt = async (q) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval: (await b.api(`/api/drafts/${id}`)).json.approvalHash });
  { await approve(); const q = await quote(), f = path.join(d, vids[0].file), keep = fs.readFileSync(f); fs.writeFileSync(f, video('other.mp4', 3, { sound: false, src: 'testsrc2=size=640x360:rate=24' }));
    const s = await sendIt(q); await sleep(500); assert.equal(s.status, 409, JSON.stringify(s.json)); assert.match(s.json.error, /references/); assert.equal(S.gen, null, 'nothing reached Tein'); fs.writeFileSync(f, keep); }
  await approve(); const q2 = await quote(); assert.deepEqual(q2.problems, []); assert.equal(q2.canSend, true, JSON.stringify(q2).slice(0, 400)); r = await sendIt(q2); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.gen);
  assert.equal(S.gen.reference_video.length, 3); assert.match(S.gen.reference_video[0], new RegExp('/up/blockout-' + id + '\\.mp4$')); assert.match(S.gen.reference_video[1], /\/up\/vio-motion[\w-]*\.mp4$/); assert.match(S.gen.reference_video[2], /\/up\/vio-voicesheet[\w-]*\.mp4$/);
  assert.deepEqual(S.gen.reference_roles, { '@Video1': 'blockout_coarse', '@Video2': 'motion' }); assert.equal(S.gen.prompt, p2);
  { const att = fs.readdirSync(path.join(d, 'attempts')).sort().pop(), man = readJ(path.join(d, 'attempts', att, 'manifest.json')); assert.equal(man.manifestHash, q2.manifestHash);
    assert.deepEqual(man.uploads.filter((x) => /video/.test(x.role)).map((x) => [x.role, x.tag.toLowerCase()]), [['video', '@video1'], ['refvideo', '@video2'], ['refvideo', '@video3']]);
    const mv = man.manifest.refs.filter((x) => x.kind === 'video'); assert.equal(mv.length, 2); for (const x of mv) { assert.match(x.sha256, /^[0-9a-f]{64}$/); assert.ok(x.seconds > 2); }
    assert.ok(Math.abs(man.manifest.refSecs - (12 + mv.reduce((a, x) => a + x.seconds, 0))) < 0.002, 'what is priced is what is in the manifest: the blockout plus every reference video, measured'); }
});

test('D136 removing a video: its line leaves the prompt, the next video moves up, and a draft without videos is what it was', { timeout: 180000 }, async (t) => {
  const chars = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-chars-')), P = project('rm', [{ name: 'Vio', kind: 'person', look: 'young woman', cue: 'by the jet' }]);
  const b = await startBridge({ S3DBE_CHARACTERS: chars }); t.after(async () => { await b.stop(); P.remove(); fs.rmSync(chars, { recursive: true, force: true }); });
  const slug = (await b.api('/api/characters', 'POST', { name: 'Vio', look: 'young woman' })).json.slug;
  for (const [n, buf] of [['voicesheet.mp4', video('vs.mp4', 4)], ['basis.mp4', video('motion.mp4', 3, { sound: false })]]) assert.equal((await up(b, slug, n, buf)).status, 200, n);
  const got = (await b.api(`/api/projects/${P.pid}/cast-library`, 'POST', { slug })).json, VS = got.videos.find((v) => v.role === 'voicesheet'), MO = got.videos.find((v) => v.role === 'motion');
  assert.equal((await b.api(`/api/projects/${P.pid}/cast.json`, 'PUT', [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'young woman', cue: 'by the jet', picture: got.picture, extras: got.extras, voice: got.voice, voiceSecs: got.voiceSecs, library: got.library, videos: got.videos }])).status, 200);
  let r = await b.api('/api/drafts', 'POST', { page: `projects/${P.pid}/index.html`, projectId: P.pid, look: 'neutral', chars: 'pill', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The field', at: 3, subject: 'Vio', notes: 'She walks.' }] }, project: {} }); const id = r.json.id, d = path.join(b.drafts, id); b.made.push(id);
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...readJ(path.join(d, 'request.json')), fixedBlockout: true }, null, 1)); ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '12', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4'));
  await b.api(`/api/drafts/${id}/prompt`, 'POST', {}); const p0 = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), h0 = (await b.api(`/api/drafts/${id}/quote?provider=tein`)).json.manifestHash;
  for (const v of [MO, VS]) assert.equal((await b.api(`/api/drafts/${id}/refs/video`, 'POST', { character: 'Vio', file: v.file })).status, 200);
  let st = (await b.api(`/api/drafts/${id}`)).json; const mo = st.refs.find((x) => x.role === 'motion' && x.kind === 'video'), vs = st.refs.find((x) => x.role === 'voicesheet');
  r = await b.api(`/api/drafts/${id}/refs/${path.basename(mo.file)}`, 'DELETE'); assert.equal(r.status, 200); assert.deepEqual(r.json.refs.filter((x) => x.kind === 'video').map((x) => [x.tag, x.role]), [['@Video2', 'voicesheet']]);
  const p1 = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'); assert.ok(!/motion reference/.test(p1) && !/@Video3/.test(p1) && !/removed reference/.test(p1), p1.slice(0, 600)); assert.match(p1, /@Video2 is a speaking reference of Vio/);
  assert.deepEqual((await b.api(`/api/drafts/${id}/quote?provider=tein`)).json.problems, []);
  // Undo puts it back, with its line
  r = await b.api(`/api/drafts/${id}/refs/${path.basename(mo.file)}/restore`, 'POST', {}); assert.equal(r.status, 200); assert.equal(r.json.refs.filter((x) => x.kind === 'video').length, 2); assert.deepEqual((await b.api(`/api/drafts/${id}/quote?provider=tein`)).json.problems, [], 'the prompt names both again');
  // an edited line is not thrown away silently
  st = (await b.api(`/api/drafts/${id}`)).json; const tagVs = st.refs.find((x) => x.role === 'voicesheet').tag, pe = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8').replace(tagVs + ' is a speaking reference of Vio', tagVs + ' is how Vio talks');
  await b.api(`/api/drafts/${id}/prompt`, 'PUT', pe); await b.api(`/api/drafts/${id}/refs/${path.basename(vs.file)}`, 'DELETE'); assert.match(fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), /\(removed reference vio-voicesheet[\w-]*\.mp4\) is how Vio talks/);
  // without videos: the prompt and the manifest of before
  await b.api(`/api/drafts/${id}/refs/${path.basename(mo.file)}`, 'DELETE'); await b.api(`/api/drafts/${id}/prompt`, 'POST', {});
  assert.equal(fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), p0); assert.equal((await b.api(`/api/drafts/${id}/quote?provider=tein`)).json.manifestHash, h0, 'no reference video: the manifest is byte for byte what it was');  // second-model review, round 1: a lowercase tag follows its video (F5); a tag edited in refs.json counts for nothing (F4); no export package for a provider that takes only the blockout (F6)
  for (const v of [MO, VS]) assert.equal((await b.api(`/api/drafts/${id}/refs/video`, 'POST', { character: 'Vio', file: v.file })).status, 200);
  st = (await b.api(`/api/drafts/${id}`)).json; const mo2 = st.refs.find((x) => x.kind === 'video' && x.role === 'motion'), pl = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8').replace(C.videoLine('@Video2', 'Vio', 'motion'), 'Use @video2 for how Vio moves.'); assert.match(pl, /Use @video2 for how Vio moves\./);
  await b.api(`/api/drafts/${id}/prompt`, 'PUT', pl); r = await b.api(`/api/drafts/${id}/refs/${path.basename(mo2.file)}`, 'DELETE'); assert.equal(r.status, 200);
  { const pn = fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'); assert.match(pn, /Use \(removed reference vio-motion[\w-]*\.mp4\) for how Vio moves\./, 'the sentence about the removed video does not point at the next one'); assert.match(pn, /@Video2 is a speaking reference of Vio/); }
  { const L = readJ(path.join(d, 'refs.json')); L.find((x) => x.kind === 'video').tag = '@Video7'; fs.writeFileSync(path.join(d, 'refs.json'), JSON.stringify(L, null, 1)); const dr = (await b.api(`/api/drafts/${id}/dry-run?provider=tein`)).json;
    assert.match(dr.checks.join(' | '), /removed reference|references: ok/); assert.ok(!/@Video7/.test(JSON.stringify(dr.rest.body.reference_roles || {}))); assert.match((await b.api(`/api/drafts/${id}/quote?provider=tein`)).json.problems.join(' | ') || 'none', /^none$|removed/); }
  { const ex = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); assert.equal(ex.status, 400, JSON.stringify(ex.json).slice(0, 300)); assert.match(ex.json.error, /takes only the blockout as video.*Nothing was exported/); }
});
