// D116, second-model review (Codex, 22.11.2026): findings 1 to 10 on the take window and the send path (docs/reviews/v0.3.0-codex.md).
// One test per finding, written red first. Stand-ins only, drafts in temporary folders, free ports, nothing paid,
// no GPU, no Claude Code run. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startBridge, makeDraft, standIn, ROOT, ORIGIN } from './helpers.mjs';
import { rebasePrompt, checkWindowText } from '../takewin.mjs';
import { renderInputs } from '../renderdeps.mjs';

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d116r-' + n + '-'));
const ff = (...a) => { if (spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]).status !== 0) throw new Error('ffmpeg ' + a.join(' ')); };
const frames = (f) => parseInt(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f]).stdout), 10);
const freePort = () => new Promise((ok, bad) => { const s = net.createServer(); s.on('error', bad); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const readLog = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };
const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night.';

/** a 30-s draft with a fixed stand-in blockout and a short prompt */
async function draft30(b, { seconds = 30, src = 'testsrc', fixedSecs = seconds } = {}) { const { id } = await makeDraft(b, { seconds, ref: false }), d = path.join(b.drafts, id), rq = JSON.parse(fs.readFileSync(path.join(d, 'request.json'), 'utf8'));
  fs.writeFileSync(path.join(d, 'request.json'), JSON.stringify({ ...rq, fixedBlockout: true }, null, 1)); await b.api(`/api/drafts/${id}/prompt`, 'PUT', P);
  ff('-f', 'lavfi', '-i', src + '=size=1280x720:rate=24', '-t', String(fixedSecs), '-pix_fmt', 'yuv420p', path.join(d, 'blockout-fixed.mp4')); return { id, d }; }
const quote = async (b, id, prov = 'tein', plan) => (await b.api(`/api/drafts/${id}/quote?provider=${prov}${plan ? '&plan=' + plan : ''}`)).json;
const approve = (b, id, more = {}) => b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 30, look: 'sketch', prompt: P, provider: 'tein', ...more });
const sendIt = async (b, id, q, more = {}) => b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval: (await b.api(`/api/drafts/${id}`)).json.approvalHash /* round 2 A1 */, ...more });
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(150); } }

// ---------------------------------------------------------------- F1 (high): one snapshot per send, the draft reserved while it is sent

// ---------------------------------------------------------------- F2 (high): a draft with its video is not sent again

// ---------------------------------------------------------------- F3 (medium): the length is the server's, every price input is bound
test('R116-F3: the approval takes the take\'s length from the draft, not from the caller; a price for another plan does not fit the approval', { timeout: 60000 }, async (t) => {
  const tn = await standIn(() => ({ status: 404, json: {} })); t.after(() => tn.close());
  const b = await startBridge({ TEIN_API_BASE: tn.url, TEIN_MCP_BASE: tn.url + '/mcp', TEIN_API_KEY: 'tein-test-key', TEIN_SEND: '1', TEIN_NETWORK: '1' }); t.after(() => b.stop());
  const { id } = await draft30(b, { seconds: 10 }); await b.api('/api/sending', 'POST', { on: true });
  const q = await quote(b, id, 'tein', 'Starter'); assert.equal(q.seconds, 10);
  const ap = (await approve(b, id, { seconds: 10.4, provider: 'tein', plan: 'Scale' })).json.approved; assert.equal(ap.seconds, 10, 'the take of the draft, not 10.4 from the page');
  const r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: 'tein', quote: q.quoteId, approval: (await b.api(`/api/drafts/${id}`)).json.approvalHash }); assert.equal(r.status, 409 /* D120 */); assert.match(r.json.error, /The price was for .*the plan/);
});

// ---------------------------------------------------------------- F4 (medium): a window change ends the approval

// ---------------------------------------------------------------- F5 (medium): what the blockout and the uploads are made of
test('R116-F5: the render inputs are the page, its import map and static imports, dof.js and the renderer, not an unused script next to it', () => {
  const r = tmp('deps'); t5files(r);
  const got = renderInputs(r, path.join(r, 'projects', 'demo', 'index.html')).map((f) => path.relative(r, f).split(path.sep).join('/')).sort();
  assert.deepEqual(got, ['deps/three.module.js', 'deps/three.util.js', 'dof.js', 'projects/demo/index.html', 'projects/demo/scene.js', 'render.mjs']);
  fs.rmSync(r, { recursive: true, force: true });
  const real = renderInputs(ROOT, path.join(ROOT, 'projects', 'midnight-courier-2', 'index.html')).map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
  assert.ok(real.includes('deps/three.module.js') && real.includes('dof.js') && !real.includes('editor.js'), real.join(', '));
});
function t5files(r) { const put = (rel, s) => { fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true }); fs.writeFileSync(path.join(r, rel), s); };
  put('projects/demo/index.html', '<script type="importmap">{"imports":{"three":"../../deps/three.module.js"}}</script><script type="module">import * as THREE from \'three\'; import { installDOF } from \'../../dof.js\'; import { scene } from \'./scene.js\'; if (location.search) import(\'../../editor.js?v=\' + Date.now());</script>');
  put('projects/demo/scene.js', 'export const scene = 1;'); put('projects/demo/unused.js', 'export const x = 1;');
  put('deps/three.module.js', "import './three.util.js'; export const T = 1;"); put('deps/three.util.js', 'export {}'); put('dof.js', "import * as THREE from 'three'; export const installDOF = 1;"); put('render.mjs', '//'); put('editor.js', '//'); }


// ---------------------------------------------------------------- F6 (medium): an old job without a blockout key is not followed silently

// ---------------------------------------------------------------- F7 (medium): one time parser for the cut and the final check
test('R116-F7: clock times, "second N" and relative times are problems; a moment just past the end is clamped; one check for the result', () => {
  const w = { start: 7, len: 10 };
  for (const x of ['Cut at 0:12.', 'Cut at second 20.', 'During the last 5 seconds the bike stops.', 'In the first 3 seconds nothing moves.']) assert.equal(rebasePrompt(x, w, 30).problems.length, 1, x);
  assert.equal(rebasePrompt('Cut at 17.02 s.', w, 30).text, 'Cut at 10.00 s.', 'clamped to the window, never 10.02');
  assert.deepEqual(rebasePrompt('The clock reads 11:59 at 9 s.', w, 30), { text: 'The clock reads 11:59 at 2 s.', problems: [], kept: 0, dropped: 0 });
  assert.deepEqual(checkWindowText('0 to 4 s: a. At 9.99 s b.', 10), []); assert.equal(checkWindowText('0 to 11 s: a.', 10).length, 1); assert.equal(checkWindowText('At 10.02 s b.', 10).length, 1); assert.equal(checkWindowText('Cut at 0:05.', 10).length, 1);
});


// ---------------------------------------------------------------- F9 (medium): the cut is measured, H3's tail is filled


// ---------------------------------------------------------------- F10 (low): the window route checks what it gets and where it writes
test('R116-F10: the window route refuses a body that is not an object, numbers that are not finite or reach past the take, and a draft folder that is a link', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(() => b.stop());
  const { id } = await draft30(b); const put = (body) => b.api(`/api/drafts/${id}/window`, 'PUT', body);
  for (const bad of ['null', '[]', '"x"', '{"start":"7","len":10}', '{"start":7,"len":1e308}', '{"start":7,"len":30}']) { const r = await put(bad); assert.equal(r.status, 400, bad + ' ' + JSON.stringify(r.json)); }
  assert.equal((await put({ start: 7, len: 23 })).status, 200, 'exactly to the end is fine');
  const outside = tmp('outside'), fake = 'd20991231-235959'; fs.writeFileSync(path.join(outside, 'request.json'), JSON.stringify({ take: { seconds: 30 } })); fs.symlinkSync(outside, path.join(b.drafts, fake), 'junction');
  t.after(() => { try { fs.unlinkSync(path.join(b.drafts, fake)); } catch (e) { fs.rmSync(path.join(b.drafts, fake), { force: true, recursive: false }); } fs.rmSync(outside, { recursive: true, force: true }); });
  const r = await b.api(`/api/drafts/${fake}/window`, 'PUT', { start: 1, len: 5 }); assert.equal(r.status, 400); assert.match(r.json.error, /link/); assert.equal(JSON.parse(fs.readFileSync(path.join(outside, 'request.json'), 'utf8')).window, undefined, 'nothing written through the link');
});
