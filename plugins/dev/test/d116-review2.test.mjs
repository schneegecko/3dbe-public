// D116, second-model review round 2 (Codex, 22.11.2026, docs/reviews/v0.3.0-codex.md "Round 2"): A1 to A6 (money path) and B1 to B6.
// One test per item, written red first. Stand-ins only (Topview and Tein API), fixed stand-in blockouts, drafts in temporary folders,
// nothing paid, no GPU, no Claude Code run, no ComfyUI. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn, ORIGIN } from '../../../test/helpers.mjs';
import { rebasePrompt, checkWindowText, normWindow, parseFrameCount } from '../../../takewin.mjs';
import { renderInputs, renderPageOf } from '../../../renderdeps.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const journals = (d) => { let n = []; try { n = fs.readdirSync(path.join(d, 'attempts')).sort(); } catch (e) {} return n.map((a) => { try { return JSON.parse(fs.readFileSync(path.join(d, 'attempts', a, 'journal.json'), 'utf8')); } catch (e) { return null; } }).filter(Boolean); };   // D120
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d116r2-' + n + '-'));
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night.';
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(100); } }

/** a Topview stand-in. S.status: success | processing | failed; S.holdPut / S.holdSubmit keep an upload or the paid call open until S.release() */
async function topview(t) { const S = { submits: [], puts: 0, status: 'success', holdPut: false, holdSubmit: false, waiting: [] };
  S.release = () => { S.holdPut = S.holdSubmit = false; for (const w of S.waiting.splice(0)) w(); };
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn(async (c) => {
    if (c.method === 'PUT') { S.puts++; if (S.holdPut) await new Promise((ok) => S.waiting.push(ok)); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') return { json: { code: '200', result: { fileId: 'f-' + crypto.randomBytes(3).toString('hex'), uploadUrl: tv.url + '/put/x' } } };
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submits.push(c.json); if (S.holdSubmit) await new Promise((ok) => S.waiting.push(ok)); return { json: { code: '200', result: { taskId: 'task-' + S.submits.length } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') return { json: { code: '200', result: S.status === 'success' ? { status: 'success', costCredit: 6.8, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } : { status: S.status } } };
  });
  t.after(() => { S.release(); return tv.close(); }); S.env = { TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }
/** a Tein REST stand-in: counts /v1/generate, jobs stay "running" */
async function tein(t) { const S = { generates: [] };
  const tn = await standIn((c) => { if (c.path === '/v1/generate') { S.generates.push(c.json); return { status: 202, json: { id: 'tein-' + S.generates.length, created_at: 'now' } }; } if (c.path.startsWith('/v1/jobs/')) return { status: 200, json: { status: 'running' } }; return { status: 404, json: {} }; });
  t.after(() => tn.close()); S.env = { TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }
async function fixedDraft(b, { seconds = 30, src = 'testsrc', fixedSecs = seconds, rate = 24, ref = false, prompt = P } = {}) { const { id } = await makeDraft(b, { seconds, ref }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', prompt);
  ff('-f', 'lavfi', '-i', `${src}=size=1280x720:rate=${rate}`, '-t', String(fixedSecs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
const quote = async (b, id, prov = 'topview', more = '') => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${more}`)).json;
/** approve and return the approval's hash, which a paid send has to name */
async function approve(b, id, more = {}) { const r = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: P, provider: 'topview', ...more }); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.ok(r.json.approvalHash, 'the state names the approval'); return r.json.approvalHash; }
const sendIt = (b, id, q, approval, more = {}) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q.quoteId, approval, ...more });
const stateOf = async (b, id) => (await b.api(`/api/drafts/${id}`)).json;
const settled = (b, id) => until(async () => { const s = await stateOf(b, id); return !s.sending && (s.result || s.error) ? s : null; });
/** a request whose body arrives in two parts; finish() sends the rest */
function slowPut(b, p, bodyText, cut = 8) { let finish; const done = new Promise((ok) => { const u = new URL(b.base + p), r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json', 'content-length': Buffer.byteLength(bodyText) } }, (res) => { let s = ''; res.on('data', (c) => (s += c)); res.on('end', () => ok({ status: res.statusCode, body: s })); });
  r.write(bodyText.slice(0, cut)); finish = () => r.end(bodyText.slice(cut)); }); return { done, finish: () => { finish(); return done; } }; }

// ---------------------------------------------------------------- A1: receipt and approval bound to exactly what is sent
test('R2-A1: a paid send names its approval; a replaced blockout, another tab\'s approval, a changed take length or a late request change are refused before anything goes out', { timeout: 180000 }, async (t) => {
  const S = await topview(t), T = await tein(t), b = await startBridge({ ...S.env, ...T.env }); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  // (a) the fixed file is replaced after the price was shown
  { const { id, d } = await fixedDraft(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); const h = await approve(b, id), q = await quote(b, id);
    ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24', '-t', '30', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4'));
    const r = await sendIt(b, id, q, h); assert.equal(r.status, 409 /* D120: receipt, approval and the manifest on disk must carry one hash */, JSON.stringify(r.json)); assert.match(r.json.error, /differs now in: the blockout/); }
  // (b) another tab approves another prompt at the same window, plan and revision
  { const { id } = await fixedDraft(b, { seconds: 8 }); const hA = await approve(b, id, { seconds: 8 }), q = await quote(b, id), hB = await approve(b, id, { seconds: 8, prompt: P + ' In the rain.' }); assert.notEqual(hA, hB);
    let r = await sendIt(b, id, q, hA); assert.equal(r.status, 409); assert.match(r.json.error, /differs now in: the prompt/);   // D120: the receipt was for prompt A (D120-1 sends it with B's hash)
    r = await sendIt(b, id, await quote(b, id), undefined); assert.equal(r.status, 400); assert.match(r.json.error, /approval/, 'a paid send without the approval\'s name is refused'); }
  // (c) the take length changes by 0.4 ms after the quote (Tein bills the reference length in tenths, rounded up)
  { const r0 = await b.api('/api/drafts', 'POST', { page: 'projects/midnight-courier-2/index.html', look: 'sketch', take: { seconds: 10 }, directions: { general: '', scenes: [] }, project: {}, fixedBlockout: true, rev: 99 }), id = r0.json.id, d = path.join(b.drafts, id); b.made.push(id);
    assert.equal(r0.json.request.rev, 0, 'A4: the revision is the helper\'s, a caller\'s is ignored');
    ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '10.1', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4'));
    const q = await quote(b, id, 'tein', '&plan=Starter'), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
    const pr = await b.api(`/api/drafts/${id}/request`, 'PUT', { ...rq, take: { seconds: 10.0004 }, rev: 0 }); assert.equal(pr.status, 200); assert.equal(pr.json.request.rev, 1, 'the helper raises the revision itself');
    await b.api(`/api/drafts/${id}/prompt`, 'PUT', P); const h = await approve(b, id, { provider: 'tein', plan: 'Starter', seconds: 10 });
    const r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval: h }); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /The price was for/); }
  // (d) a request change that began before the prompt existed arrives after the approval
  { const r0 = await b.api('/api/drafts', 'POST', { page: 'projects/midnight-courier-2/index.html', look: 'sketch', take: { seconds: 30 }, window: { start: 7, len: 10 }, directions: { general: '', scenes: [] }, project: {}, fixedBlockout: true }), id = r0.json.id, d = path.join(b.drafts, id); b.made.push(id);
    const rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')), slow = slowPut(b, `/api/drafts/${id}/request`, JSON.stringify({ ...rq, window: { start: 7, len: 12 } }));
    await sleep(200); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P); await approve(b, id); const sl = await slow.finish();
    assert.equal(sl.status, 409, sl.body.slice(0, 200)); assert.deepEqual((await stateOf(b, id)).window, { start: 7, len: 10 }, 'the request is as it was approved'); }
  assert.equal(S.submits.length, 0, 'nothing reached Topview'); assert.equal(T.generates.length, 0, 'nothing reached Tein');
});

// ---------------------------------------------------------------- A2: "Follow the earlier job" never pays
test('R2-A2: Follow only follows the job named in the 409 (no submit when it failed, or when it is another job); Send anew needs that job id too', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'failed'; const b = await startBridge(S.env); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  const { id, d } = await fixedDraft(b, { seconds: 8 }), h = await approve(b, id, { seconds: 8 });
  const A = JSON.parse(fs.readFileSync(path.join(d, 'approved.json'), 'utf8')), fp = crypto.createHash('sha1').update(JSON.stringify([A.prompt, A.seconds, 'sketch', null, [], 'topview'])).digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'task-old', via: 'rest', created_at: 1, fp, provider: 'topview' }));
  let r = await sendIt(b, id, await quote(b, id), h); assert.equal(r.status, 409); assert.equal(r.json.legacy, 'task-old');
  r = await sendIt(b, id, await quote(b, id), h, { legacy: 'follow' }); assert.equal(r.status, 409 /* D120: a directive without its target */, 'Follow without the job id'); r = await sendIt(b, id, await quote(b, id), h, { legacy: 'follow', job: 'task-other' }); assert.equal(r.status, 409);
  r = await sendIt(b, id, await quote(b, id), h, { legacy: 'new' }); assert.equal(r.status, 409, 'Send anew without the job id');
  r = await sendIt(b, id, await quote(b, id), h, { legacy: 'follow', job: 'task-old' }); assert.equal(r.status, 200, JSON.stringify(r.json));
  const st = await settled(b, id); assert.match(st.error, /earlier job task-old .*failed.*Nothing was sent or charged/s); assert.equal(S.submits.length, 0, 'Follow never submits');
  r = await sendIt(b, id, await quote(b, id), h, { legacy: 'new', job: 'task-old' }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 1); assert.equal(S.submits.length, 1, 'Send anew is the explicit paid choice');
});

// ---------------------------------------------------------------- A3: an ambiguous paid submit leaves a record
test('R2-A3: a send whose answer was lost leaves a pending record; the next send stops with 409 and names it; only Send anew for that attempt goes on', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; S.holdSubmit = true; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await startBridge(env); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  await b.api('/api/sending', 'POST', { on: true }); const { id, d } = await fixedDraft(b, { seconds: 8 }); let h = await approve(b, id, { seconds: 8 });
  assert.equal((await sendIt(b, id, await quote(b, id), h)).status, 200); await until(() => S.submits.length === 1);   // Topview has the job, the helper never hears of it
  assert.deepEqual(journals(d).map((j) => j.state), ['paid-call-started'], 'D120: the journal of the attempt, written before the paid call (was pending-send.json)'); assert.equal(fs.existsSync(path.join(d, 'job.json')), false);
  b.keepDrafts = true; await b.stop(); S.holdSubmit = false; b = await startBridge(env); await b.api('/api/sending', 'POST', { on: true });
  const st = await stateOf(b, id); assert.ok(st.pending && st.pending.attempt, 'the draft page can show it'); h = st.approvalHash;
  let r = await sendIt(b, id, await quote(b, id), h); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.pending, st.pending.attempt); assert.match(r.json.error, /may have reached Topview/); await sleep(400); assert.equal(S.submits.length, 1, 'no second paid job');
  r = await sendIt(b, id, await quote(b, id), h, { pending: 'new', attempt: 'not-it' }); assert.equal(r.status, 409);
  r = await sendIt(b, id, await quote(b, id), h, { pending: 'new', attempt: st.pending.attempt }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 2);
  await until(() => fs.existsSync(path.join(d, 'job.json'))); assert.deepEqual(journals(d).map((j) => j.state), ['abandoned-by-user', 'accepted'], 'D120: the old journal stays and says what the user chose');
});

// ---------------------------------------------------------------- A4: the revision is the helper's
test('R2-A4: a window changed away and back does not fit an old receipt; a revision at the safe-integer limit refuses the change; 2^31 does not wrap', { timeout: 60000 }, async (t) => {
  const S = await topview(t), b = await startBridge(S.env); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  const { id, d } = await fixedDraft(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); const q = await quote(b, id);
  await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 }); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); const h = await approve(b, id);
  let r = await sendIt(b, id, q, h); assert.equal(r.status, 409); assert.match(r.json.error, /The price was for/); assert.equal(S.submits.length, 0);
  const setRev = (rev) => { const rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8')); fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, rev }, null, 1)); };
  setRev(2147483647); r = await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 12 }); assert.equal(r.status, 200); assert.equal(r.json.request.rev, 2147483648);
  const h2 = await approve(b, id); assert.equal((await stateOf(b, id)).approved.rev, 2147483648); assert.equal((await sendIt(b, id, await quote(b, id), h2)).status, 200, 'approval and request agree above 2^31'); await settled(b, id);
  const x = await fixedDraft(b); setRevOf(path.join(x.d, 'request.json'), Number.MAX_SAFE_INTEGER); r = await b.api(`/api/drafts/${x.id}/window`, 'PUT', { start: 1, len: 5 }); assert.equal(r.status, 400); assert.match(r.json.error, /new draft/);
  setRevOf(path.join(x.d, 'request.json'), -3); await approve(b, x.id); r = await sendIt(b, x.id, await quote(b, x.id), (await stateOf(b, x.id)).approvalHash); assert.equal(r.status, 400); assert.match(r.json.error, /revision/);
});
function setRevOf(f, rev) { const rq = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify({ ...rq, rev }, null, 1)); }

// ---------------------------------------------------------------- A5: the finalize receipt belongs to its source job

// ---------------------------------------------------------------- A6: nothing is read again after the snapshot without a check
test('R2-A6: a prompt PUT that began before the send is refused; a send during an export and an export during a send are refused; a reference replaced during the preparation stops the send', { timeout: 180000 }, async (t) => {
  const S = await topview(t), b = await startBridge(S.env); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  { const { id, d } = await fixedDraft(b, { seconds: 8 }), h = await approve(b, id, { seconds: 8 }), q = await quote(b, id), slow = slowPut(b, `/api/drafts/${id}/prompt`, 'another prompt, written late');
    await sleep(200); S.holdPut = true; assert.equal((await sendIt(b, id, q, h)).status, 200); await until(() => S.waiting.length); const sl = await slow.finish(); assert.equal(sl.status, 409); assert.equal(fs.readFileSync(path.join(d, 'prompt.txt'), 'utf8'), P);
    const ex = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); assert.equal(ex.status, 409); S.release(); await settled(b, id); }
  { const { id } = await fixedDraft(b); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 2, len: 25 }); const h = await approve(b, id), q = await quote(b, id), n0 = S.submits.length;
    const ex = b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); await sleep(250); const r = await sendIt(b, id, q, h); assert.equal(r.status, 409, JSON.stringify(r.json).slice(0, 200)); assert.match(r.json.error, /export/i); assert.equal((await ex).status, 200); assert.equal(S.submits.length, n0); }
  { const { id, d } = await fixedDraft(b, { ref: true }); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 2, len: 25 }); const h = await approve(b, id), q = await quote(b, id), n0 = S.submits.length, ref = JSON.parse(fs.readFileSync(path.join(d, 'refs.json'), 'utf8'))[0];
    assert.equal((await sendIt(b, id, q, h)).status, 200); await until(async () => /compress|Cutting/.test(JSON.stringify((await stateOf(b, id)).status || {})));
    ff('-f', 'lavfi', '-i', 'color=c=red:s=640x360', '-frames:v', '1', path.join(d, ref.file)); const st = await settled(b, id);
    assert.equal(st.error, null, 'D120 (R2): the send goes on with its snapshot, taken before the picture was replaced'); assert.equal(S.submits.length, n0 + 1); const J = journals(d), M = JSON.parse(fs.readFileSync(path.join(d, 'attempts', J[0].attempt, 'manifest.json'), 'utf8'));
    assert.equal(M.uploads.find((u) => u.role === 'image').sha256, M.manifest.refs[0].sha256, 'what went up is the picture the receipt covered, not the replaced file (D120-2 reads the uploaded bytes)'); }
});

// ---------------------------------------------------------------- B1

// ---------------------------------------------------------------- B2

// ---------------------------------------------------------------- B3

// ---------------------------------------------------------------- B4, B5
test('R2-B4: a 5-s fixed file at 48 fps does not pass as a 10-s window (the cadence is forced to 24 fps and the length is measured)', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(() => b.stop());
  const { id } = await fixedDraft(b, { seconds: 30, fixedSecs: 5, rate: 48 }); await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 0, len: 10 });
  const r = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); assert.equal(r.status, 400, JSON.stringify(r.json).slice(0, 300)); assert.match(r.json.error, /has 120 frames .*the window needs 240/);
});

// ---------------------------------------------------------------- B6
test('R2-B6: an upload that never ends does not hold the draft for ever: the send stops at its deadline, the draft is free again, the record stays', { timeout: 60000 }, async (t) => {
  const S = await topview(t); S.holdPut = true; const b = await startBridge({ ...S.env, S3DBE_SEND_DEADLINE_MS: '2500' }); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  const { id, d } = await fixedDraft(b, { seconds: 8 }), h = await approve(b, id, { seconds: 8 }); assert.equal((await sendIt(b, id, await quote(b, id), h)).status, 200);
  const st = await settled(b, id); assert.match(st.error, /did not finish within/); assert.equal(st.sending, false); assert.deepEqual(journals(d).map((j) => j.state), ['not-sent'], 'D120 (R3): stopped before its paid request; the guard turns it away for good (D120-9), so it cannot reach the provider');
  const r = await sendIt(b, id, await quote(b, id), h); assert.equal(r.status, 200, 'and so it does not block the next send');
});
