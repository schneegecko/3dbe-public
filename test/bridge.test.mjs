// The local helper end to end, with paid sending locked off or pointed at nothing. No provider is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import { startBridge, makeDraft, scrub, ROOT, ORIGIN } from './helpers.mjs';

const raw = (port, { method = 'GET', pathname = '/', headers = {}, body = null }) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, method, path: pathname, headers, agent: false }, (res) => { let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: res.statusCode, json: j, text: t }); }); }); r.on('error', (e) => bad(new Error(method + ' ' + pathname + ': ' + e.message))); r.end(body); });


const AK12_OLD = 'The flat colours of the placeholder figures (cyan, red, blue, green, magenta, orange, yellow) are only labels for where each subject is: no clay figure', AK12_NEW = 'No clay figure';
test('Tein still gets exactly the request of v0.1.5', async (t) => {
  const b = await startBridge({ TEIN_SEND: '0', TEIN_NETWORK: '0' }); t.after(b.stop);
  const d = await makeDraft(b, { approve: {} }), now = scrub((await b.api(`/api/drafts/${d.id}/dry-run`)).json, d.id), gold = JSON.parse(fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'tein-dryrun-v0.1.5.json'), 'utf8').split(AK12_OLD).join(AK12_NEW));   // D149 (AK12): the example prompt no longer lists the placeholder colours; that one sentence is the only intended difference to v0.1.5
  for (const k of ['rest', 'mcp', 'uploads', 'tags', 'mode', 'approved', 'network', 'sending']) assert.deepEqual(now[k], gold[k], k);
  assert.equal(now.provider, 'tein'); assert.deepEqual(now.checks, ['references: ok']);
  const withProvider = scrub((await b.api(`/api/drafts/${d.id}/dry-run?provider=tein`)).json, d.id); assert.deepEqual(withProvider.rest, gold.rest);
});



test('TEIN_SEND=0 locks sending off: the switch cannot turn it on', async (t) => {
  const b = await startBridge({ TEIN_SEND: '0' }); t.after(b.stop);
  const r = await b.api('/api/sending', 'POST', { on: true }); assert.equal(r.status, 403); assert.deepEqual([r.json.on, r.json.locked], [false, true]);
  const d = await makeDraft(b, { approve: { provider: 'tein' } }), s = await b.api(`/api/drafts/${d.id}/send`, 'POST', { confirm: 'send' }); assert.equal(s.status, 403); assert.match(s.json.error, /TEIN_SEND=0/);
});




// fork: the "Export video" button of the editor
test('export video: a local render job, its progress, the download, and nothing sent', { timeout: 400000 }, async (t) => {
  const b = await startBridge({ TEIN_SEND: '0', TEIN_NETWORK: '0' }), pid = 'midnight-courier-2', dir = path.join(ROOT, 'projects', pid, 'exports'), had = fs.existsSync(dir);
  t.after(async () => { await b.stop(); if (!had) fs.rmSync(dir, { recursive: true, force: true }); else fs.rmSync(path.join(dir, 'depth.mp4'), { force: true }); });
  assert.equal((await b.api(`/api/projects/${pid}/export/depth.mp4`)).status, 404, 'no file before the first export');
  assert.equal((await b.api(`/api/projects/${pid}/export/..%2Fproject.mp4`)).status, 404, 'only the four looks are served');
  // D123: Export video takes the take window of the editor. A window that is no window is refused before anything renders.
  for (const bad of [{ start: 1 }, { start: -1, len: 2 }, { start: 0, len: 0.5 }, { start: '1', len: 2 }, [1, 2], 'all']) { const x = await b.api(`/api/projects/${pid}/job/export`, 'POST', { look: 'depth', window: bad }); assert.equal(x.status, 400, JSON.stringify(bad)); assert.match(x.json.error, /window/i); }
  assert.equal((await b.api(`/api/projects/${pid}/job/export`)).json.running, false, 'a refused window starts no render');
  const s = await b.api(`/api/projects/${pid}/job/export`, 'POST', { look: 'depth', window: { start: 1, len: 2 } }); assert.equal(s.status, 200, JSON.stringify(s.json)); assert.equal(s.json.running, true); assert.equal(s.json.look, 'depth');
  const again = await b.api(`/api/projects/${pid}/job/export`, 'POST', { look: 'sketch' }); assert.equal(again.json.look, 'depth', 'a second click does not start a second render');
  let st = s.json, seen = 0; for (let i = 0; i < 380 && st.running; i++) { await new Promise((ok) => setTimeout(ok, 1000)); st = (await b.api(`/api/projects/${pid}/job/export`)).json; seen = Math.max(seen, st.pct || 0); }
  assert.equal(st.error, null, String(st.error)); assert.equal(st.finished, true); assert.ok(seen > 5, 'progress was reported');
  const r = await fetch(`${b.base}/api/projects/${pid}/export/depth.mp4`, { headers: { origin: ORIGIN } }), buf = Buffer.from(await r.arrayBuffer());
  assert.deepEqual(st.window, { start: 1, len: 2 }); assert.match(st.summary, /1\.0.3\.0 s/);
  { const f = path.join(dir, 'depth.mp4'), n = parseInt(String(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', f]).stdout), 10); assert.equal(n, 48, 'exactly the window: 2 s at 24 fps'); }
  assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition') || '', /midnight-courier-2-blockout-depth-1\.0-3\.0s\.mp4/); assert.ok(buf.length > 50000, 'a real video'); assert.equal(buf.subarray(4, 8).toString(), 'ftyp');
});
