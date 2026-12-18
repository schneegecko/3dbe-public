// The local helper end to end, with paid sending locked off or pointed at nothing. No provider is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import { startBridge, makeDraft, scrub, ROOT, ORIGIN } from '../../../test/helpers.mjs';
import { ROOT_DEFAULTS, hostName, normRoot } from '../providers/comfyui.mjs';
const COMFY_HERE = !!(ROOT_DEFAULTS[hostName()] && !normRoot(ROOT_DEFAULTS[hostName()]).error);   // D99

const raw = (port, { method = 'GET', pathname = '/', headers = {}, body = null }) => new Promise((ok, bad) => { const r = http.request({ host: '127.0.0.1', port, method, path: pathname, headers, agent: false }, (res) => { let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) {} ok({ status: res.statusCode, json: j, text: t }); }); }); r.on('error', (e) => bad(new Error(method + ' ' + pathname + ': ' + e.message))); r.end(body); });

test('who may call the helper', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  await t.test('a page on another domain that points at 127.0.0.1 is refused (Host header)', async () => {
    const r = await raw(b.port, { pathname: '/api/info', headers: { host: 'evil.example:' + b.port } }); assert.equal(r.status, 403); assert.match(r.json.error, /only answers on this computer/); });
  await t.test('another origin is refused, also another local port', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:9999', 'http://127.0.0.1:5812']) { const r = await b.api('/api/info', 'GET', null, { origin }); assert.equal(r.status, 403, origin); } });
  await t.test('the editor page may read', async () => { const r = await b.api('/api/info'); assert.equal(r.status, 200); assert.deepEqual([r.json.sending, r.json.sendLocked, r.json.defaultProvider], [false, true, 'higgsfield']); });
  await t.test('info names this copy for the page bar: version, commit, date, branch, local changes, Node (credit-ui.js)', async () => {
    const j = (await b.api('/api/info')).json, pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    for (const k of ['version', 'commit', 'commitFull', 'commitDate', 'branch', 'dirty', 'node']) assert.ok(k in j, 'field ' + k);
    assert.equal(j.version, pkg.version); assert.equal(j.node, process.version); assert.ok(j.root && 'skills' in j && 'network' in j, 'the old fields stay');
    if (j.commitFull === null) return;   // no git on this machine: the fields stay, as null
    assert.match(j.commitFull, /^[0-9a-f]{40}$/); assert.equal(j.commit, j.commitFull.slice(0, 7)); assert.ok(!isNaN(Date.parse(j.commitDate)), 'commit date ' + j.commitDate);
    assert.equal(typeof j.branch, 'string'); assert.equal(typeof j.dirty, 'boolean'); });
  await t.test('reading works without an Origin (the user\'s own agent), but nothing that costs money or touches a key does', async () => {
    assert.equal((await raw(b.port, { pathname: '/api/info' })).status, 200);
    for (const [method, pathname] of [['POST', '/key'], ['DELETE', '/key'], ['POST', '/api/sending'], ['POST', '/api/providers/higgsfield/connect']]) { const r = await raw(b.port, { method, pathname, headers: { 'content-type': 'application/json' }, body: '{"on":true,"key":"x"}' }); assert.equal(r.status, 403, pathname); assert.match(r.json.error, /only available from the editor page/); }
    const d = await makeDraft(b, { approve: { provider: 'tein' } });
    for (const act of ['send', 'finalize', 'image']) { const r = await raw(b.port, { method: 'POST', pathname: `/api/drafts/${d.id}/${act}`, headers: { 'content-type': 'application/json' }, body: '{"confirm":"send"}' }); assert.equal(r.status, 403, act); }
  });
});

const AK12_OLD = 'The flat colours of the placeholder figures (cyan, red, blue, green, magenta, orange, yellow) are only labels for where each subject is: no clay figure', AK12_NEW = 'No clay figure';

test('the dry run of the other providers shows their own request and tags', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  const d = await makeDraft(b, { approve: { provider: 'higgsfield' } });
  const h = (await b.api(`/api/drafts/${d.id}/dry-run`)).json; assert.equal(h.provider, 'higgsfield'); assert.equal(h.mcp.tool, 'generate_video'); assert.equal(h.tags[0].tag, '@Video1'); assert.equal(h.tags[1].tag, '@Image1'); assert.match(h.mcp.arguments.params.prompt, /@Video1/); assert.doesNotMatch(h.mcp.arguments.params.prompt, /@video1|@image1/);
  const tv = (await b.api(`/api/drafts/${d.id}/dry-run?provider=topview`)).json; assert.equal(tv.tags[0].tag, '<<<Video1>>>'); assert.equal(tv.tags[1].tag, '<<<Image1>>>'); assert.match(tv.rest.body.prompt, /<<<Video1>>>/); assert.equal(tv.rest.body.resolution, 480);
  assert.equal((await b.api(`/api/drafts/${d.id}/dry-run?provider=nope`)).status, 400);
  const ap = await b.api(`/api/drafts/${d.id}/approve`, 'POST', { seconds: 12, prompt: 'x', provider: 'nope' }); assert.equal(ap.status, 400);
});

test('paid sending: off at the start, a switch, a price quote and a confirmation for every send', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '1', TEIN_SEND: '1' }); t.after(b.stop);
  const d = await makeDraft(b, { approve: { provider: 'tein' } }), send = (body) => b.api(`/api/drafts/${d.id}/send`, 'POST', body);
  await t.test('off at the start: nothing goes out', async () => { assert.deepEqual((await b.api('/api/sending')).json, { on: false, locked: false }); const r = await send({ confirm: 'send' }); assert.equal(r.status, 403); assert.match(r.json.error, /Turn it on with the switch/); });
  await t.test('the switch turns it on', async () => { assert.deepEqual((await b.api('/api/sending', 'POST', { on: true })).json, { on: true, locked: false }); assert.equal((await b.api('/api/info')).json.sending, true); });
  await t.test('no confirm, no send', async () => { const r = await send({}); assert.equal(r.status, 400); assert.match(r.json.error, /confirm is missing/); });
  await t.test('no price quote, no send', async () => { const r = await send({ confirm: 'send', provider: 'tein' }); assert.equal(r.status, 400); assert.match(r.json.error, /price was not confirmed/); });
  await t.test('a quote for another provider or another draft does not count, and a quote works once', async () => {
    const other = (await b.api(`/api/drafts/${d.id}/quote?provider=higgsfield`)).json; let r = await send({ confirm: 'send', quote: other.quoteId }); assert.match(r.json.error, /price was not confirmed/);
    const q = (await b.api(`/api/drafts/${d.id}/quote?provider=tein&plan=Starter`)).json; assert.equal(q.unit, 'USD'); assert.equal(q.text, '$1.81'); assert.match(q.source, /Tein/); assert.equal(q.canSend, false); assert.equal(q.auth.set, false);
    r = await send({ confirm: 'send', provider: 'higgsfield', quote: q.quoteId }); assert.match(r.json.error, /approved for Tein/);
    r = await send({ confirm: 'send', provider: 'tein', quote: q.quoteId, approval: d.state.approvalHash /* D116 round 2: a paid send names its approval */ }); assert.equal(r.status, 400); assert.match(r.json.error, /No API key is saved/);   // quote accepted, key missing: still nothing sent
    r = await send({ confirm: 'send', provider: 'tein', quote: q.quoteId }); assert.match(r.json.error, /price was not confirmed/);   // used up
  });
  await t.test('quotes name the unit and the source for every provider', async () => {
    const h = (await b.api(`/api/drafts/${d.id}/quote?provider=higgsfield`)).json; assert.deepEqual([h.amount, h.unit, h.text, h.live], [36, 'credits', '36 credits', false]); assert.match(h.source, /Not read live/); assert.equal(h.provider.id, 'higgsfield'); assert.equal(h.resolution, '480p');
    const tv = (await b.api(`/api/drafts/${d.id}/quote?provider=topview`)).json; assert.deepEqual([tv.amount, tv.unit], [8.16, 'credits']); assert.match(tv.provider.hint, /720p/);
    const m = (await b.api(`/api/drafts/${d.id}/quote?provider=magnific`)).json; assert.deepEqual([m.amount, m.unit, m.text, m.live, m.canSend, m.provider.mode], [2880, 'credits', '2880 credits', false, false, 'api']); assert.match(m.source, /Not read live: saved rate/);   // D118: Magnific sends; signed out, its price is the saved rate
    const o = (await b.api(`/api/drafts/${d.id}/quote?provider=openart`)).json; assert.equal(o.text, null); assert.equal(o.canSend, false); assert.equal(o.provider.mode, 'export');
    const f = (await b.api(`/api/drafts/${d.id}/quote?provider=tein&kind=finalize&resolution=1080p`)).json; assert.match(f.problems[0], /not sent from the editor/);
  });
  await t.test('the switch turns it off again and a draft for an export-only provider is never sent', async () => {
    const ex = await makeDraft(b, { approve: { provider: 'openart' } }), q = (await b.api(`/api/drafts/${ex.id}/quote?provider=openart`)).json, r = await b.api(`/api/drafts/${ex.id}/send`, 'POST', { confirm: 'send', quote: q.quoteId }); assert.equal(r.status, 400); assert.match(r.json.error, /export package/);
    assert.deepEqual((await b.api('/api/sending', 'POST', { on: false })).json, { on: false, locked: false }); assert.equal((await send({ confirm: 'send' })).status, 403);
  });
});


test('providers: list, sign-in state, and the choice is remembered per project', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  const l = (await b.api('/api/providers')).json; assert.equal(l.default, 'higgsfield'); assert.deepEqual(l.providers.map((p) => [p.id, p.mode, p.auth.set]), [['higgsfield', 'api', false], ['topview', 'api', false], ['tein', 'api', false], ['comfyui', 'local', COMFY_HERE], ['magnific', 'api', false], ['openart', 'export', false], ['export', 'export', false]]);   /* ADR 0021: the core's export package last */   /* D118: Magnific sends through its sign-in, OpenArt is signed in but export only */   // round 11 (D82); D99: a fresh config counts as set up only where this computer's default folder is there
  assert.ok(!JSON.stringify(l).includes('sk_'));
  const f = path.join(ROOT, 'projects', 'midnight-courier-2', 'provider.json'), had = fs.existsSync(f) ? fs.readFileSync(f) : null; t.after(() => { if (had) fs.writeFileSync(f, had); else fs.rmSync(f, { force: true }); }); fs.rmSync(f, { force: true });
  assert.equal((await b.api('/api/projects/midnight-courier-2/provider')).json.provider, 'higgsfield');
  assert.equal((await b.api('/api/projects/midnight-courier-2/provider', 'PUT', { provider: 'topview' })).json.provider, 'topview');
  assert.equal((await b.api('/api/projects/midnight-courier-2/provider')).json.provider, 'topview');
  assert.equal((await b.api('/api/projects/midnight-courier-2/provider', 'PUT', { provider: 'nope' })).status, 400);
  assert.equal((await b.api('/api/providers/higgsfield/check', 'POST', {})).json.off, true);
});

test('a draft with a fixed reference video uses that exact file and keeps its prompt as written', async (t) => {
  const b = await startBridge({ TEIN_SEND: '0', TEIN_NETWORK: '0' }); t.after(b.stop);
  const r = await b.api('/api/drafts', 'POST', { page: 'projects/midnight-courier-2/index.html', look: 'sketch', take: { seconds: 12 }, directions: { general: '', scenes: [] }, project: {}, fixedBlockout: true }), id = r.json.id; b.made.push(id);
  const fixed = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(3000, 9)]); fs.writeFileSync(path.join(b.drafts, id, 'blockout-fixed.mp4'), fixed);
  const PROMPT = 'GOAL: a 12-second take.\n@Video1 - camera reference. @Image1 - the pilot.'; await b.api(`/api/drafts/${id}/prompt`, 'PUT', PROMPT);
  const ap = (await b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 12, look: 'sketch', prompt: PROMPT, provider: 'higgsfield' })).json; assert.equal(ap.approved.prompt, PROMPT, 'no lead line is put in front');
  const ex = await b.api(`/api/drafts/${id}/export`, 'POST', { provider: 'higgsfield' }); assert.equal(ex.status, 200, JSON.stringify(ex.json));
  assert.deepEqual(fs.readFileSync(path.join(b.drafts, id, 'export', 'blockout.mp4')), fixed, 'the fixed file goes out, nothing is rendered'); assert.equal(fs.readFileSync(path.join(b.drafts, id, 'export', 'prompt.txt'), 'utf8'), PROMPT);
});

test('the export package writes everything and sends nothing', { timeout: 600000 /* D116: two real 30-s renders, 25 to 150 s each measured on cube (22.11.2026) */ }, async (t) => {
  const b = await startBridge({ TEIN_SEND: '0', TEIN_NETWORK: '0' }); t.after(b.stop);
  const d = await makeDraft(b, { seconds: 30 }), r = await b.api(`/api/drafts/${d.id}/export`, 'POST', { provider: 'topview' });
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.sent, false); assert.equal(r.json.folder, path.join(b.drafts, d.id, 'export'));   // D116: each test helper has its own drafts folder
  const out = path.join(b.drafts, d.id, 'export'), files = r.json.files; assert.deepEqual(files, ['README.txt', 'prompt.txt', 'request.json', 'manifest.json' /* D120: the manifest the package was built from */, 'blockout.mp4', 'refs/01-rider.jpg']);
  for (const f of files) assert.ok(fs.statSync(path.join(out, f)).size > 0, f);
  assert.ok(fs.statSync(path.join(out, 'blockout.mp4')).size > 50000, 'a real video'); assert.ok(fs.readFileSync(path.join(out, 'blockout.mp4')).subarray(4, 8).toString() === 'ftyp');
  const prompt = fs.readFileSync(path.join(out, 'prompt.txt'), 'utf8'); assert.match(prompt, /<<<Video1>>>/); assert.doesNotMatch(prompt, /@video1|@image1/i);
  const req = JSON.parse(fs.readFileSync(path.join(out, 'request.json'), 'utf8')); assert.equal(req.sent, false); assert.equal(req.provider, 'topview'); assert.deepEqual(req.files.map((f) => f.tag), ['<<<Video1>>>', '<<<Image1>>>']); assert.equal(req.request.rest.body.model, 'Seedance 2.5'); assert.equal(req.price.unit, 'credits'); assert.ok(!JSON.stringify(req).match(/Bearer (?!…REDACTED)/));
  assert.match(fs.readFileSync(path.join(out, 'README.txt'), 'utf8'), /Nothing was sent, nothing was charged/);
  const st = (await b.api(`/api/drafts/${d.id}`)).json; assert.equal(st.sending, false); assert.equal(st.job, null); assert.equal(st.status, null, 'the export leaves no send status behind');
  // a second export for another provider replaces the folder; D116 A1: with a 12-s window from 7 s the really rendered 30-s take is cut to 12.0 s
  // (one render in this test for both, so the full suite renders no more than before)
  assert.equal((await b.api(`/api/drafts/${d.id}/window`, 'PUT', { start: 7, len: 12 })).status, 200);
  const r2 = await b.api(`/api/drafts/${d.id}/export`, 'POST', { provider: 'higgsfield' });
  { const small = path.join(out, 'blockout.mp4'), full = path.join(b.drafts, d.id, 'blockout-full.mp4'), probe = (f, e) => String(spawnSync('ffprobe', ['-v', 'error', ...e, '-of', 'csv=p=0', f]).stdout);
    const n = parseInt(probe(small, ['-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames']), 10), dur = +probe(small, ['-show_entries', 'format=duration']).trim();
    const ssim = (bt) => { const x = spawnSync('ffmpeg', ['-v', 'info', '-i', small, '-ss', String(bt), '-i', full, '-frames:v', '1', '-lavfi', '[0:v]scale=432:240,format=gray[x];[1:v]scale=432:240,format=gray[y];[x][y]ssim', '-f', 'null', '-'], { encoding: 'utf8' }); return +(/All:([\d.]+)/.exec(x.stderr) || [])[1]; };
    const s7 = ssim(7), s0 = ssim(0); console.log(`# D116 A1 rendered: blockout.mp4 ${dur} s, ${n} frames; first frame against the take at 7 s ${s7}, at 0 s ${s0}`);
    assert.equal(n, 288, 'A1: 12.0 s = 288 frames'); assert.ok(Math.abs(dur - 12) <= 1 / 24, String(dur)); assert.ok(s7 > 0.95 && s7 > s0, 'it starts at 7 s');
    const pk = JSON.parse(fs.readFileSync(path.join(out, 'request.json'), 'utf8')); assert.deepEqual([pk.duration, pk.window], [12, { start: 7, len: 12, take: 30 }]); } assert.equal(r2.status, 200); assert.match(fs.readFileSync(path.join(out, 'prompt.txt'), 'utf8'), /@Video1/); assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'request.json'), 'utf8')).request.mcp.tool, 'generate_video');
});

// fork: the "Export video" button of the editor
