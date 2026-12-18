// D116 (backlog A, Christian 22.11.2026): the take window through a paid provider's path, with a local stand-in for Topview's
// API (no real call, no cost) and a 30-s stand-in blockout (testsrc, request.fixedBlockout). A1 window length of the video
// that goes up, A2 receipt, card and approved.json, A3 prompt, A4 fingerprint, A6 provider limits, A9 a change on the draft page
// changes price and fingerprint. A1 with a really rendered blockout is in bridge.test.mjs. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn } from '../../../test/helpers.mjs';
import { momentsOf } from '../../../takewin.mjs';

const dur = (f) => +String(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout).trim();
const frames = (f) => parseInt(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f]).stdout), 10);   // csv can end in a comma
function ssim(a, at, b, bt) { const r = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(at), '-i', a, '-ss', String(bt), '-i', b, '-frames:v', '1', '-lavfi', '[0:v]scale=432:240,format=gray[x];[1:v]scale=432:240,format=gray[y];[x][y]ssim', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /All:([\d.]+)/.exec(r.stderr || ''); if (!m) throw new Error('no SSIM: ' + String(r.stderr).slice(-300)); return +m[1]; }
const PROMPT = ['@Video1 is a coarse-blockout generation reference. Follow its camera exactly. @image1 is the rider.', '', 'Real, unedited 30-second footage in one take, no cuts.',
  'Dialogue, exact words: at 2.0 s Rider: "Go"; at 10.0 s Rider: "Left"; at 25.0 s Rider: "Home".', '', '0.0–6.0 s: the depot.', '6.0–14.0 s: the bridge.', '14.0–22.0 s: the market.', '22.0–30.0 s: the harbour.'].join('\n');

test('D116 A1 A2 A3 A4 A6 A9: a 12-s window from 7 s of a 30-s take through Topview (stand-in)', { timeout: 300000 }, async (t) => {
  const S = { puts: [], files: [], submit: null }, MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn((c) => {
    if (c.method === 'PUT') { S.puts.push(c.bytes); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') { const id = 'file-' + c.query.get('format') + '-' + (S.puts.length + 1); return { json: { code: '200', result: { fileId: id, uploadUrl: tv.url + '/put/' + id } } }; }
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submit = c.json; return { json: { code: '200', result: { taskId: 'task-116' } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: { status: 'success', costCredit: 8.16, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } } };
  });
  const b = await startBridge({ TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' });
  t.after(async () => { await b.stop(); await tv.close(); });
  const { id } = await makeDraft(b, { seconds: 30 }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', PROMPT);
  assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '30', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0);
  const quote = async () => (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json;
  const whole = await quote(); assert.deepEqual([whole.seconds, whole.amount, whole.window], [30, 20.4, null], 'without a window: the whole take, as before (A5)');

  // the window from the editor's band or the draft page (A8, A9): price and prompt follow it
  for (const bad of [{ start: 40, len: 5 }, { start: 3, len: 0.2 }, { start: 'x', len: 5 }]) { const r = await b.api(`/api/drafts/${id}/window`, 'PUT', bad); assert.equal(r.status, 400, JSON.stringify(bad)); }
  let st = (await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 })).json; assert.deepEqual(st.window, { start: 7, len: 10 }); const q10 = await quote(); assert.deepEqual([q10.seconds, q10.amount], [10, 6.8]);
  st = (await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 3 })).json; assert.match((await quote()).problems.join(' '), /the take must be 4 to 30 s for Seedance 2\.5 on Topview; this one is 3 s/, 'A6: the provider\'s limits on the window');
  st = (await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 })).json; assert.deepEqual(st.window, { start: 7, len: 12 });
  assert.deepEqual(st.windowPrompt.problems, []); assert.match(st.windowPrompt.text, /12-second footage/); assert.match(st.windowPrompt.text, /at 3\.0 s Rider: "Left"\./); assert.doesNotMatch(st.windowPrompt.text, /depot|"Go"|"Home"|harbour/);
  assert.match(st.windowPrompt.text, /\n0\.0–7\.0 s: the bridge\.\n7\.0–12\.0 s: the market\.$/);
  const q = await quote(); assert.deepEqual([q.seconds, q.amount, q.text, q.window, q.take], [12, 8.16, '8.16 credits', { start: 7, len: 12 }, 30], 'A2: the receipt is for the 12-s window');
  assert.deepEqual(q.problems, []); assert.equal(q.canSend, false, 'paid sending is still off'); assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  const q12 = await quote(); assert.equal(q12.canSend, true);

  // a price for another length is refused (A2): approve the 12-s window with the price of the 10-s one
  await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); const qOld = await quote(); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 });
  let ap = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: PROMPT, provider: 'topview', estimate: q12.amount, unit: q12.unit }); assert.equal(ap.status, 200, JSON.stringify(ap.json));
  let r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: qOld.quoteId, approval: ap.json.approvalHash }); assert.equal(r.status, 409 /* D120 */); assert.match(r.json.error, /The price was for the draft as it was then\. It differs now in: .*(the window|the length)/);
  assert.equal(S.submit, null, 'nothing was sent');

  // approved.json (A2, A3)
  const A = JSON.parse(fs.readFileSync(path.join(d, 'approved.json'), 'utf8'));
  assert.deepEqual([A.window, A.seconds, A.take, A.estimate, A.takePrompt, A.windowCut], [{ start: 7, len: 12 }, 12, 30, 8.16, PROMPT, { kept: 3, dropped: 4 }]); assert.equal(A.prompt, st.windowPrompt.text, 'the prompt shown on the page is the prompt approved');
  for (const x of momentsOf(A.prompt)) assert.ok(x >= 0 && x <= 12, 'A3: ' + x);

  // the send: the window goes up, 12.0 s from 7 s (A1), as a 12-s job (A2), with its fingerprint (A4)
  r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: (await quote()).quoteId, approval: ap.json.approvalHash }); assert.equal(r.status, 200, JSON.stringify(r.json));
  for (let i = 0; i < 240; i++) { await new Promise((ok) => setTimeout(ok, 500)); st = (await b.api(`/api/drafts/${id}`)).json; if (st.result || st.error) break; }
  assert.equal(st.error, null); assert.equal(st.result, true); assert.equal(S.submit.duration, 12, 'Topview is asked for 12 s'); assert.match(S.submit.prompt, /12-second footage/); assert.doesNotMatch(S.submit.prompt, /depot|harbour/);
  const win = path.join(d, 'blockout-window.mp4'), src = path.join(d, 'blockout-fixed.mp4'); assert.equal(frames(win), 288, 'A1: 12.0 s = 288 frames'); assert.ok(Math.abs(dur(win) - 12) <= 1 / 24, 'A1: ' + dur(win));
  assert.equal(S.puts[0], fs.statSync(win).size, 'the cut window is what went up');
  const s7 = ssim(win, 0, src, 7), s0 = ssim(win, 0, src, 0), sEnd = ssim(win, 11.958, src, 18.958); console.log(`# A1 SSIM first frame vs take at 7 s ${s7}, at 0 s ${s0}; last frame vs take at 18.958 s ${sEnd}`); assert.ok(s7 > 0.95 && s7 > s0 + 0.05 && sEnd > 0.95);
  { const M = JSON.parse(fs.readFileSync(path.join(d, 'attempts', st.job.attempt, 'manifest.json'), 'utf8'));   // D120 (ADR 0018): the manifest replaces the fingerprint
    assert.equal(st.job.manifest, M.manifestHash); assert.equal(st.approvalHash, M.manifestHash); assert.deepEqual(M.manifest.window, { start: 7, len: 12, first: 168, frames: 288 }, 'A4: the window is in the manifest the job was sent for'); }
  const card = (await b.api(`/api/drafts/${id}/card`)).json; assert.deepEqual([card.seconds, card.window], [12, { start: 7, len: 12 }], 'the Generations card names the window');
  // a draft with its video keeps its window (A4: no old result shown as the result of another window)
  r = await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 0, len: 12 }); assert.equal(r.status, 409);
});

// A1 with a really rendered blockout: test/bridge.test.mjs, "the export package" (its second export, so the suite renders no extra take).

test('D116 (coordinator, 22.11.): a paid draft whose blockout changed is sent again after a restart, an unchanged one follows its job (Topview stand-in)', { timeout: 300000 }, async (t) => {
  const S = { submits: 0 };
  const tv = await standIn((c) => {
    if (c.method === 'PUT') return { status: 200, json: {} };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') return { json: { code: '200', result: { fileId: 'f-' + Math.random(), uploadUrl: tv.url + '/put/x' } } };
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submits++; return { json: { code: '200', result: { taskId: 'task-' + S.submits } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: { status: 'processing' } } };   // never finishes: the job stays open
  });
  const drafts = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d116bk-'));   // one drafts folder for both helpers (the restarts)
  const env = { TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1', S3DBE_DRAFTS: drafts };
  let b = await startBridge(env); t.after(async () => { await b.stop(); await tv.close(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id } = await makeDraft(b, { seconds: 8, ref: false }), d = path.join(drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')), P = '@Video1 is a coarse-blockout generation reference. A courier at night.';
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  const blockout = (src) => assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', src + '=size=1280x720:rate=24', '-t', '8', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')]).status, 0);
  const send = async () => { await b.api('/api/sending', 'POST', { on: true }); { const a = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt: P, provider: 'topview' }); assert.equal(a.status, 200, JSON.stringify(a.json)); }
    const q = (await b.api(`/api/drafts/${id}/quote?provider=topview`)).json; assert.equal((await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q.quoteId, approval: (await b.api(`/api/drafts/${id}`)).json.approvalHash })).status, 200);
    for (let i = 0; i < 100; i++) { await new Promise((ok) => setTimeout(ok, 200)); const j = (await b.api(`/api/drafts/${id}`)).json.job; if (j && j.id) return j; } throw new Error('no job'); };
  const restart = async () => { b.keepDrafts = true; await b.stop(); b = await startBridge(env); };
  blockout('testsrc'); const j1 = await send(); assert.equal(S.submits, 1); assert.ok(j1.manifest && j1.attempt, 'job.json names the manifest it was sent for and its attempt (D120; the manifest holds what the blockout was made from)');
  await restart(); await send(); await new Promise((ok) => setTimeout(ok, 1500)); assert.equal(S.submits, 1, 'unchanged: the open job is followed, nothing paid twice');
  await restart(); blockout('testsrc2'); await send(); for (let i = 0; i < 100 && S.submits < 2; i++) await new Promise((ok) => setTimeout(ok, 200));
  assert.equal(S.submits, 2, 'the blockout changed: a new job'); const j3 = (await b.api(`/api/drafts/${id}`)).json.job; assert.equal(j3.id, 'task-2'); assert.notEqual(j3.manifest, j1.manifest);
});
