// A whole send through the helper, from the switch to result.mp4, with a local stand-in for Topview's API.
// It proves the provider-neutral path: quote, confirm, render, upload, submit, wait, download, the Generations card.
// No real Topview call, no cost. The blockout is really rendered (needs ffmpeg and Chrome or Edge), so this takes about a minute.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startBridge, makeDraft, standIn, ROOT } from '../../../test/helpers.mjs';

test('Topview: one 12 s draft from the editor to the Generations page', { timeout: 420000 }, async (t) => {
  const S = { polls: 0, puts: [], submit: null, wallet: true }, MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
  const tv = await standIn((c) => {
    if (c.method === 'PUT') { S.puts.push(c.bytes); return { status: 200, json: {} }; }
    if (c.path === '/result.mp4') return { status: 200, headers: { 'content-type': 'video/mp4' }, raw: MP4 };
    if (c.headers['topview-uid'] !== 'uid-test' || c.headers.authorization !== 'Bearer key-test') return { status: 200, json: { code: '401', message: 'Unauthorized' } };
    if (c.path === '/user/credit/detail') return { json: { code: '200', result: { uid: 'uid-test', remainCredit: 41.5 } } };
    if (c.path === '/v1/upload/credential') { const id = 'file-' + c.query.get('format') + '-' + (S.puts.length + 1); return { json: { code: '200', result: { fileId: id, uploadUrl: tv.url + '/put/' + id } } }; }
    if (c.path === '/v1/upload/check') return { json: { code: '200', result: true } };
    if (c.path === '/v1/common_task/omni_reference/task/submit') { if (!S.wallet) return { json: { code: '4100', message: 'Credit not enough' } }; S.submit = c.json; return { json: { code: '200', result: { taskId: 'task-77' } } }; }
    if (c.path === '/v1/common_task/omni_reference/task/query') { S.polls++; return { json: { code: '200', result: S.polls < 2 ? { status: 'processing' } : { status: 'success', costCredit: 8.16, videos: [{ status: 'success', filePath: tv.url + '/result.mp4' }] } } }; }
  });
  const b = await startBridge({ S3DBE_TEST: '1', TOPVIEW_API_BASE: tv.url, TOPVIEW_UID: 'uid-test', TOPVIEW_API_KEY: 'key-test', TEIN_SEND: '1', TEIN_NETWORK: '1' });
  t.after(async () => { await b.stop(); await tv.close(); });

  const list = (await b.api('/api/providers')).json.providers.find((p) => p.id === 'topview'); assert.equal(list.auth.set, true); assert.ok(!JSON.stringify(list).includes('key-test'), 'the key never reaches the page');
  assert.deepEqual(await (await b.api('/api/providers/topview/check', 'POST', {})).json, { ok: true, balance: 41.5 });
  const d = await makeDraft(b, { seconds: 30 /* D120 round 4 (F7): the take of the draft is the take of its project (30 s); a whole take is measured before it goes up */, approve: { provider: 'topview', seconds: 30, prompt: '@Video1 is a coarse-blockout generation reference. Follow its camera exactly. @image1 is the rider. A courier rides through a wet street at night, neon reflections, hard cuts as in the blockout.' } }), send = (q) => b.api(`/api/drafts/${d.id}/send`, 'POST', { confirm: 'send', provider: 'topview', quote: q, approval: d.state.approvalHash /* D116 round 2: a paid send names its approval */ });
  assert.equal((await b.api('/api/sending', 'POST', { on: true })).json.on, true);
  const q = (await b.api(`/api/drafts/${d.id}/quote?provider=topview`)).json; assert.deepEqual([q.text, q.canSend, q.problems], ['20.4 credits', true, []]);

  // an empty wallet: the provider refuses, nothing is charged, the draft says why
  S.wallet = false; assert.equal((await send(q.quoteId)).status, 200);
  let st; for (let i = 0; i < 240; i++) { await new Promise((ok) => setTimeout(ok, 1000)); st = (await b.api(`/api/drafts/${d.id}`)).json; if (!st.sending) break; }
  assert.match(st.error, /Not enough credits in the Topview API wallet\. Nothing was charged\./); assert.equal(st.result, false); assert.equal(st.job, null);

  // with credits: the send goes through
  S.wallet = true; S.puts.length = 0; const q2 = (await b.api(`/api/drafts/${d.id}/quote?provider=topview`)).json; assert.equal((await send(q2.quoteId)).status, 200);
  for (let i = 0; i < 300; i++) { await new Promise((ok) => setTimeout(ok, 1000)); st = (await b.api(`/api/drafts/${d.id}`)).json; if (st.result || st.error) break; }
  assert.equal(st.error, null); assert.equal(st.result, true);
  assert.deepEqual({ ...S.submit, prompt: 0, inputImages: S.submit.inputImages.map((x) => x.name), inputVideos: S.submit.inputVideos.map((x) => x.name) }, { model: 'Seedance 2.5', prompt: 0, inputImages: ['Image1'], inputVideos: ['Video1'], aspectRatio: '16:9', resolution: 480, duration: 30, generatingCount: 1 });
  assert.match(S.submit.prompt, /<<<Video1>>>/); assert.doesNotMatch(S.submit.prompt, /@video1|@image1/i);
  assert.equal(S.puts.length, 2); assert.ok(S.puts[0] > 50000, 'the rendered blockout was uploaded');
  assert.deepEqual(fs.readFileSync(path.join(b.drafts, d.id, 'result.mp4')), MP4);
  assert.deepEqual([st.job.id, st.job.via, st.job.provider, st.job.cost, st.job.unit], ['task-77', 'rest', 'topview', 8.16, 'credits']);
  const card = (await b.api(`/api/drafts/${d.id}/card`)).json; assert.deepEqual([card.provider, card.providerLabel, card.unit, card.cost, card.canFinalize, card.status], ['topview', 'Topview', 'credits', 8.16, false, 'ready']);
  // Topview cannot finalize: the quote says so and the send is refused before anything is charged
  const f = (await b.api(`/api/drafts/${d.id}/quote?provider=topview&kind=finalize&resolution=1080p`)).json; assert.match(f.problems.join(' '), /Topview cannot finalize a draft/); assert.equal(f.canSend, false);
  const log = fs.readFileSync(path.join(b.drafts, d.id, 'send-log.txt'), 'utf8'); assert.match(log, /Sent to Topview as job task-77/); assert.ok(!log.includes('key-test'));
});
