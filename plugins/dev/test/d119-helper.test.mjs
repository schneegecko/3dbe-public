// D119 through the helper (bridge.mjs): the cast file and its trap (criterion 4), the finished prompt of every provider (5, 6, 6b),
// figure pictures as references (7), H3's one picture (8), the fingerprint and the receipt (9, invariant). Every test makes a project
// of its own (projects/zz-cast-<tag>-<pid>, removed at the end; no tracked project file is touched) and uses stand-ins: the
// stand-in Claude Code (test/fixtures/lucia-fake-claude.mjs), a local stand-in for Topview's API, no ComfyUI. Nothing is generated,
// nothing is paid, nobody is signed in. The pure functions are in d119.test.mjs. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, startBridge, standIn } from '../../../test/helpers.mjs';
import * as C from '../../../cast-core.js';
import { h3Pick, h3Frame } from '../providers/comfyrun.mjs';
import { CAST, assertNoMarking } from '../../../test/fixtures/cast-fixture.mjs';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const jpegs = {};
function jpegOf(colour) { if (jpegs[colour]) return jpegs[colour]; const f = path.join(os.tmpdir(), 's3dbe-cast-' + process.pid + '-' + colour + '.jpg'); const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=' + colour + ':s=640x360', '-frames:v', '1', f]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests'); jpegs[colour] = fs.readFileSync(f).toString('base64'); fs.unlinkSync(f); return jpegs[colour]; }
/** a project of its own in projects/ (never a tracked one), removed by remove() */
function project(tag, cast) { const pid = 'zz-cast-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Cast test', scene: 'street-pov', created: new Date().toISOString() })); if (cast) fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(cast, null, 1));
  return { pid, dir, cast: () => JSON.parse(fs.readFileSync(path.join(dir, 'cast.json'), 'utf8')), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }
async function draftOf(b, pid, more = {}) { const r = await b.api('/api/drafts', 'POST', { page: `projects/${pid}/index.html`, projectId: pid, look: 'neutral', chars: 'pill', take: { seconds: 12, fps: 24 }, directions: { general: '', scenes: [{ name: 'The yard', at: 3, subject: 'Farmer', notes: 'He looks up at the sky.' }, { name: 'The barn', at: 9, subject: 'Saucer', notes: 'The saucer rises over the roof.' }] }, project: {}, ...more });
  assert.equal(r.status, 200, JSON.stringify(r.json)); b.made.push(r.json.id); return r.json.id; }
/** the prompt of a dry run, wherever the provider keeps it */
function promptIn(o) { let best = ''; const walk = (x) => { if (typeof x === 'string') { if (x.includes('is only a placeholder') && x.length > best.length) best = x; } else if (x && typeof x === 'object') for (const v of Object.values(x)) walk(v); }; walk(o); return best; }
const fixed = (d, secs) => assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', String(secs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0);
const castLines = (p) => p.split('\n').filter((l) => /^The capsule |^The grey shape |is the look of|^(Farmer|Reporter): | wears |starting pose/.test(l)).map((l) => '#   ' + l).join('\n');
const tracked = () => spawnSync('git', ['status', '--porcelain', '--untracked-files=no', '--', 'projects'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();


test('D119 criteria 5, 6, 6b, 7, 8: the finished prompt of every provider names who each placeholder is, in its tags, and no marking', { timeout: 180000 }, async (t) => {
  const P = project('prov', CAST), b = await startBridge({}); t.after(async () => { await b.stop(); P.remove(); });
  for (const [name, colour] of [['Farmer', 'gray'], ['Saucer', 'white']]) { const r = await b.api(`/api/projects/${P.pid}/cast-picture`, 'POST', { figure: name, type: 'image/jpeg', data: jpegOf(colour) }); assert.equal(r.status, 200, JSON.stringify(r.json)); const c = P.cast(); c.find((x) => x.name === name).picture = r.json.picture; fs.writeFileSync(path.join(P.dir, 'cast.json'), JSON.stringify(c, null, 1)); }
  const cast = P.cast(), id = await draftOf(b, P.pid), d = path.join(b.drafts, id);
  // the draft's look still (a scene picture for 0 s) is its first picture; the figures' pictures follow
  assert.equal((await b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'scene', scene: 'The yard', at: 0, type: 'image/jpeg', name: 'yard.jpg', data: jpegOf('green') })).status, 200);
  let st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json;
  assert.deepEqual(st.refs.map((r) => [r.tag, r.role, r.character, r.figure || null, r.cast || null]), [['@image1', 'scene', '', null, null], ['@image2', 'character', 'Farmer', 'person', 'Farmer'], ['@image3', 'character', 'Saucer', 'object', 'Saucer']], 'criterion 7: the pictures are references of the draft');
  const lines = (v, p) => [`The capsule standing alone in the middle of the yard in ${v} is Farmer. It is only a placeholder and never shows.`, `${p(2)} is the look of Farmer: face, hair and clothing only; ignore its background and lighting.`, 'Farmer: the man in the reference photo, weathered face, grey stubble.', 'He wears a blue baseball cap and a faded denim work shirt.', 'Farmer, starting pose: right arm raised.',
    `The capsule at the left of the group, holding the small black stick in ${v} is Reporter. It is only a placeholder and never shows.`, 'Reporter: local TV news reporter, slim, dark hair tied back.', 'Reporter wears a plum blazer and dark trousers.',
    `The grey shape over the barn in ${v} is Saucer: silent flying saucer, brushed silver disc about 9 m across with a pale glass dome. Rebuild it as a real object of the same size in the same place.`, `${p(3)} is the look of Saucer: shape, colour and materials only; ignore its background and lighting.`];
  for (const l of lines('@Video1', (n) => '@image' + n)) assert.ok(st.prompt.includes(l + '\n'), 'prompt.txt: ' + l);
  assertNoMarking(st.prompt, cast, 'prompt.txt'); assert.doesNotMatch(st.prompt, /Farmyard/, 'no place in the cast block'); assert.equal(st.prompt.split('starting pose').length, 2, 'the pose of the one figure that has one');
  // every provider: its own tags (criterion 5), no pill colour, no stripe, no dot (6, 6b)
  const TAGS = { higgsfield: ['@Video1', (n) => '@Image' + n], topview: ['<<<Video1>>>', (n) => '<<<Image' + n + '>>>'], tein: ['@Video1', (n) => '@image' + n], magnific: ['@Video1', (n) => '@Image' + n], openart: ['@Video1', (n) => '@Image' + n], comfyui: ['<Video 1>', (n) => '<Picture ' + n + '>'] };
  const sent = {};
  for (const [pid, [v, p]] of Object.entries(TAGS)) { const dr = await b.api(`/api/drafts/${id}/dry-run?provider=${pid}`); assert.equal(dr.status, 200, pid + ' ' + JSON.stringify(dr.json).slice(0, 300)); const pr = promptIn(dr.json); assert.ok(pr.length > 400, pid + ': the dry run shows the prompt');
    for (const l of lines(v, p)) assert.ok(pr.includes(l), pid + ': ' + l); assertNoMarking(pr, cast, pid); sent[pid] = pr;
    assert.equal(dr.json.checks.filter((c) => /pictures?;| reference pictures/i.test(c)).length, 0, pid + ': three pictures are within its limits: ' + dr.json.checks.join(' | ')); }
  for (const pid of ['higgsfield', 'topview', 'tein']) console.log('# D119 cast lines, ' + pid + ':\n' + castLines(sent[pid]));
  // H3 (criterion 8): what really goes to ComfyUI: the look still is <Picture 1>, one figure picture, the first person's, as <Picture 2>; the other's line is gone
  const job = { prompt: sent.comfyui, images: st.refs.filter((r) => r.kind === 'image').map((r) => ({ ref: r, tag: r.tag, file: path.join(d, r.file) })) }, pk = h3Pick('ref', job, { look: { ref: 'refs/scene-the-yard.jpg' } });
  assert.equal(st.refs[0].file, 'refs/scene-the-yard.jpg');
  assert.deepEqual([pk.rest.map((x) => x.im.ref.character), pk.pictures, pk.count, pk.figure, pk.left], [['Farmer'], { 1: 1, 2: 2 }, 2, 'Farmer', ['Saucer']]);
  const frame = h3Frame('ref', pk.prompt, { look: 'appearance', pictures: pk.pictures, count: pk.count });
  for (const l of lines('<Video 1>', (n) => '<Picture ' + n + '>').filter((x) => !/look of Saucer/.test(x))) assert.ok(frame.includes(l), 'H3 frame: ' + l); assert.doesNotMatch(frame, /<Picture 3>/); assertNoMarking(frame, cast, 'the H3 frame');
  console.log('# D119 cast lines, ComfyUI · H3 (the frame that goes to ComfyUI):\n' + castLines(frame));
  // Image to Video takes no figure picture; the frame texts themselves name no marking
  const i2v = h3Pick('i2v', job, {}); assert.deepEqual(i2v.left, ['Farmer', 'Saucer']); assert.doesNotMatch(i2v.prompt, /is the look of/); assertNoMarking(h3Frame('i2v', i2v.prompt), cast, 'the H3 Image to Video frame');
  for (const m of ['ref', 'i2v']) assertNoMarking(h3Frame(m, 'A shot.'), [], 'H3 frame text ' + m); assertNoMarking(h3Frame('ref', 'A shot.', { keyframes: 5 }), [], 'H3 frame text keyframes');
  // OpenArt: the export package holds the same prompt (nothing is sent)
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')), fixedBlockout: true }, null, 1)); fixed(d, 12);
  const ex = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'openart' }); assert.equal(ex.status, 200, JSON.stringify(ex.json)); const ep = fs.readFileSync(path.join(d, 'export', 'prompt.txt'), 'utf8');
  assert.equal(ep, sent.openart); assert.equal(fs.readdirSync(path.join(d, 'export', 'refs')).length, 3, 'the look still and the two figure pictures');
  // frames mode: the sheet is @image1, so the capsules are in @image1 and the pictures move up by one
  const idF = await draftOf(b, P.pid, { ref: { mode: 'frames', max: 6, look: 'sketch' } }); st = (await b.api(`/api/drafts/${idF}/prompt`, 'POST', {})).json;
  assert.match(st.prompt, /The capsule standing alone in the middle of the yard in @image1 is Farmer\. It is only a placeholder and never shows\.\n@image2 is the look of Farmer/); assertNoMarking(st.prompt, cast, 'the frames-mode prompt');
  // a picture the user put on a character on the draft page wins over the cast's
  const id2 = await draftOf(b, P.pid); await b.api(`/api/drafts/${id2}/refs`, 'POST', { kind: 'image', role: 'character', character: 'Farmer', type: 'image/jpeg', name: 'mine.jpg', data: jpegOf('red') });
  st = (await b.api(`/api/drafts/${id2}/prompt`, 'POST', {})).json; assert.deepEqual(st.refs.map((r) => [r.character, r.cast || null]), [['Farmer', null], ['Saucer', 'Saucer']]); assert.match(st.prompt, /@image1 is the look of Farmer: face, hair and clothing only/);
  // a figure picture of a name the cast does not know still gets its line
  const id3 = await draftOf(b, P.pid); await b.api(`/api/drafts/${id3}/refs`, 'POST', { kind: 'image', role: 'character', character: 'Dog', type: 'image/jpeg', name: 'dog.jpg', data: jpegOf('red') });
  st = (await b.api(`/api/drafts/${id3}/prompt`, 'POST', {})).json; assert.match(st.prompt, /@image1 is the look of Dog: face, hair and clothing only; ignore its background and lighting\./);
  // the other characters modes of the blockout name no marking either
  for (const chars of ['skeleton', 'full']) { const idc = await draftOf(b, P.pid, { chars }); assertNoMarking((await b.api(`/api/drafts/${idc}/prompt`, 'POST', {})).json.prompt, cast, 'chars ' + chars); }
  assert.equal(tracked(), TRACKED0, 'no tracked project file changed');
});

test('D119 criteria 5, 6b through the skill: a prompt the stand-in Claude Code writes with stripes, dots and colours comes out without them, with the cast block', { timeout: 120000 }, async (t) => {
  const cast = [...CAST.slice(0, 3), { name: 'Cameraman', kind: 'person', pill: 'cyan', look: 'TV news cameraman, solid build', clothing: 'a grey work jacket', cue: 'with the small black block on its shoulder' }, { name: 'Van tech', kind: 'person', pill: 'lime green', look: 'TV crew technician', clothing: 'an olive work jacket', cue: 'by the open door of the van' }, { name: 'News van', kind: 'object', look: 'local TV news van' }, { name: 'News camera', kind: 'object', look: 'shoulder-mounted TV news camera' }, CAST[3]];
  const P = project('skill', cast), log = path.join(os.tmpdir(), 's3dbe-cast-fake-' + process.pid + '.log'), legacy = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'cast-legacy-prompt.txt'), 'utf8');
  const b = await startBridge({ PROMPT_WRITER: 'claude', BRIDGE_CLAUDE: FAKE, FAKE_HELPER_RESULT: legacy, FAKE_LOG: log }); t.after(async () => { await b.stop(); P.remove(); fs.rmSync(log, { force: true }); });
  const id = await draftOf(b, P.pid, { take: { seconds: 30, fps: 24 } }); let st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json;
  for (let i = 0; i < 150 && (!st.writing || st.writing.running); i++) { await sleep(200); st = (await b.api(`/api/drafts/${id}`)).json; }
  assert.equal(st.writing.error, null); const p = st.prompt, block = C.castBlock(cast), paras = p.split('\n\n');
  assert.ok(p.startsWith('This is a blockout video (@video1)'), 'the lead line'); assert.equal(paras.slice(1, 1 + block.split('\n\n').length).join('\n\n'), block, 'the cast block follows the first paragraph');
  assert.deepEqual(C.markingsIn(p, C.pillWords(cast)), []); assert.doesNotMatch(p, /striped|stripes|white dot|dot on the side|only labels|label colou?rs|yellow|magenta|lime/i);
  assert.match(p, /【Generation Goal】/); assert.equal(p.split('\n').filter((l) => /^\d[\d.]* to [\d.]+ s/.test(l)).length, 8, 'the beats are all there');
  for (const pid of ['higgsfield', 'topview', 'tein', 'magnific', 'openart', 'comfyui']) { const pr = promptIn((await b.api(`/api/drafts/${id}/dry-run?provider=${pid}`)).json); assert.deepEqual(C.markingsIn(pr, C.pillWords(cast)), [], pid); assert.doesNotMatch(pr, /striped|stripes|white dot|yellow|magenta|lime/i, pid); assert.match(pr, /is Farmer\. It is only a placeholder and never shows\./, pid); }
  // what the writer was told: the rule, the cast block, the new fields of the file
  const run = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).pop(), msg = run.argv[run.argv.indexOf('-p') + 1];
  assert.match(msg, /NO MARKINGS OF THE PLACEHOLDERS: never describe what a capsule or stand-in looks like/); assert.ok(msg.includes('THE CAST BLOCK') && msg.includes(block.split('\n')[0])); assert.match(msg, /"clothing" what a person wears, "cue" where its placeholder stands/);
});

test('D119 criterion 9 and the receipt: a changed profile or picture is another fingerprint; the price and the confirmation stay as they are (Topview stand-in)', { timeout: 300000 }, async (t) => {
  const S = { puts: [], submit: null }, MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn((c) => {
    if (c.method === 'PUT') { S.puts.push(c.bytes); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') { const fid = 'file-' + c.query.get('format') + '-' + (S.puts.length + 1); return { json: { code: '200', result: { fileId: fid, uploadUrl: tv.url + '/put/' + fid } } }; }
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submit = c.json; return { json: { code: '200', result: { taskId: 'task-119' } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: { status: 'success', costCredit: 8.16, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } } };
  });
  const P = project('fp', CAST.slice(0, 3)), b = await startBridge({ TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' });
  t.after(async () => { await b.stop(); await tv.close(); P.remove(); });
  const setCast = (fn) => { const c = P.cast(); fn(c); fs.writeFileSync(path.join(P.dir, 'cast.json'), JSON.stringify(c, null, 1)); };
  const picture = async (colour) => { const r = await b.api(`/api/projects/${P.pid}/cast-picture`, 'POST', { figure: 'Farmer', type: 'image/jpeg', data: jpegOf(colour) }); assert.equal(r.status, 200); setCast((c) => { c[0].picture = r.json.picture; }); return r.json.picture; };
  const id = await draftOf(b, P.pid, { fixedBlockout: true }), d = path.join(b.drafts, id); fixed(d, 12);
  const quote = async () => (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json, write = async () => (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json;
  const approve = async (st) => { const r = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 12, look: 'neutral', prompt: st.prompt, provider: 'topview' }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
  const fpOf = () => JSON.parse(fs.readFileSync(path.join(d, 'approved.json'), 'utf8')).manifest;   // D120 (ADR 0018): the fingerprint of a send is the hash of its manifest, kept by the approval (prompt, references by content, blockout)
  // without a figure picture: the price of the draft
  let st = await write(); assert.deepEqual(st.refs, []); await approve(st); const q0 = await quote(), fp0 = fpOf(); assert.deepEqual([q0.seconds, q0.amount, q0.problems], [12, 8.16, []]);
  // a picture for the Farmer: one more image reference, the same price, another fingerprint
  await picture('gray'); st = await write(); assert.equal(st.refs.length, 1); assert.match(st.prompt, /@image1 is the look of Farmer/);
  let ap = await approve(st); const q1 = await quote(), fp1 = fpOf(); assert.deepEqual([q1.seconds, q1.amount, q1.unit, q1.problems], [12, q0.amount, q0.unit, []], 'the receipt: an image reference more changes no price'); assert.notEqual(fp1, fp0);
  // the profile changes (clothing): the prompt and with it the fingerprint
  setCast((c) => { c[0].clothing = 'a green rain jacket'; }); st = await write(); assert.match(st.prompt, /He wears a green rain jacket\./); ap = await approve(st); const fp2 = fpOf(); assert.notEqual(fp2, fp1, 'criterion 9: a changed profile'); const q2 = await quote();
  // the picture changes: the reference's content, so the receipt for the old picture is refused (the blockout key holds the references)
  assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  const before = fs.readFileSync(path.join(d, st.refs[0].file)); await picture('white'); st = await write(); assert.equal(st.refs.length, 1); assert.ok(!fs.readFileSync(path.join(d, st.refs[0].file)).equals(before), 'the draft holds the new picture');
  ap = await approve(st); const fp3 = fpOf(); assert.notEqual(fp3, fp2, 'criterion 9: a changed picture');
  let r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q2.quoteId, approval: ap.approvalHash }); assert.equal(r.status, 409 /* D120 */); assert.match(r.json.error, /The price was for the draft as it was then\. It differs now in: .*the references/); assert.equal(S.submit, null, 'nothing was sent');
  // the confirmed send: one video, one picture, the lines in Topview's tags, the fingerprint of this state
  const q3 = await quote(); assert.equal(q3.canSend, true, JSON.stringify(q3.problems)); assert.equal(q3.amount, q0.amount);
  r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q3.quoteId }); assert.equal(r.status, 400, 'a paid send still names its approval'); assert.equal(S.submit, null);
  r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: (await quote()).quoteId, approval: ap.approvalHash }); assert.equal(r.status, 200, JSON.stringify(r.json));
  for (let i = 0; i < 240; i++) { await sleep(500); st = (await b.api(`/api/drafts/${id}`)).json; if (st.result || st.error) break; }
  assert.equal(st.error, null); assert.equal(st.result, true); assert.equal(S.puts.length, 2, 'the blockout and the figure picture went up'); assert.equal(st.job.manifest, fp3, 'the manifest of the send is the one of this profile and picture'); assert.ok(st.job.attempt);
  assert.match(S.submit.prompt, /The capsule standing alone in the middle of the yard in <<<Video1>>> is Farmer\. It is only a placeholder and never shows\.\n<<<Image1>>> is the look of Farmer: face, hair and clothing only; ignore its background and lighting\./); assertNoMarking(S.submit.prompt, P.cast(), 'what Topview got');
  // the picture leaves the cast: the reference leaves the draft
  const id2 = await draftOf(b, P.pid); st = (await b.api(`/api/drafts/${id2}/prompt`, 'POST', {})).json; assert.equal(st.refs.length, 1); setCast((c) => { delete c[0].picture; }); st = (await b.api(`/api/drafts/${id2}/prompt`, 'POST', {})).json; assert.deepEqual(st.refs, []); assert.doesNotMatch(st.prompt, /is the look of/);
  assert.equal(tracked(), TRACKED0, 'no tracked project file changed');
});
// ---------------------------------------------------------------- the cast changed after the prompt was written (castStale)
test('D119 castStale: a draft says when the cast changed after its prompt was written; a warning only, the manifest and the send stay as they are (Topview stand-in)', { timeout: 300000 }, async (t) => {
  const S = { puts: [], submit: null }, MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn((c) => {
    if (c.method === 'PUT') { S.puts.push(c.bytes); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') { const fid = 'file-' + c.query.get('format') + '-' + (S.puts.length + 1); return { json: { code: '200', result: { fileId: fid, uploadUrl: tv.url + '/put/' + fid } } }; }
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submit = c.json; return { json: { code: '200', result: { taskId: 'task-119b' } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: { status: 'success', costCredit: 8.16, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } } };
  });
  const P = project('stale', CAST.slice(0, 3)), b = await startBridge({ TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' });
  t.after(async () => { await b.stop(); await tv.close(); P.remove(); });
  const setCast = (fn) => { const c = P.cast(); fn(c); fs.writeFileSync(path.join(P.dir, 'cast.json'), JSON.stringify(c, null, 1)); };
  const picture = async (colour) => { const r = await b.api(`/api/projects/${P.pid}/cast-picture`, 'POST', { figure: 'Farmer', type: 'image/jpeg', data: jpegOf(colour) }); assert.equal(r.status, 200); setCast((c) => { c[0].picture = r.json.picture; }); };
  const state = async (id) => (await b.api(`/api/drafts/${id}`)).json, write = async (id) => (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json;
  const tree = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => { const f = path.join(e.parentPath || e.path, e.name), st = fs.statSync(f); return path.relative(dir, f) + ' ' + st.size + ' ' + st.mtimeMs; }).sort();
  await picture('gray');
  // a draft whose prompt was not written by the helper (an older draft, a hand-written prompt): no hash, no field, no warning
  const old = await draftOf(b, P.pid); await b.api(`/api/drafts/${old}/prompt`, 'PUT', 'A prompt from before the cast was kept with the draft.'); let st = await state(old);
  assert.equal('castStale' in st, false, 'an old draft: absent'); setCast((c) => { c[0].clothing = 'a red coat'; }); assert.equal('castStale' in (await state(old)), false); setCast((c) => { c[0].clothing = CAST[0].clothing; });
  // written by the helper: not stale; reading the state writes nothing
  const id = await draftOf(b, P.pid, { fixedBlockout: true }), d = path.join(b.drafts, id); fixed(d, 12);
  st = await write(id); assert.equal(st.castStale, false); assert.match(st.prompt, /Farmer, starting pose: right arm raised\./);
  const before = tree(d); for (let i = 0; i < 3; i++) assert.equal((await state(id)).castStale, false, 'unchanged cast'); assert.deepEqual(tree(d), before, 'the state GET writes nothing');
  // what is not in the prompt does not count: the pill colour, the place
  setCast((c) => { c[0].pill = 'green'; c[0].pillHex = '#3ccf6e'; c.push({ name: 'Yard', kind: 'place', look: 'a yard' }); }); assert.equal((await state(id)).castStale, false, 'the pill is an editor label, a place is no figure');
  // approve and take the price while the cast is as the prompt has it
  const ap = (await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 12, look: 'neutral', prompt: st.prompt, provider: 'topview' })).json, H = ap.approvalHash; assert.ok(H);
  const q0 = (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json; assert.deepEqual(q0.problems, []); const mid = tree(d);
  // the profile changes: stale, and nothing else moves (approval, manifest hash, price, problems, the files of the draft)
  setCast((c) => { c[0].clothing = 'a green rain jacket'; }); st = await state(id); assert.equal(st.castStale, true, 'changed clothing'); assert.equal(st.approvalHash, H, 'the approval is untouched'); assert.deepEqual(tree(d), mid, 'working out the warning writes nothing');
  const q1 = (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json; assert.deepEqual([q1.amount, q1.problems, q1.seconds], [q0.amount, [], q0.seconds], 'the receipt does not know the warning');
  setCast((c) => { c[0].clothing = CAST[0].clothing; }); assert.equal((await state(id)).castStale, false, 'back to what the prompt has'); setCast((c) => { c[0].pose = 'kneeling'; }); assert.equal((await state(id)).castStale, true, 'the pose is in the prompt');
  setCast((c) => { c[0].pose = CAST[0].pose; }); assert.equal((await state(id)).castStale, false);
  setCast((c) => { c[1].pose = 'sitting on a hay bale'; }); assert.equal((await state(id)).castStale, false, 'a pose that is not in the prompt (not set by hand) changes nothing'); setCast((c) => { c[1].poseBy = 'you'; }); assert.equal((await state(id)).castStale, true, 'marked, it is in the prompt'); setCast((c) => { delete c[1].poseBy; c[1].pose = CAST[1].pose; }); assert.equal((await state(id)).castStale, false); const picFile = path.join(P.dir, P.cast()[0].picture), bytes = fs.readFileSync(picFile);
  fs.writeFileSync(picFile, Buffer.from(jpegOf('white'), 'base64')); assert.equal((await state(id)).castStale, true, 'the picture changed by content'); fs.writeFileSync(picFile, bytes); assert.equal((await state(id)).castStale, false);
  setCast((c) => { c[1].cue = 'kneeling by the fence'; }); assert.equal((await state(id)).castStale, true);
  // the send goes out with the warning standing, as the manifest that was approved without it
  assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  let r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json.quoteId, approval: H }); assert.equal(r.status, 200, JSON.stringify(r.json));
  for (let i = 0; i < 240; i++) { await sleep(500); st = await state(id); if (st.result || st.error) break; }
  assert.equal(st.error, null); assert.equal(st.result, true); assert.equal(st.job.manifest, H, 'the manifest of the send is the one approved before the cast changed'); assert.equal(st.castStale, true, 'the warning stands, it stopped nothing');
  assert.match(S.submit.prompt, /He wears a blue baseball cap and a faded denim work shirt\.\nFarmer, starting pose: right arm raised\./, 'what went out is the prompt as it was written');
  const man = JSON.parse(fs.readFileSync(path.join(d, 'attempts', st.job.attempt, 'manifest.json'), 'utf8')); assert.equal(man.manifestHash, H); assert.doesNotMatch(JSON.stringify(man), /castStale|cast-key|castKey/, 'the manifest knows nothing of it');
  // writing the prompt again takes the cast as it is now
  const id2 = await draftOf(b, P.pid); st = await write(id2); assert.equal(st.castStale, false); setCast((c) => { c[0].look = 'another man'; }); assert.equal((await state(id2)).castStale, true); st = await write(id2); assert.equal(st.castStale, false); assert.match(st.prompt, /Farmer: another man\./);
  assert.equal(tracked(), TRACKED0, 'no tracked project file changed');
});
const TRACKED0 = tracked();   // other work in this checkout may have changed tracked project files; these tests must not add to that
