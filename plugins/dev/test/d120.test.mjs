// D120 (ADR 0018, send attempts): one test per family of defects of the third Codex pass (docs/reviews/v0.3.0-codex.md "Round 3"), each
// written as the attack. Stand-in servers only (Topview, Tein REST and MCP), fixed stand-in blockouts, drafts in temporary folders,
// nothing paid, no sign-in, no ComfyUI. Fork file. Whether a test was red against the helper before the rebuild: see the Fundbuch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, ROOT } from '../../../test/helpers.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d120-' + n + '-'));
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night.';
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(100); } }

/** a stand-in server with the raw request: handler(c, res) answers itself or returns { status, json, raw, headers } */
async function rawServer(handler) { const calls = [];
  const server = http.createServer(async (req, res) => { const ch = []; for await (const x of req) ch.push(x); const raw = Buffer.concat(ch); let json = null; try { json = JSON.parse(raw.toString('utf8')); } catch (e) {}
    const c = { method: req.method, url: req.url, path: req.url.split('?')[0], headers: req.headers, raw, json }; calls.push(c);
    let out; try { out = await handler(c, res); } catch (e) { out = { status: 500, json: { error: String(e) } }; } if (res.writableEnded || res.destroyed || out === 'handled') return; out = out || { status: 404, json: {} };
    res.writeHead(out.status || 200, { 'content-type': 'application/json', ...(out.headers || {}) }); res.end(out.raw != null ? out.raw : JSON.stringify(out.json ?? {})); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const socks = new Set(); server.on('connection', (s) => { socks.add(s); s.on('close', () => socks.delete(s)); });
  return { url: `http://127.0.0.1:${server.address().port}`, calls, close: () => new Promise((ok) => { for (const s of socks) s.destroy(); server.close(ok); }) }; }

/** Topview. S.submit: ok | hold | truncated | 502; S.holdPut = n holds the n-th PUT until S.release(); S.status = what the query says */
async function topview(t) { const S = { submits: [], puts: [], status: 'success', submit: 'ok', holdPut: 0, waiting: [] };
  S.release = () => { S.holdPut = 0; if (S.submit === 'hold') S.submit = 'ok'; for (const w of S.waiting.splice(0)) w(); };
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await rawServer(async (c, res) => {
    if (c.method === 'PUT') { S.puts.push(c.raw); if (S.holdPut && S.puts.length === S.holdPut) await new Promise((ok) => S.waiting.push(ok)); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') return { json: { code: '200', result: { fileId: 'f-' + crypto.randomBytes(3).toString('hex'), uploadUrl: tv.url + '/put/x' } } };
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { S.submits.push(c.json); const mode = S.submit;   // the task exists at "Topview" from here on, whatever the answer
      if (mode === 'hold') await new Promise((ok) => S.waiting.push(ok));
      if (mode === 'truncated') { res.writeHead(200, { 'content-type': 'application/json', 'content-length': 300 }); res.write('{"code":"200","result":{"taskI'); setTimeout(() => res.socket && res.socket.destroy(), 50); return 'handled'; }
      if (mode === '502') return { status: 502, raw: '<html>bad gateway</html>', headers: { 'content-type': 'text/html' } };
      return { json: { code: '200', result: { taskId: 'task-' + S.submits.length } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') { const st = (S.statusBy && S.statusBy[new URL(c.url, 'http://x').searchParams.get('taskId')]) || S.status;   // S.statusBy = { taskId: status }; 'success-novideo' = finished, no file
      return { json: { code: '200', result: st === 'success' ? { status: 'success', costCredit: 6.8, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } : st === 'success-novideo' ? { status: 'success', videos: [] } : { status: st } } }; }
  });
  t.after(() => { S.release(); return tv.close(); }); S.env = { TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }

/** Tein, REST and MCP. S.gen: ok | drop (the request arrives, the answer never does) | hold | slow (answers after S.slowMs) | 401 (empty body); S.mcpGen counts generate_video */
async function tein(t) { const S = { generates: [], gen: 'ok', slowMs: 4500, mcpGen: 0, mcpCalls: 0, waiting: [], img: 'ok', imgGen: 0, mcpImg: 0 };
  S.release = () => { for (const w of S.waiting.splice(0)) w(); };
  const rpc = (id, result) => ({ json: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result) }] } } });
  const tn = await rawServer(async (c, res) => {
    if (c.method === 'PUT') return { status: 200, json: {} };
    if (c.path === '/v1/uploads') return { json: { url: tn.url + '/up/' + (c.headers['x-filename'] || 'x') } };
    if (c.path === '/v1/generate' && c.json && c.json.model === 'seedream-5-5') { S.imgGen++; if (S.img === 'drop') { res.socket.destroy(); return 'handled'; } if (S.img === 'refuse') return { status: 400, json: { error: { code: 'not_on_this_route', message: 'use the other route' } } }; /* D131 */ return { status: 202, json: { id: 'img-' + S.imgGen } }; }
    if (c.path === '/mcp-img') { const m = c.json || {}; if (m.method === 'initialize') { if (S.mcpImgInit === 'hold') await new Promise((ok) => S.waiting.push(ok)); /* D131 */ return { headers: { 'mcp-session-id': 's2' }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; } if (m.method === 'notifications/initialized') return { status: 202, json: {} };
      if (m.params && m.params.name === 'seedream-5-5') { S.mcpImg++; if (S.mcpImgMode === 'noid') return rpc(m.id, { status: 'queued' }); /* D131: accepted, but no job id in the answer */ } return { json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: 'insufficient_credits', message: 'no credits' } }) }] } } }; }
    if (c.path === '/v1/generate') { S.generates.push(c.json); const mode = S.gen;
      if (mode === 'drop') { res.socket.destroy(); return 'handled'; }
      if (mode === 'hold') await new Promise((ok) => S.waiting.push(ok));
      if (mode === 'slow') await sleep(S.slowMs);
      if (mode === '401') { res.writeHead(401, { 'content-length': 0 }); res.end(); return 'handled'; }
      return { status: 202, json: { id: (c.json && c.json.finalize ? 'fin-' : 'tein-') + S.generates.length, created_at: 'now' } }; }
    if (c.path === '/pic.png') { res.writeHead(200, { 'content-type': 'image/png' }); res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')); return 'handled'; }
    if (c.path.startsWith('/v1/jobs/img-') && S.img === 'done') return { status: 200, json: { status: 'succeeded', data: [{ url: tn.url + '/pic.png' }], usage: { cost: 0.016 } } };   // D121: a picture that arrives
    if (c.path.startsWith('/v1/jobs/')) return { status: 200, json: { status: 'running' } };
    if (c.path === '/v1/jobs') return { json: { data: [] } };
    if (c.path === '/mcp') { const m = c.json || {}; S.mcpCalls++; if (m.method === 'initialize') return { headers: { 'mcp-session-id': 's1' }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
      const { name, arguments: a } = m.params || {};
      if (name === 'upload_asset') return rpc(m.id, a.upload_key ? { url: tn.url + '/mcp-up/' + a.upload_key } : { upload_url: tn.url + '/put/x', upload_key: 'k' + S.mcpCalls });
      if (name === 'generate_video') { S.mcpGen++; return { json: { jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: { code: 'insufficient_credits', message: 'no credits' } }) }] } } }; }
      return rpc(m.id, { status: 'running' }); }
    return { status: 404, json: {} };
  });
  t.after(() => { S.release(); return tn.close(); }); S.env = { TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }

/** a draft with a fixed stand-in blockout (no render) and the short prompt P */
async function fixedDraft(b, { seconds = 8, ref = false } = {}) { const { id } = await makeDraft(b, { seconds, ref }), d = path.join(b.drafts, id), rq = readJ(path.join(d, 'request.json'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', String(seconds), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
const stateOf = async (b, id) => (await b.api(`/api/drafts/${id}`)).json;
const quote = async (b, id, prov = 'topview', more = '') => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${more}`)).json;
const approve = async (b, id, more = {}) => { const r = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt: P, provider: 'topview', ...more }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
/** a send that names the approval hash the state shows right now (what the page does) */
const sendIt = async (b, id, q, more = {}, prov = 'topview') => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: prov, quote: q.quoteId, approval: (await stateOf(b, id)).approvalHash, ...more });
const settled = (b, id) => until(async () => { const s = await stateOf(b, id); return !s.sending && (s.result || s.error) ? s : null; });
const journals = (d) => { let n = []; try { n = fs.readdirSync(path.join(d, 'attempts')).sort(); } catch (e) {} return n.map((a) => readJ(path.join(d, 'attempts', a, 'journal.json'))).filter(Boolean); };
const on = async (b) => { await b.api('/api/sending', 'POST', { on: true }); return b; };

// ---------------------------------------------------------------- R1: one manifest, one hash
test('D120-1 prompt swap after the quote: a receipt for prompt A does not send prompt B, whatever approval is named (409), and the manifest hash is the same in quote, approval and export', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); const stA = await approve(b, id), q = await quote(b, id);
  await approve(b, id, { prompt: P + ' In the rain.' });   // another tab: same look, length, plan, window, references
  const r = await sendIt(b, id, q); await sleep(700);
  assert.equal(S.submits.length, 0, 'prompt B never reached Topview on the receipt of prompt A'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /prompt/);
  assert.ok(q.manifestHash && q.manifestHash === stA.approvalHash, 'the quote and the approval of the same draft carry the same manifest hash');
  await approve(b, id); const ex = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'topview' }); assert.equal(ex.status, 200, JSON.stringify(ex.json));
  assert.equal(readJ(path.join(d, 'export', 'request.json')).manifestHash, q.manifestHash, 'the export package is built from the same manifest');
});

test('D120-2 reference swap: after the quote the send is refused (409); during the upload the bytes of the snapshot go up, not the swapped file', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const red = path.join(tmp('red'), 'red.jpg'); ff('-f', 'lavfi', '-i', 'color=c=red:s=640x360', '-frames:v', '1', red); t.after(() => fs.rmSync(path.dirname(red), { recursive: true, force: true }));
  { const { id, d } = await fixedDraft(b, { ref: true }); const st = await approve(b, id), q = await quote(b, id), ref = readJ(path.join(d, 'refs.json'))[0], orig = sha(fs.readFileSync(path.join(d, ref.file))), n0 = S.puts.length;
    S.holdPut = n0 + 1; assert.equal((await sendIt(b, id, q)).status, 200); await until(() => S.waiting.length);   // the blockout is on its way up
    fs.copyFileSync(red, path.join(d, ref.file)); S.release(); await until(() => S.submits.length === 1);
    assert.equal(S.puts.length, n0 + 2); assert.equal(sha(S.puts[n0 + 1]), orig, 'the picture that went up is the one the receipt covered');
    const J = journals(d); assert.equal(J.length, 1); const A = path.join(d, 'attempts', J[0].attempt), M = readJ(path.join(A, 'manifest.json'));
    assert.equal(M.manifestHash, q.manifestHash); assert.equal(M.manifestHash, st.approvalHash); assert.equal(M.manifest.prompt.includes('<<<Video1>>>'), true, 'the prompt as it goes out');
    assert.deepEqual(M.uploads.map((u) => u.sha256), S.puts.slice(n0).map(sha), 'every byte that went up is listed in the attempt');
    for (const u of M.uploads) assert.ok(fs.existsSync(path.join(A, u.file)) && !path.relative(A, path.join(A, u.file)).startsWith('..'), u.file + ' lies inside the attempt'); await settled(b, id); }
  { const { id, d } = await fixedDraft(b, { ref: true }); await approve(b, id); const q = await quote(b, id), ref = readJ(path.join(d, 'refs.json'))[0];
    const n1 = S.submits.length; fs.copyFileSync(red, path.join(d, ref.file)); const r = await sendIt(b, id, q); await sleep(500);
    assert.equal(S.submits.length, n1, 'nothing was sent with the swapped picture'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /refs|reference/i); }
});

test('D120-3 frames sheet: a prompt note changed after the quote changes the sheet, so the send is refused; the sheet is part of the manifest by content', { timeout: 300000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const pid = 'zz-d120-' + crypto.randomBytes(4).toString('hex'), pd = path.join(ROOT, 'projects', pid); fs.cpSync(path.join(ROOT, 'projects', 'midnight-courier-2'), pd, { recursive: true }); t.after(() => fs.rmSync(pd, { recursive: true, force: true }));
  { const pj = readJ(path.join(pd, 'project.json')); fs.writeFileSync(path.join(pd, 'project.json'), JSON.stringify({ ...pj, id: pid, name: 'D120 sheet' }, null, 1)); }
  const r0 = await b.api('/api/drafts', 'POST', { page: `projects/${pid}/index.html`, look: 'sketch', take: { seconds: 30 }, ref: { mode: 'frames', max: 3 }, directions: { general: '', scenes: [] }, project: {} }), id = r0.json.id, d = path.join(b.drafts, id); b.made.push(id);
  const FP = '@image1 is a storyboard sheet of numbered frames in story order. A courier rides at night.'; await b.api(`/api/drafts/${id}/prompt`, 'PUT', FP);
  const ap = () => approve(b, id, { seconds: 30, prompt: FP }), q = await quote(b, id); assert.deepEqual(q.problems, [], JSON.stringify(q.problems)); await ap();
  const notes = readJ(path.join(pd, 'notes.json')) || []; const pn = await b.api(`/api/projects/${pid}/notes.json`, 'PUT', [...notes, { id: 'd120', a: 0, b: 2.5, text: 'The courier checks a red wristwatch.', type: 'prompt' }]); assert.equal(pn.status, 200);
  const r = await sendIt(b, id, q); await sleep(500); assert.equal(S.submits.length, 0, 'the sheet of other captions was not sent on the old receipt'); assert.equal(r.status, 409, JSON.stringify(r.json));
  const q2 = await quote(b, id); assert.notEqual(q2.manifestHash, q.manifestHash); await ap(); assert.equal((await sendIt(b, id, q2)).status, 200); await until(() => S.submits.length === 1, 120000);
  const J = journals(d), M = readJ(path.join(d, 'attempts', J[J.length - 1].attempt, 'manifest.json')); assert.equal(M.manifest.reference.kind, 'sheet'); assert.equal(M.manifest.reference.sha256, sha(S.puts[S.puts.length - 1]), 'the sheet that went up is the one the manifest names by content'); await settled(b, id);
  // round 4 (F12): a sheet file that is not the one that was built (another picture under the old key) is not trusted: the next quote builds it again, in its own folder, and publishes file and key together
  const jpg = path.join(d, 'frames-sheet.jpg'), other = Buffer.concat([fs.readFileSync(jpg), Buffer.from('x')]); fs.writeFileSync(jpg, other); await quote(b, id);
  assert.notEqual(sha(fs.readFileSync(jpg)), sha(other), 'rebuilt'); assert.equal(readJ(path.join(d, 'frames-sheet.key.json')).sha256, sha(fs.readFileSync(jpg))); assert.deepEqual(fs.readdirSync(d).filter((n) => /^sheet-build-/.test(n)), [], 'no staging folder is left');
});

// ---------------------------------------------------------------- R3: directives, journal, typed outcomes
test('D120-4 a stale or guessed attempt id, or a job id that does not exist, is 409 and never becomes a normal send', { timeout: 60000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop()); const { id } = await fixedDraft(b); await approve(b, id);
  let r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: 'a20260101000000000-01234567' }); await sleep(600); assert.equal(S.submits.length, 0, 'no send on a guessed attempt'); assert.equal(r.status, 409, JSON.stringify(r.json));
  r = await sendIt(b, id, await quote(b, id), { pending: 'follow', attempt: '../../x' }); assert.equal(r.status, 409);
  r = await sendIt(b, id, await quote(b, id), { legacy: 'new', job: 'no-such-job' }); await sleep(600); assert.equal(S.submits.length, 0, 'no send on a job that is not there'); assert.equal(r.status, 409, JSON.stringify(r.json));
  r = await sendIt(b, id, await quote(b, id)); assert.equal(r.status, 200, 'a send without a directive is a normal send'); await until(() => S.submits.length === 1); await settled(b, id);
});

test('D120-5 a stale legacy job id: after "Send anew" replaced the old job, "Follow" for the old job id never reaches a submit', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'failed'; const b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id); const A = readJ(path.join(d, 'approved.json')), fp = crypto.createHash('sha1').update(JSON.stringify([A.prompt, A.seconds, 'sketch', null, [], 'topview'])).digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'task-old', via: 'rest', created_at: 1, fp, provider: 'topview' }));
  let r = await sendIt(b, id, await quote(b, id)); assert.equal(r.status, 409); assert.equal(r.json.legacy, 'task-old'); const qA = await quote(b, id);   // tab A holds a valid quote
  r = await sendIt(b, id, await quote(b, id), { legacy: 'new', job: 'task-old' }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 1); await settled(b, id);   // tab B; its job fails at the provider
  r = await sendIt(b, id, qA, { legacy: 'follow', job: 'task-old' }); await sleep(1500); assert.equal(S.submits.length, 1, 'Follow for a job that is not the draft\'s job any more submits nothing'); assert.equal(r.status, 409, JSON.stringify(r.json));
});

test('D120-6 lost response, then retry: the journal says paid-call-started before the request; the next send is 409 with that attempt; only "send anew" for it goes on, and the old journal stays', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; S.submit = 'hold'; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => S.submits.length === 1);
  b.keepDrafts = true; await b.stop(); S.submit = 'ok'; b = await on(await startBridge(env));   // the helper dies before the answer
  let r = await sendIt(b, id, await quote(b, id)); await sleep(500); assert.equal(S.submits.length, 1, 'no second paid job'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.ok(r.json.pending);
  const J0 = journals(d); assert.equal(J0.length, 1); assert.equal(J0[0].state, 'paid-call-started'); assert.equal(r.json.pending, J0[0].attempt); assert.equal((await stateOf(b, id)).pending.attempt, J0[0].attempt);
  r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: 'a20260101000000000-01234567' }); assert.equal(r.status, 409, 'another attempt id');
  r = await sendIt(b, id, await quote(b, id), { pending: 'follow', attempt: J0[0].attempt }); assert.equal(r.status, 409, 'Follow without a known job id'); assert.equal(S.submits.length, 1);
  r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: J0[0].attempt }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 2); await until(() => (readJ(path.join(d, 'job.json')) || {}).id === 'task-2');
  const J = journals(d); assert.deepEqual(J.map((j) => j.state), ['abandoned-by-user', 'accepted']); assert.equal(readJ(path.join(d, 'job.json')).attempt, J[1].attempt); assert.equal((await stateOf(b, id)).pending, null);
});

for (const [n, mode, what] of [[7, 'truncated', 'a success body that is cut off'], [8, '502', 'a 502 after the provider took the job']])
  test(`D120-${n} ${what} is ambiguous, not "nothing charged": the next send is 409 and nothing is submitted again`, { timeout: 120000 }, async (t) => {
    const S = await topview(t); S.status = 'processing'; S.submit = mode; const b = await on(await startBridge(S.env)); t.after(() => b.stop());
    const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); const st = await settled(b, id); assert.ok(st.error); assert.equal(S.submits.length, 1);
    S.submit = 'ok'; const r = await sendIt(b, id, await quote(b, id)); await sleep(800);
    assert.equal(S.submits.length, 1, 'the job may exist at Topview: no second submit'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.ok(r.json.pending);
    assert.equal(journals(d)[0].state, 'ambiguous'); assert.doesNotMatch(st.error, /Nothing was charged/);
  });

test('D120-9 deadline, then the old attempt wakes up: an attempt past its deadline never reaches the paid call, also while a newer attempt runs', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; S.holdPut = 1; const b = await on(await startBridge({ ...S.env, S3DBE_SEND_DEADLINE_MS: '2500' })); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); const st = await settled(b, id); assert.match(st.error, /did not finish within/);
  let r = await sendIt(b, id, await quote(b, id)); const first = r.status; if (r.status === 409 && r.json.pending) r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: r.json.pending });   // (the contract before D120 needed the directive here)
  assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length >= 1); S.release(); await sleep(2500);   // attempt A's upload ends only now
  assert.equal(S.submits.length, 1, 'attempt A did not submit after its deadline');
  const J = journals(d); assert.deepEqual(J.map((j) => j.state), ['not-sent', 'accepted']); assert.equal(first, 200, 'an attempt that cannot pay any more does not block');
  assert.ok(J[0].events.some((e) => e.note === 'guard-refused'), 'the guard turned attempt A away: ' + JSON.stringify(J[0].events));
});


// ---------------------------------------------------------------- finalize on the same journal
const finJob = (d, jid) => { fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: jid, via: 'rest', created_at: 1, provider: 'tein', attempt: 'a20260101000000000-0000aaaa' })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x'); };
const fq = async (b, id) => (await b.api(`/api/drafts/${id}/quote?provider=tein&kind=finalize&resolution=1080p`)).json;
const fin = (b, id, q, more = {}) => b.api(`/api/drafts/${id}/finalize`, 'POST', { confirm: 'finalize', resolution: '1080p', quote: q.quoteId, ...more });



// ---------------------------------------------------------------- R4: one lock, one gate
test('D120-13 a second helper on the same drafts folder refuses paid sends; when the first is gone it takes the stale lock', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; const b1 = await on(await startBridge(env)), b2 = await on(await startBridge(env)); b1.keepDrafts = b2.keepDrafts = true;
  let gone = false; t.after(async () => { if (!gone) await b1.stop(); await b2.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });   // a helper is stopped once (a second stop() would wait for an exit that already happened)
  const { id } = await fixedDraft(b1); await approve(b1, id); let r = await sendIt(b2, id, await quote(b2, id)); await sleep(600);
  assert.equal(S.submits.length, 0, 'the second helper sent nothing'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /another helper/i);
  r = await sendIt(b1, id, await quote(b1, id)); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 1);
  await b1.stop(); gone = true; const x = await fixedDraft(b2); await approve(b2, x.id); r = await sendIt(b2, x.id, await quote(b2, x.id)); assert.equal(r.status, 200, 'the lock of a helper that is gone is stale: ' + JSON.stringify(r.json)); await until(() => S.submits.length === 2);
});

test('D120-14 one gate: while a draft is sent a route that writes its result is refused, a route that is not in the table is 404, notes may still be written', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id); S.holdPut = S.puts.length + 1; assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => S.waiting.length);
  const r = await b.api(`/api/drafts/${id}/dev-result`, 'POST', {}); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(fs.existsSync(path.join(d, 'result.mp4')), false);
  assert.equal((await b.api(`/api/drafts/${id}/notes`, 'POST', [{ t: 1, text: 'later' }])).status, 200); assert.equal((await b.api(`/api/drafts/${id}/no-such-route`, 'POST', {})).status, 404);
  S.release(); const st = await settled(b, id); assert.equal(st.error, null); assert.equal(st.result, true); assert.equal(S.submits.length, 1);
});

// ---------------------------------------------------------------- drafts of v0.2.0
test('D120-15 a v0.2.0 draft: it opens, is quoted, approved and sent; an unfinished job without the new fields keeps the explicit choice, also when the fingerprint differs', { timeout: 120000 }, async (t) => {
  const S = await topview(t), T = await tein(t), b = await on(await startBridge({ ...S.env, ...T.env })); t.after(() => b.stop());
  { const { id, d } = await fixedDraft(b); const rq = readJ(path.join(d, 'request.json')); delete rq.rev; fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify(rq, null, 1));   // as v0.2.0 wrote them
    fs.writeFileSync(path.join(d, 'approved.json'), JSON.stringify({ v: 1, kind: 'seedance-draft-approved', id, model: 'Seedance 2.5', resolution: '480p', draft: true, seconds: 8, look: 'sketch', prompt: P, provider: 'topview', approvedAt: '2026-11-20T10:00:00.000Z' }, null, 1));
    fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'task-v020', via: 'rest', created_at: '2026-11-20T10:00:05.000Z', fp: '0123456789abcdef', provider: 'topview' }, null, 1));
    assert.equal((await b.api(`/api/drafts/${id}`)).status, 200, 'it opens'); const q = await quote(b, id); assert.deepEqual(q.problems, []);
    let r = await sendIt(b, id, q); await sleep(600); assert.equal(S.submits.length, 0, 'no new paid job next to the old one'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.legacy, 'task-v020');
    await approve(b, id); r = await sendIt(b, id, await quote(b, id), { legacy: 'follow', job: 'task-v020' }); assert.equal(r.status, 200, JSON.stringify(r.json)); const st = await settled(b, id); assert.equal(st.error, null); assert.equal(st.result, true); assert.equal(S.submits.length, 0, 'followed, nothing paid'); }
});


// ---------------------------------------------------------------- small fixes of the third pass

// ================================================================ Round 4 (Codex, static read of D120): crash windows, fail-open reads, inputs outside the manifest
test('D120-R4-F1 "accepted" is in the journal but job.json was never written (a crash between the two): the next send repairs job.json from the journal and follows; nothing is paid again', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => (readJ(path.join(d, 'job.json')) || {}).id === 'task-1');
  b.keepDrafts = true; await b.stop(); fs.unlinkSync(path.join(d, 'job.json')); b = await on(await startBridge(env));   // as if the helper died right after the journal said "accepted"
  const r = await sendIt(b, id, await quote(b, id)); await sleep(900); assert.equal(S.submits.length, 1, 'the accepted job is followed, not paid a second time'); assert.equal(r.status, 200, JSON.stringify(r.json));
  const j = await until(() => readJ(path.join(d, 'job.json'))); assert.deepEqual([j.id, j.attempt], ['task-1', journals(d)[0].attempt], 'job.json is rebuilt from the journal'); assert.equal(journals(d).length, 1);
});

test('D120-R4-F2 a journal that cannot be read counts as blocking, never as "no attempt": 409 names the folder, and no directive gets past it', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; S.submit = 'hold'; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => S.submits.length === 1);
  b.keepDrafts = true; await b.stop(); S.submit = 'ok'; const a = fs.readdirSync(path.join(d, 'attempts'))[0]; fs.writeFileSync(path.join(d, 'attempts', a, 'journal.json'), '{"v":1,"attem');   // a torn or damaged record
  b = await on(await startBridge(env)); let r = await sendIt(b, id, await quote(b, id)); await sleep(700);
  assert.equal(S.submits.length, 1, 'nothing is sent past a record that cannot be read'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.ok(r.json.error.includes(a), 'the 409 names the folder: ' + r.json.error);
  r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: a }); await sleep(500); assert.equal(r.status, 409); assert.equal(S.submits.length, 1); assert.equal((await stateOf(b, id)).pending.state, 'unreadable');
});

test('D120-R4-F3 the lock of a helper whose process is alive is never taken, also when nothing answers on its port', { timeout: 60000 }, async (t) => {
  const S = await topview(t), drafts = tmp('drafts'); fs.writeFileSync(path.join(drafts, '.helper.lock'), JSON.stringify({ pid: process.pid, port: 9, started: new Date().toISOString(), token: 'someone-else' }));
  const b = await on(await startBridge({ ...S.env, S3DBE_DRAFTS: drafts })); b.keepDrafts = true; t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const { id } = await fixedDraft(b); await approve(b, id); const r = await sendIt(b, id, await quote(b, id)); await sleep(600);
  assert.equal(S.submits.length, 0); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /another helper/i); assert.equal(readJ(path.join(drafts, '.helper.lock')).token, 'someone-else', 'the lock of the living process stays');
});

test('D120-R4-F5 Follow for an older attempt A, after the draft was approved again and sent as B, saves A\'s video with attempt A: result.mp4 and job.json stay B\'s', { timeout: 180000 }, async (t) => {
  const S = await topview(t); S.status = 'processing'; S.statusBy = {}; const drafts = tmp('drafts'), env = { ...S.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const restart = async () => { b.keepDrafts = true; await b.stop(); b = await on(await startBridge(env)); };
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => S.submits.length === 1); const A = (await until(() => journals(d).find((j) => j.state === 'accepted'))).attempt;
  await restart(); await approve(b, id, { prompt: P + ' In the rain.' }); S.statusBy['task-1'] = 'success';   // A finished at the provider; the draft is another one now
  let r = await sendIt(b, id, await quote(b, id)); assert.equal(r.status, 200, JSON.stringify(r.json));   // B: another manifest, a new price confirmed, so a new job (A is left alone)
  await until(() => S.submits.length === 2); await until(() => (readJ(path.join(d, 'job.json')) || {}).id === 'task-2'); await restart();
  r = await sendIt(b, id, await quote(b, id), { pending: 'follow', attempt: A }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(async () => { const s = await stateOf(b, id); return !s.sending && (s.error || s.result); });
  assert.equal(fs.existsSync(path.join(d, 'result.mp4')), false, 'A\'s clip is not this draft\'s result'); assert.equal(readJ(path.join(d, 'job.json')).id, 'task-2', 'job.json stays one coherent record of B');
  assert.ok(fs.existsSync(path.join(d, 'attempts', A, 'result.mp4')), 'A\'s video lies with attempt A');
});



test('D120-R4-F10a Topview says "success" without a video address: the job exists, so the same draft is not sent again without the explicit "send anew"', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.status = 'success-novideo'; const b = await on(await startBridge(S.env)); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); const st = await settled(b, id); assert.ok(st.error);
  let r = await sendIt(b, id, await quote(b, id)); await sleep(900); assert.equal(S.submits.length, 1, 'no second paid job for a job that is known and finished'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.job, 'task-1');
  r = await sendIt(b, id, await quote(b, id), { pending: 'new', attempt: r.json.pending }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => S.submits.length === 2); assert.ok(journals(d)[0].events.some((e) => e.note === 'set-aside-by-user'));
});

test('D120-R4-F4/F13a a paid request is cut at the deadline of its attempt, and nothing is published late: no job.json outside a reserved send', { timeout: 120000 }, async (t) => {
  const S = await topview(t); S.submit = 'hold'; const b = await on(await startBridge({ ...S.env, S3DBE_SEND_DEADLINE_MS: '2500' })); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); const st = await settled(b, id); assert.match(st.error, /may have reached Topview/);
  S.release(); await sleep(1500); assert.equal(fs.existsSync(path.join(d, 'job.json')), false, 'no late write of job.json by an attempt that lost its reservation'); assert.equal(journals(d)[0].state, 'ambiguous');
  const r = await sendIt(b, id, await quote(b, id)); assert.equal(r.status, 409); assert.equal(S.submits.length, 1);
});

test('D120-R4-F6 two references with the same name and another format are two different uploads; whether a picture is converted is decided from its bytes', { timeout: 120000 }, async (t) => {
  const S = await topview(t), b = await on(await startBridge(S.env)); t.after(() => b.stop()); const { id, d } = await fixedDraft(b), w = tmp('pics'); t.after(() => fs.rmSync(w, { recursive: true, force: true }));
  ff('-f', 'lavfi', '-i', 'color=c=red:s=640x360', '-frames:v', '1', path.join(w, 'a.png')); ff('-f', 'lavfi', '-i', 'testsrc2=size=2400x1350', '-frames:v', '1', '-q:v', '2', path.join(w, 'b.jpg'));   // a PNG and a JPEG wider than 2048 px: both are converted
  for (const [f, type] of [['a.png', 'image/png'], ['b.jpg', 'image/jpeg']]) assert.equal((await b.api(`/api/drafts/${id}/refs`, 'POST', { kind: 'image', role: 'style', type, name: 'hero.' + f.split('.')[1], data: fs.readFileSync(path.join(w, f)).toString('base64') })).status, 200);
  const L = readJ(path.join(d, 'refs.json')); assert.deepEqual(L.map((r) => r.file).sort(), ['refs/style-hero.jpg', 'refs/style-hero.png']); L.find((r) => /jpg$/.test(r.file)).w = 640; L.find((r) => /jpg$/.test(r.file)).h = 360; fs.writeFileSync(path.join(d, 'refs.json'), JSON.stringify(L, null, 1));   // the stored size says "small"; the bytes are 2400 px wide
  await approve(b, id, { prompt: P + ' @image1 and @image2 show the look.' }); const n0 = S.puts.length; assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); await until(() => S.submits.length === 1);
  const ups = S.puts.slice(n0 + 1).map(sha); assert.equal(ups.length, 2); assert.notEqual(ups[0], ups[1], 'two pictures went up, not one twice');
  const M = readJ(path.join(d, 'attempts', journals(d)[0].attempt, 'manifest.json')), im = M.uploads.filter((u) => u.role === 'image').map((u) => u.file); assert.equal(new Set(im).size, 2, 'two converted files with two names: ' + im.join(', '));
  assert.ok(im.every((f) => /^gen\/up-/.test(f)), 'the 2400-px JPEG went up converted, whatever refs.json says about its size: ' + im.join(', ')); await settled(b, id);
});


test('D120-R4-F4 adapters: nothing is awaited between the guard and the paid request, and a guard signal that is already over lets no request leave (Topview, Tein REST)', { timeout: 60000 }, async (t) => {
  const S = await topview(t), T = await tein(t), cfg = tmp('cfg'), keep = { ...process.env }; t.after(() => { for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k]; Object.assign(process.env, keep); fs.rmSync(cfg, { recursive: true, force: true }); });
  fs.writeFileSync(path.join(cfg, 'tv.json'), JSON.stringify({ uid: 'uid-test', api_key: 'key-test-123456' })); const vid = path.join(cfg, 'b.mp4'); fs.writeFileSync(vid, Buffer.alloc(2048, 1));
  Object.assign(process.env, { S3DBE_TEST: '1', KEY_STORE: 'plain', STREET_POV_CONFIG_DIR: cfg, TOPVIEW_API_BASE: S.env.TOPVIEW_API_BASE, TOPVIEW_UID: '', TOPVIEW_API_KEY: '', TOPVIEW_CRED_FILE: path.join(cfg, 'tv.json'), TEIN_API_BASE: T.env.TEIN_API_BASE, TEIN_MCP_BASE: T.env.TEIN_MCP_BASE, TEIN_API_KEY: 'tein-test-key' }); delete process.env.TEIN_NETWORK;
  const TV = (await import('../providers/topview.mjs?r4')).adapter, TN = (await import('../../../providers/tein.mjs?r4')).adapter, job = () => ({ id: 'd1', prompt: 'p', secs: 8, frames: false, fit: false, idem: 'i-' + Math.random(), video: { file: vid, type: 'video/mp4', name: 'b.mp4', tag: '@video1' }, images: [], audios: [] });
  for (const [name, A, count] of [['topview', TV, () => S.submits.length], ['tein', TN, () => T.generates.length]]) { const order = [], real = globalThis.fetch; let on2 = false;
    globalThis.fetch = (u, o) => { if (/task\/submit|v1\/generate/.test(String(u))) { order.push('request'); on2 = false; } return real(u, o); };
    const tick = () => { if (on2) { order.push('tick'); queueMicrotask(tick); } };
    try { await A.submit(job(), { status() {}, log() {}, paid: async () => { order.push('guard'); on2 = true; queueMicrotask(tick); } }); } finally { globalThis.fetch = real; on2 = false; }
    const ticks = order.indexOf('request') - order.indexOf('guard') - 1; assert.ok(order.includes('request') && ticks <= 4, name + ': ' + ticks + ' turns of the microtask queue between the guard and the request (credentials and everything else are resolved before the guard)');
    const n = count(); await assert.rejects(A.submit(job(), { status() {}, log() {}, paid: async () => AbortSignal.abort() })); assert.equal(count(), n, name + ': an attempt whose time is over sends nothing'); }
});

// ================================================================ Round 5 (Codex, High only)
test('D120-R5-H1 a job that succeeded for this very manifest is the paid result: after its video was saved with its attempt (another manifest was sent in between), an ordinary send publishes it and submits nothing', { timeout: 180000 }, async (t) => {
  const S = await topview(t), T = await tein(t); S.status = 'processing'; const drafts = tmp('drafts'), env = { ...S.env, ...T.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  const restart = async () => { b.keepDrafts = true; await b.stop(); b = await on(await startBridge(env)); };
  const { id, d } = await fixedDraft(b); await approve(b, id); assert.equal((await sendIt(b, id, await quote(b, id))).status, 200); const A = (await until(() => journals(d).find((j) => j.state === 'accepted'))).attempt; await restart();   // A accepted at Topview, no result here
  await approve(b, id, { provider: 'tein', plan: 'Starter' }); assert.equal((await sendIt(b, id, await quote(b, id, 'tein', '&plan=Starter'), {}, 'tein')).status, 200); await until(() => T.generates.length === 1); await until(() => journals(d).filter((j) => j.state === 'accepted').length === 2); await restart();   // B at Tein, no result either
  S.status = 'success'; let r = await sendIt(b, id, await quote(b, id, 'tein', '&plan=Starter'), { pending: 'follow', attempt: A }, 'tein'); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(async () => { const s = await stateOf(b, id); return !s.sending && (s.error || s.result); });
  assert.equal(fs.existsSync(path.join(d, 'result.mp4')), false, 'A is not the current approval: its clip stays with attempt A (round 4, F5)'); assert.ok(fs.existsSync(path.join(d, 'attempts', A, 'result.mp4')));
  await approve(b, id); r = await sendIt(b, id, await quote(b, id)); const st = await until(async () => { const s = await stateOf(b, id); return !s.sending && (s.error || s.result) ? s : null; });   // back to the provider and inputs of A, and confirm
  assert.equal(S.submits.length, 1, 'A was paid once: its saved video is the result, nothing is submitted again'); assert.equal(st.result, true, String(st.error)); assert.equal(readJ(path.join(d, 'job.json')).id, 'task-1');
  r = await sendIt(b, id, await quote(b, id)); await sleep(600); assert.equal(S.submits.length, 1); assert.equal(r.status, 409);
});


test('D120-R5-H4 an attempt is built under a name the scan ignores and renamed when its journal is on disk: a leftover of a failed start never blocks the draft; a named attempt without a journal still does', async () => {
  const { newAttempt, attemptsOf } = await import('../../../attempts.mjs'), d = tmp('h4'); fs.mkdirSync(path.join(d, 'attempts', '.new-0123abcd'), { recursive: true });   // what a failed first write leaves behind
  assert.deepEqual(attemptsOf(d), [], 'a staging folder is not an attempt and not a broken record');
  const A = newAttempt(d, { kind: 'send', provider: 'topview', manifestHash: 'x' }); assert.deepEqual(attemptsOf(d).map((j) => [j.attempt, j.state]), [[A.id, 'prepared']]); assert.ok(fs.existsSync(path.join(A.dir, 'journal.json')));
  assert.deepEqual(fs.readdirSync(path.join(d, 'attempts')).filter((n) => n.startsWith('.') && n !== '.new-0123abcd'), [], 'no staging folder of its own is left');
  fs.mkdirSync(path.join(d, 'attempts', 'a20260101000000000-0000bbbb')); assert.equal(attemptsOf(d).filter((j) => j.broken).length, 1, 'fail closed stays: a named attempt folder without a journal blocks'); fs.rmSync(d, { recursive: true, force: true });
});

// D131: the three high findings of the review of 22.11.2026 on the picture route (docs/reviews/2026-11-22-codex-image-route.md)
