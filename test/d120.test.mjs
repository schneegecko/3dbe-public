// D120 (ADR 0018, send attempts): one test per family of defects of the third Codex pass (docs/reviews/v0.3.0-codex.md "Round 3"), each
// written as the attack. Stand-in servers only (Tein REST and MCP), fixed stand-in blockouts, drafts in temporary folders,
// nothing paid, no sign-in. Fork file. The tests of 3DBE dev's providers are in its repo. Whether a test was red against the helper before the rebuild: see the Fundbuch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, ROOT } from './helpers.mjs';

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
const quote = async (b, id, prov = 'tein', more = '') => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${more}`)).json;
const approve = async (b, id, more = {}) => { const r = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt: P, provider: 'tein', ...more }); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
/** a send that names the approval hash the state shows right now (what the page does) */
const sendIt = async (b, id, q, more = {}, prov = 'tein') => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: prov, quote: q.quoteId, approval: (await stateOf(b, id)).approvalHash, ...more });
const settled = (b, id) => until(async () => { const s = await stateOf(b, id); return !s.sending && (s.result || s.error) ? s : null; });
const journals = (d) => { let n = []; try { n = fs.readdirSync(path.join(d, 'attempts')).sort(); } catch (e) {} return n.map((a) => readJ(path.join(d, 'attempts', a, 'journal.json'))).filter(Boolean); };
const on = async (b) => { await b.api('/api/sending', 'POST', { on: true }); return b; };

// ---------------------------------------------------------------- R1: one manifest, one hash



// ---------------------------------------------------------------- R3: directives, journal, typed outcomes





test('D120-10 Tein: a REST generate without an answer is ambiguous; there is no MCP fallback after it, so no later refusal can clear it', { timeout: 120000 }, async (t) => {
  const T = await tein(t); T.gen = 'drop'; const b = await on(await startBridge(T.env)); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Starter' }); assert.equal((await sendIt(b, id, await quote(b, id, 'tein', '&plan=Starter'), {}, 'tein')).status, 200); const st = await settled(b, id); assert.ok(st.error);
  assert.equal(T.mcpGen, 0, 'no second generate through MCP after the REST request went out'); assert.equal(T.generates.length, 1);
  T.gen = 'ok'; const r = await sendIt(b, id, await quote(b, id, 'tein', '&plan=Starter'), {}, 'tein'); await sleep(800);
  assert.equal(T.generates.length, 1, 'the REST job may exist: nothing new is sent'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(journals(d)[0].state, 'ambiguous');
});

// ---------------------------------------------------------------- finalize on the same journal
const finJob = (d, jid) => { fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: jid, via: 'rest', created_at: 1, provider: 'tein', attempt: 'a20260101000000000-0000aaaa' })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x'); };
const fq = async (b, id) => (await b.api(`/api/drafts/${id}/quote?provider=tein&kind=finalize&resolution=1080p`)).json;
const fin = (b, id, q, more = {}) => b.api(`/api/drafts/${id}/finalize`, 'POST', { confirm: 'finalize', resolution: '1080p', quote: q.quoteId, ...more });

test('D120-11 two finalizes: one whose answer was lost blocks the next (409, also for a wrong attempt id); a definitive refusal (401) does not leave a dead end', { timeout: 120000 }, async (t) => {
  const T = await tein(t), drafts = tmp('drafts'), env = { ...T.env, S3DBE_DRAFTS: drafts }; let b = await on(await startBridge(env)); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  { const { id, d } = await fixedDraft(b); finJob(d, 'job-B'); T.gen = '401'; const n0 = T.generates.length; assert.equal((await fin(b, id, await fq(b, id))).status, 200); await until(() => T.generates.length === n0 + 1); await until(async () => (await stateOf(b, id)).error);
    T.gen = 'ok'; const r = await fin(b, id, await fq(b, id)); assert.equal(r.status, 200, 'a refused finalize can simply be tried again: ' + JSON.stringify(r.json)); await until(() => T.generates.length === n0 + 2);
    assert.deepEqual(journals(d).map((j) => j.state), ['refused', 'accepted']); }
  { const { id, d } = await fixedDraft(b); finJob(d, 'job-A'); T.gen = 'hold'; const n0 = T.generates.length; assert.equal((await fin(b, id, await fq(b, id))).status, 200); await until(() => T.generates.length === n0 + 1);
    assert.equal((await fin(b, id, await fq(b, id))).status, 200, 'the running finalize answers with the state'); await sleep(400); assert.equal(T.generates.length, n0 + 1);
    b.keepDrafts = true; await b.stop(); T.gen = 'ok'; b = await on(await startBridge(env));
    let r = await fin(b, id, await fq(b, id)); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.ok(r.json.pending); const att = r.json.pending;
    r = await fin(b, id, await fq(b, id), { pending: 'new', attempt: 'a20260101000000000-01234567' }); assert.equal(r.status, 409); await sleep(400); assert.equal(T.generates.length, n0 + 1, 'no second paid finalize');
    assert.deepEqual((await stateOf(b, id)).pendingFinalize['1080p'].attempt, att, 'the gallery can show it');
    r = await fin(b, id, await fq(b, id), { pending: 'new', attempt: att }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => T.generates.length === n0 + 2); }
});

test('D120-12 a finalize past its deadline is cut off and stays unanswered: it blocks every further finalize until the explicit word, nothing is paid silently (round 4: no late answer is read any more)', { timeout: 120000 }, async (t) => {
  const T = await tein(t); T.gen = 'slow'; const b = await on(await startBridge({ ...T.env, S3DBE_SEND_DEADLINE_MS: '2500' })); t.after(() => b.stop());
  const { id, d } = await fixedDraft(b); finJob(d, 'job-A'); assert.equal((await fin(b, id, await fq(b, id))).status, 200); await until(async () => (await stateOf(b, id)).error); assert.equal(T.generates.length, 1);
  await sleep(3200); T.gen = 'ok';   // the stand-in answers after the deadline; the helper has cut the request by then
  const J = journals(d); assert.equal(J.length, 1); assert.equal(J[0].state, 'ambiguous'); assert.equal(J[0].jobId, undefined);
  let r = await fin(b, id, await fq(b, id)); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.pending, J[0].attempt); await sleep(600); assert.equal(T.generates.length, 1, 'no second paid finalize without the explicit word');
  r = await fin(b, id, await fq(b, id), { pending: 'new', attempt: J[0].attempt }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => T.generates.length === 2); assert.deepEqual(journals(d).map((j) => j.state), ['abandoned-by-user', 'accepted']);
});

// ---------------------------------------------------------------- R4: one lock, one gate


// ---------------------------------------------------------------- drafts of v0.2.0

test('D120-16 a v0.2.0 finalize whose result file exists counts as done: no second paid finalize through the API', { timeout: 120000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge(T.env)); t.after(() => b.stop());
  { const { id, d } = await fixedDraft(b); fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'job-v020', via: 'rest', created_at: 1, finalize_resolution: '1080p', finalize: 'fin-v020' })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x'); fs.writeFileSync(path.join(d, 'result-1080p.mp4'), 'x');
    const r = await fin(b, id, await fq(b, id)); await sleep(600); assert.equal(T.generates.length, 0, 'not finalized and paid a second time'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /already/i); }
});

// ---------------------------------------------------------------- small fixes of the third pass
test('D120-B2: the scan of the render inputs reads <script src> with spaces around =, single quotes, no quotes and other attributes first', async () => {
  const { renderInputs } = await import('../renderdeps.mjs'), r = tmp('deps'), put = (rel, s) => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), s); };
  put('index.html', `<script src = "./camera.js"></script><script defer src='b.js'></script><script type=module src=c.js></script><SCRIPT async data-x="1" SRC="d.js?v=3"></SCRIPT><script type = importmap>{"imports":{"m":"./e.js"}}</script><script src="https://example.invalid/x.js"></script>`);
  for (const n of ['camera', 'b', 'c', 'd', 'e', 'unused']) put(n + '.js', '//'); put('dof.js', '//'); put('render.mjs', '//');
  assert.deepEqual(renderInputs(r, path.join(r, 'index.html')).map((f) => path.basename(f)).sort(), ['b.js', 'c.js', 'camera.js', 'd.js', 'dof.js', 'e.js', 'index.html', 'render.mjs']); fs.rmSync(r, { recursive: true, force: true });
});

// ================================================================ Round 4 (Codex, static read of D120): crash windows, fail-open reads, inputs outside the manifest




test('D120-R4-F8 the price comes from the manifest: the plan of the approval, the measured length of a fixed reference, and for a finalize the manifest of the job that is finalized', { timeout: 120000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge(T.env)); t.after(() => b.stop()); const tq = async (id, more = '') => (await b.api(`/api/drafts/${id}/quote?provider=tein${more}`)).json;
  { const { id } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Scale' }); const q = await tq(id);   // (a) no plan in the quote: the approval's plan is priced
    assert.equal(q.plan, 'Scale', JSON.stringify(q).slice(0, 300)); assert.equal(q.amount, +(0.0702 * 16).toFixed(2)); }
  { const { id } = await makeDraft(b, { seconds: 10, ref: false }), d = path.join(b.drafts, id), rq = readJ(path.join(d, 'request.json')); fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
    ff('-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=24', '-t', '20', '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); const q = await tq(id, '&plan=Starter');   // (b) a 20-s fixed reference on a 10-s take
    assert.equal(q.billedSeconds, 30, 'the reference seconds are measured (20 s), not taken from the take (10 s)'); assert.equal(q.amount, +(0.0755 * 30).toFixed(2)); }
  { const { id, d } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Scale' }); assert.equal((await sendIt(b, id, await tq(id), {}, 'tein')).status, 200); await until(() => (readJ(path.join(d, 'job.json')) || {}).id);   // (c) an 8-s job on plan Scale
    const rq = readJ(path.join(d, 'request.json')); fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, take: { seconds: 20 } }, null, 1)); fs.unlinkSync(path.join(d, 'approved.json'));   // the draft is another one since
    const f = await fq(b, id); assert.equal(f.amount, +(0.3780 * 16).toFixed(2), 'the finalize price is for the job that is finalized (8 s, Scale), not for the draft as it is now: ' + f.amount); }
});

test('D120-R4-F9 a v0.2.0 job without a finalize id and without a result needs an explicit word before a finalize is paid; a recorded finalize id is followed', { timeout: 120000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge(T.env)); t.after(() => b.stop());
  { const { id, d } = await fixedDraft(b); fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'job-v020', via: 'rest', created_at: 1 })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x');
    let r = await fin(b, id, await fq(b, id)); await sleep(500); assert.equal(T.generates.length, 0, 'not paid without the explicit word'); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.equal(r.json.legacy, 'job-v020');
    r = await fin(b, id, await fq(b, id), { legacy: 'new', job: 'job-v020' }); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => T.generates.length === 1); }
  { const { id, d } = await fixedDraft(b); fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'job-v020b', via: 'rest', created_at: 1, finalize_resolution: '1080p', finalize: 'fin-v020' })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x');
    const n = T.generates.length, r = await fin(b, id, await fq(b, id)); assert.equal(r.status, 200, JSON.stringify(r.json)); await sleep(900); assert.equal(T.generates.length, n, 'the finalize id v0.2.0 recorded is followed'); }
});




test('D120-R4-F14a Seedream pictures: no MCP fallback once the REST request may have left the helper, and no picture is started while a paid send holds the draft', { timeout: 120000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge({ ...T.env, TEIN_MCP_IMG_BASE: T.env.TEIN_MCP_BASE + '-img' })); t.after(() => b.stop());
  const img = (id, x = {}) => b.api(`/api/drafts/${id}/image`, 'POST', { confirm: 'generate-image', kind: 'character', name: 'Rider', prompt: 'A courier in a yellow jacket, full body, white background.', ...x });
  // From the provider split up to 0.3.0 every POST .../image and GET /api/pricing/image answered 500 (imgPrice() read PRICING, which lived only in providers/tein.mjs).
  // Repaired (D121) on Christian's word of 22.11.2026: the route keeps its own locks (switch, typed confirm, idempotency key, resume instead of a second generate)
  // and has no receipt, manifest or guard (ADR 0018, open point). So this test holds what F14a is about: a REST answer that never arrives makes no MCP request.
  { const pr = await b.api('/pricing/image'); assert.equal(pr.status, 200, JSON.stringify(pr.json)); assert.ok(pr.json.board && pr.json.board.image.Starter > 0, 'the price of a picture: ' + JSON.stringify(pr.json)); }
  { const { id, d } = await fixedDraft(b); const log = () => { const j = readJ(path.join(d, 'gen', 'log.json')); return Array.isArray(j) ? j : []; }; T.img = 'drop'; const r = await img(id); assert.equal(r.status, 200, JSON.stringify(r.json));
    await until(() => log().length === 1 && log()[0].status === 'failed'); const e = log()[0]; assert.equal(T.imgGen, 1, 'one REST request for the picture'); assert.equal(T.mcpImg, 0, 'and no MCP request after it');
    assert.match(e.error, /may have been made and charged/); assert.match(e.idempotency_key, /^street-pov-img-/); assert.equal(e.job, undefined, 'no job on record, so nothing to resume'); T.img = 'ok';
    // D121 (review 1): the next press would have a new idempotency key, so it is refused until the page names that run; cost of the unclear run is unknown, not 0
    assert.ok(e.sent && e.unclear === true && e.cost === null, JSON.stringify(e)); const r2 = await img(id); assert.equal(r2.status, 409, JSON.stringify(r2.json)); assert.deepEqual(r2.json.unclear, { slot: e.slot, n: 1 }); assert.equal(T.imgGen, 1, 'nothing went out');
    assert.equal((await img(id, { anew: 7 })).status, 409, 'a wrong run number is no word'); const r3 = await img(id, { anew: 1 }); assert.equal(r3.status, 200, JSON.stringify(r3.json)); await until(() => T.imgGen === 2); assert.equal(log()[1].n, 2); }
  { const { id, d } = await fixedDraft(b); const n = T.imgGen, r = await img(id); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal((await img(id)).status, 409, 'a second click while the picture is made starts nothing');
    await until(() => { const j = readJ(path.join(d, 'gen', 'log.json')); return Array.isArray(j) && j[0] && j[0].job; }); assert.equal(T.imgGen, n + 1, 'one request for the two clicks'); assert.equal(T.mcpImg, 0); }
  // D121: the whole way of a picture, which no test had walked since the provider split: one request, the file in refs/, its entry in refs.json with job and cost, the log closed
  { const { id, d } = await fixedDraft(b); T.img = 'done'; const n = T.imgGen; assert.equal((await img(id)).status, 200); const pics = () => (fs.existsSync(path.join(d, 'refs')) ? fs.readdirSync(path.join(d, 'refs')).filter((f) => /^gen-c-.*-1\.png$/.test(f)) : []);
    await until(() => pics().length === 1 && (readJ(path.join(d, 'gen', 'log.json')) || [{}])[0].status === 'done'); const e = readJ(path.join(d, 'gen', 'log.json'))[0], R = readJ(path.join(d, 'refs.json')), ref = (Array.isArray(R) ? R : R.refs || []).find((x) => x.role === 'character');
    assert.equal(T.imgGen, n + 1); assert.equal(T.mcpImg, 0); assert.equal(e.cost, 0.016, JSON.stringify(e)); assert.equal(e.via, 'rest'); assert.ok(ref && ref.character === 'Rider' && ref.file === 'refs/' + pics()[0], JSON.stringify(R)); T.img = 'ok'; }
  { const { id } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Starter' }); T.gen = 'hold'; assert.equal((await sendIt(b, id, await quote(b, id, 'tein', '&plan=Starter'), {}, 'tein')).status, 200); await until(() => T.generates.length === 1);
    const n = T.imgGen, r = await img(id); assert.equal(r.status, 409, JSON.stringify(r.json)); await sleep(400); assert.equal(T.imgGen, n, 'no picture while the draft is sent'); T.release(); }
});


// ================================================================ Round 5 (Codex, High only)

test('D120-R5-H3a a finalize whose source job has no manifest on record is quoted as an estimate from the draft, says so, and never silently with the Starter plan', { timeout: 60000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge(T.env)); t.after(() => b.stop());
  { const { id, d } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Scale' }); fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'job-v020', via: 'rest', created_at: 1 })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x');
    const q = await fq(b, id); assert.equal(q.basis, 'draft'); assert.match(q.source, /estimate from the draft as it is now/i); assert.equal(q.plan, 'Scale', 'the plan of the approval of the draft, not Starter'); assert.equal(q.amount, +(0.3780 * 16).toFixed(2)); }
  { const { id, d } = await fixedDraft(b); fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: 'job-v020b', via: 'rest', created_at: 1 })); fs.writeFileSync(path.join(d, 'result.mp4'), 'x');
    const q = await fq(b, id); assert.equal(q.basis, 'draft'); assert.match(q.source, /plan is not known/i, 'no approval, no plan: the quote says for which plan it is'); }
  { const { id, d } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Scale' }); assert.equal((await sendIt(b, id, await quote(b, id, 'tein'), {}, 'tein')).status, 200); await until(() => (readJ(path.join(d, 'job.json')) || {}).id); assert.equal((await fq(b, id)).basis, 'job', 'a job of D120 is priced from its own manifest'); }
});


// D131: the three high findings of the review of 22.11.2026 on the picture route (docs/reviews/2026-11-22-codex-image-route.md)
test('D131 Seedream pictures: no request while a video send took the draft meanwhile; an MCP request without a job is unclear, not free; a job fetched twice keeps its picture, and only the helper that holds the folder fetches', { timeout: 120000 }, async (t) => {
  const T = await tein(t), b = await on(await startBridge({ ...T.env, TEIN_MCP_IMG_BASE: T.env.TEIN_MCP_BASE + '-img' })); t.after(() => b.stop());
  const img = (id, x = {}) => b.api(`/api/drafts/${id}/image`, 'POST', { confirm: 'generate-image', kind: 'character', name: 'Rider', prompt: 'A courier in a yellow jacket, full body, white background.', ...x });
  const logOf = (d) => { const j = readJ(path.join(d, 'gen', 'log.json')); return Array.isArray(j) ? j : []; };

  await t.test('finding 2: REST refused it, MCP took the request and answered without a job id: unclear, cost unknown, and the next press needs the word', async () => {
    const { id, d } = await fixedDraft(b); T.img = 'refuse'; T.mcpImgMode = 'noid'; const m0 = T.mcpImg; assert.equal((await img(id)).status, 200);
    await until(() => logOf(d).length === 1 && logOf(d)[0].status === 'failed'); const e = logOf(d)[0]; assert.equal(T.mcpImg, m0 + 1, 'the MCP request left');
    assert.equal(e.unclear, true, JSON.stringify(e)); assert.equal(e.cost, null, 'not "0 was charged"'); assert.match(e.error, /may have been made and charged/);
    const r2 = await img(id); assert.equal(r2.status, 409, JSON.stringify(r2.json)); assert.deepEqual(r2.json.unclear, { slot: e.slot, n: 1 }); assert.equal(T.mcpImg, m0 + 1, 'nothing went out again'); T.img = 'ok'; T.mcpImgMode = null; });

  await t.test('finding 2, the other side: a refusal Tein names (no credits) stays "nothing charged" and can simply be tried again', async () => {
    const { id, d } = await fixedDraft(b); T.img = 'refuse'; assert.equal((await img(id)).status, 200); await until(() => logOf(d).length === 1 && logOf(d)[0].status === 'failed'); const e = logOf(d)[0];
    assert.equal(e.unclear, undefined, JSON.stringify(e)); assert.equal(e.cost, 0); assert.equal((await img(id)).status, 200, 'no word needed'); await until(() => logOf(d).length === 2 && logOf(d)[1].status === 'failed'); T.img = 'ok'; });

  await t.test('finding 1: a video send takes the draft while the picture still waits: the picture is not requested', async () => {
    const { id, d } = await fixedDraft(b); await approve(b, id, { provider: 'tein', plan: 'Starter' }); const q = await quote(b, id, 'tein', '&plan=Starter');
    T.img = 'refuse'; T.mcpImgInit = 'hold'; const m0 = T.mcpImg; assert.equal((await img(id)).status, 200); await until(() => T.waiting.length === 1);   // the picture waits before its MCP request
    T.mcpImgInit = null; T.gen = 'hold'; const g0 = T.generates.length; assert.equal((await sendIt(b, id, q, {}, 'tein')).status, 200); await until(() => T.generates.length === g0 + 1);   // the video send holds the draft now
    T.waiting.shift()(); await until(() => logOf(d).length === 1 && logOf(d)[0].status === 'failed'); const e = logOf(d)[0];
    assert.equal(T.mcpImg, m0, 'no picture request left'); assert.match(e.error, /being sent right now, so the picture was not requested/); assert.equal(e.cost, 0); assert.equal(e.unclear, undefined, JSON.stringify(e));
    T.img = 'ok'; T.gen = 'ok'; T.release(); });

  await t.test('finding 3: the same job fetched a second time keeps the picture in its place; a helper that does not hold the folder fetches nothing', async () => {
    const { id, d } = await fixedDraft(b); T.img = 'done'; assert.equal((await img(id)).status, 200); await until(() => logOf(d).length === 1 && logOf(d)[0].status === 'done'); const e = logOf(d)[0], file = path.join(d, e.file); assert.ok(fs.existsSync(file));
    const stale = () => { const L = logOf(d); Object.assign(L[0], { status: 'failed', resumable: true }); delete L[0].finished; fs.writeFileSync(path.join(d, 'gen', 'log.json'), JSON.stringify(L, null, 1)); };   // as a second helper sees it: the job known, the picture not yet marked done
    stale(); assert.equal((await b.api(`/api/drafts/${id}/image/resume`, 'POST', { slot: e.slot })).status, 200); await until(() => logOf(d)[0].status === 'done');
    assert.ok(fs.existsSync(file), 'the picture is still where refs.json points'); assert.equal(fs.existsSync(path.join(d, 'gen', 'replaced-' + path.basename(e.file))), false, 'it was not moved away as "the earlier picture"');
    const R = readJ(path.join(d, 'refs.json')), refs = (Array.isArray(R) ? R : R.refs || []).filter((x) => x.role === 'character'); assert.equal(refs.length, 1); assert.equal(refs[0].file, e.file);
    const lock = path.join(path.dirname(d), '.helper.lock'), mine = fs.readFileSync(lock, 'utf8'); fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, port: 1, started: new Date().toISOString(), token: 'another-helper' }));   // another live helper holds the folder
    try { stale(); const r = await b.api(`/api/drafts/${id}/image/resume`, 'POST', { slot: e.slot }); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /Another helper of 3DBE uses this drafts folder/); await sleep(300); assert.equal(logOf(d)[0].status, 'failed', 'nothing was fetched'); }
    finally { fs.writeFileSync(lock, mine); } T.img = 'ok'; });
});
