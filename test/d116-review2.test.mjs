// D116, second-model review round 2 (Codex, 22.11.2026, docs/reviews/v0.3.0-codex.md "Round 2"): A1 to A6 (money path) and B1 to B6.
// One test per item, written red first. Stand-ins only (Tein API), fixed stand-in blockouts, drafts in temporary folders,
// nothing paid, no GPU, no Claude Code run. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn, ORIGIN } from './helpers.mjs';
import { rebasePrompt, checkWindowText, normWindow, parseFrameCount } from '../takewin.mjs';
import { renderInputs, renderPageOf } from '../renderdeps.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const journals = (d) => { let n = []; try { n = fs.readdirSync(path.join(d, 'attempts')).sort(); } catch (e) {} return n.map((a) => { try { return JSON.parse(fs.readFileSync(path.join(d, 'attempts', a, 'journal.json'), 'utf8')); } catch (e) { return null; } }).filter(Boolean); };   // D120
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d116r2-' + n + '-'));
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night.';
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(100); } }

/** a Tein REST stand-in: counts /v1/generate, jobs stay "running" */
async function tein(t) { const S = { generates: [] };
  const tn = await standIn((c) => { if (c.path === '/v1/generate') { S.generates.push(c.json); return { status: 202, json: { id: 'tein-' + S.generates.length, created_at: 'now' } }; } if (c.path.startsWith('/v1/jobs/')) return { status: 200, json: { status: 'running' } }; return { status: 404, json: {} }; });
  t.after(() => tn.close()); S.env = { TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }; return S; }
async function fixedDraft(b, { seconds = 30, src = 'testsrc', fixedSecs = seconds, rate = 24, ref = false, prompt = P } = {}) { const { id } = await makeDraft(b, { seconds, ref }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', prompt);
  ff('-f', 'lavfi', '-i', `${src}=size=1280x720:rate=${rate}`, '-t', String(fixedSecs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
const quote = async (b, id, prov = 'tein', more = '') => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${more}`)).json;
/** approve and return the approval's hash, which a paid send has to name */
async function approve(b, id, more = {}) { const r = await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: P, provider: 'tein', ...more }); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.ok(r.json.approvalHash, 'the state names the approval'); return r.json.approvalHash; }
const sendIt = (b, id, q, approval, more = {}) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval, ...more });
const stateOf = async (b, id) => (await b.api(`/api/drafts/${id}`)).json;
const settled = (b, id) => until(async () => { const s = await stateOf(b, id); return !s.sending && (s.result || s.error) ? s : null; });
/** a request whose body arrives in two parts; finish() sends the rest */
function slowPut(b, p, bodyText, cut = 8) { let finish; const done = new Promise((ok) => { const u = new URL(b.base + p), r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json', 'content-length': Buffer.byteLength(bodyText) } }, (res) => { let s = ''; res.on('data', (c) => (s += c)); res.on('end', () => ok({ status: res.statusCode, body: s })); });
  r.write(bodyText.slice(0, cut)); finish = () => r.end(bodyText.slice(cut)); }); return { done, finish: () => { finish(); return done; } }; }

// ---------------------------------------------------------------- A1: receipt and approval bound to exactly what is sent

// ---------------------------------------------------------------- A2: "Follow the earlier job" never pays

// ---------------------------------------------------------------- A3: an ambiguous paid submit leaves a record

// ---------------------------------------------------------------- A4: the revision is the helper's
function setRevOf(f, rev) { const rq = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify({ ...rq, rev }, null, 1)); }

// ---------------------------------------------------------------- A5: the finalize receipt belongs to its source job
test('R2-A5: a finalize receipt for job A does not finalize job B; a finalize that was started is followed, not paid a second time', { timeout: 120000 }, async (t) => {
  const T = await tein(t), drafts = tmp('drafts'), env = { ...T.env, S3DBE_DRAFTS: drafts }; let b = await startBridge(env); t.after(async () => { await b.stop(); fs.rmSync(drafts, { recursive: true, force: true }); });
  await b.api('/api/sending', 'POST', { on: true }); const { id, d } = await fixedDraft(b, { seconds: 8 });
  const job = (jid) => fs.writeFileSync(path.join(d, 'job.json'), JSON.stringify({ id: jid, via: 'rest', created_at: 1, provider: 'tein', attempt: 'a20260101000000000-0000aaaa' /* D120 round 4 (F9): a job without an attempt is a job of v0.2.0 and needs the explicit word */ })); job('job-A'); fs.writeFileSync(path.join(d, 'result.mp4'), 'x');
  const fq = async () => (await b.api(`/api/drafts/${id}/quote?provider=tein&kind=finalize&resolution=1080p`)).json, fin = (q, more = {}) => b.api(`/api/drafts/${id}/finalize`, 'POST', { confirm: 'finalize', resolution: '1080p', quote: q.quoteId, ...more });
  const qA = await fq(); job('job-B'); let r = await fin(qA); assert.equal(r.status, 409, JSON.stringify(r.json)); assert.match(r.json.error, /job-A/); assert.equal(T.generates.length, 0);
  r = await fin(await fq()); assert.equal(r.status, 200, JSON.stringify(r.json)); await until(() => T.generates.length === 1); assert.equal(T.generates[0].finalize, 'job-B');
  await until(() => journals(d).some((j) => j.kind === 'finalize' && j.state === 'accepted' && j.jobId === 'tein-1' && j.source === 'job-B'));   // D120: the journal (was finalize-1080p.json)
  b.keepDrafts = true; await b.stop(); b = await startBridge(env); await b.api('/api/sending', 'POST', { on: true });
  r = await fin(await fq()); assert.equal(r.status, 200, JSON.stringify(r.json)); await sleep(1500); assert.equal(T.generates.length, 1, 'the finalize of job-B is followed, not paid again');
  assert.match(fs.readFileSync(path.join(d, 'status.json'), 'utf8'), /already started|wait/i);
});

// ---------------------------------------------------------------- A6: nothing is read again after the snapshot without a check

// ---------------------------------------------------------------- B1
test('R2-B1: a window on a draft without a take length is refused (400), never read as the whole take', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(() => b.stop());
  const r0 = await b.api('/api/drafts', 'POST', { page: 'projects/midnight-courier-2/index.html', look: 'sketch', directions: { general: '', scenes: [] }, project: {} }), id = r0.json.id; b.made.push(id);
  const r = await b.api(`/api/drafts/${id}/window`, 'PUT', { start: 7, len: 10 }); assert.equal(r.status, 400, JSON.stringify(r.json).slice(0, 200)); assert.match(r.json.error, /no take length/);
  assert.throws(() => normWindow({ start: 7, len: 10 }, undefined, true), /no take length/); assert.equal(normWindow({ start: 7, len: 10 }, undefined), null, 'reading an old file stays lenient');
});

// ---------------------------------------------------------------- B2
test('R2-B2: the key hashes the page the renderer opens (also from PAGE), and follows <script src> and export … from', () => {
  assert.equal(renderPageOf({ page: 'projects/demo-1/index.html' }, { PAGE: 'projects/other-2/index.html' }), 'projects/demo-1/index.html');
  assert.equal(renderPageOf({ page: 'nonsense' }, { PAGE: './projects/midnight-courier-2/index.html' }), 'projects/midnight-courier-2/index.html', 'what render.mjs makes of PAGE');
  assert.equal(renderPageOf({}, {}), 'index.html');
  const r = tmp('deps'), put = (rel, s) => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), s); };
  put('index.html', '<script src="./lib/a.js"></script><script type="module" src="lib/m.js"></script><script src="https://example.invalid/x.js"></script>'); put('lib/a.js', '//'); put('lib/m.js', "export { z } from './z.js'; export * from './y.js';"); put('lib/z.js', 'export const z = 1;'); put('lib/y.js', '//'); put('lib/unused.js', '//'); put('dof.js', '//'); put('render.mjs', '//');
  assert.deepEqual(renderInputs(r, path.join(r, 'index.html')).map((f) => path.relative(r, f).split(path.sep).join('/')).sort(), ['dof.js', 'index.html', 'lib/a.js', 'lib/m.js', 'lib/y.js', 'lib/z.js', 'render.mjs']);
  fs.rmSync(r, { recursive: true, force: true });
});

// ---------------------------------------------------------------- B3
test('R2-B3: prompt times: past the take, decimal comma, "the first 2-second", a duration a hair too long are problems; text in double quotes is literal', () => {
  const w = { start: 7, len: 10 }, bad = (x, T = 30, win = w) => assert.equal(rebasePrompt(x, win, T).problems.length, 1, x), ok = (x, out = x) => assert.deepEqual([rebasePrompt(x, w, 30).problems, rebasePrompt(x, w, 30).text], [[], out], x);
  bad('Cut at 35 s.'); bad('Cut at 7,5 s.'); bad('After the first 2-second pause, the bike moves.'); bad('He waits for 35 seconds.'); bad('The stopwatch display reads 0:12.');
  assert.equal(rebasePrompt('At 9 s, hold for 10.04 seconds.', { start: 0, len: 10 }, 10).problems.length, 1, 'a duration 40 ms longer than the window');
  assert.equal(checkWindowText('At 9 s, hold for 10.04 seconds.', 10).length, 1); assert.deepEqual(checkWindowText('At 9 s, hold for 1 second.', 10), []);
  ok('The stopwatch display reads "0:12".'); ok('A sign says "open 24 s a day, at 35 s".'); ok('At 9 s Rider: "Meet me at 20 s."', 'At 2 s Rider: "Meet me at 20 s."'); ok('A 1990s coupe and 80s music.');
  assert.deepEqual(checkWindowText('The sign reads “at 35 s”.', 10), [], 'typographic quotes too');
});

// ---------------------------------------------------------------- B4, B5
test('R2-B5: a failed measurement is not a short clip: missing ffprobe, a failed probe and a real mismatch have their own words', () => {
  assert.equal(parseFrameCount({ code: 0, out: '240,\n' }), 240); assert.equal(parseFrameCount({ code: 0, out: '288' }), 288);
  assert.throws(() => parseFrameCount({ code: -1, out: '', err: '' }), /ffprobe was not found/); assert.throws(() => parseFrameCount({ code: 0, out: 'N/A\n' }), /could not be measured/);
  assert.throws(() => parseFrameCount({ code: 1, out: '', err: 'Invalid data found' }), /could not be measured.*Invalid data/s); assert.throws(() => parseFrameCount({ code: 0, out: '' }), /could not be measured/); assert.throws(() => parseFrameCount({ code: 0, out: '12x' }), /could not be measured/);
});

// ---------------------------------------------------------------- B6
