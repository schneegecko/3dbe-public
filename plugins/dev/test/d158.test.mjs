// D158 (Masterprompt 1 AK11 to AK17, Masterprompt 4 AK15): the model choice of Higgsfield, Magnific, Topview and OpenArt, through
// the helper without a sign-in: the list, the request a HappyWan run would send (dry run), the price that is only taken live, and a
// model changed after the approval refused before anything goes out. No real provider is called. Fork file of the plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startBridge, makeDraft } from '../../../test/helpers.mjs';

const P = '@Video1 is a coarse-blockout generation reference. A courier rides at night past @image1.';
const approve = (b, id, provider, more = {}) => b.api(`/api/drafts/${id}/approve`, 'POST', { seconds: 8, look: 'sketch', prompt: P, provider, ...more });

test('D158 the lists: Higgsfield and Magnific offer HappyWan with the blockout as video, Topview and OpenArt only Seedance 2.5, ComfyUI keeps its own', { timeout: 60000 }, async (t) => {
  const b = await startBridge(); t.after(() => b.stop());
  const L = Object.fromEntries((await b.api('/api/providers')).json.providers.map((p) => [p.id, p.models.map((m) => m.id + (m.tested ? '*' : ''))]));
  assert.deepEqual(L.higgsfield, ['seedance_2_5*', 'happy_wan', 'happy_wan_prime']);
  assert.deepEqual(L.magnific, ['bytedance-seedance-pro-2.5', 'happy-wan', 'happy-wan-prime']);
  assert.deepEqual(L.topview, ['Seedance 2.5', 'HappyWan', 'HappyWan Prime'], 'D160: Topview offers HappyWan too'); assert.deepEqual(L.openart, ['seedance-2-5']); assert.deepEqual(L.comfyui, ['minimax-h3']);
  for (const p of (await b.api('/api/providers')).json.providers) for (const m of p.models) if (m.family === 'happywan') { assert.equal(m.takesVideoRef, true); assert.equal(m.finalize, false); assert.equal(m.tested, null); }
});

test('D158 a HappyWan run as Higgsfield and Magnific would get it: the model, 480p, the blockout as video reference, references in words', { timeout: 60000 }, async (t) => {
  const b = await startBridge(); t.after(() => b.stop());
  for (const [prov, model] of [['higgsfield', 'happy_wan'], ['magnific', 'happy-wan-prime'], ['topview', 'HappyWan']]) {
    const { id } = await makeDraft(b, { seconds: 8 }); assert.equal((await approve(b, id, prov, { model })).status, 200);
    const dr = (await b.api(`/api/drafts/${id}/dry-run?provider=${prov}`)).json, a = prov === 'higgsfield' ? dr.mcp.arguments.params : prov === 'magnific' ? dr.mcp.arguments : null;
    if (prov === 'higgsfield') { assert.equal(a.model, 'happy_wan'); assert.equal(a.mode, 'generate'); assert.equal(a.resolution, '480p'); assert.ok(!('draft' in a)); assert.equal(a.medias[0].role, 'video_references'); }
    else if (prov === 'topview') { const tb = dr.rest.body; assert.equal(tb.model, 'HappyWan'); assert.equal(tb.resolution, 480); assert.equal(tb.inputVideos[0].name, 'Video1');
      assert.match(tb.prompt, /^<<<Video1>>> is a coarse-blockout/, 'Topview keeps its own tag spelling'); const q = (await b.api(`/api/drafts/${id}/quote?provider=topview&model=HappyWan`)).json; assert.equal(q.amount, null); assert.match(q.source, /named no price/); continue; }
    else { assert.equal(a.slug, 'happy-wan-prime'); assert.equal(a.resolution, '480p'); assert.ok(!('promptMode' in a)); assert.equal(a.references[0].type, 'video'); }
    assert.match(a.prompt, /^video 1 is a coarse-blockout/); assert.match(a.prompt, /past image 1\./);
    const q = (await b.api(`/api/drafts/${id}/quote?provider=${prov}&model=${model}`)).json;
    assert.equal(q.amount, null, prov + ': without a sign-in there is no price, and without a price nothing is sent'); assert.match(q.source, /no price|named no price/i);
  }
});

test('D158 the model is in the manifest hash for every provider: a model changed after the price is refused before the sign-in is even asked', { timeout: 60000 }, async (t) => {
  const b = await startBridge({ TEIN_SEND: '1' }); t.after(() => b.stop()); await b.api('/api/sending', 'POST', { on: true });
  for (const [prov, a, c] of [['higgsfield', 'seedance_2_5', 'happy_wan'], ['magnific', 'happy-wan', 'bytedance-seedance-pro-2.5']]) {
    const { id } = await makeDraft(b, { seconds: 8 }); await approve(b, id, prov, { model: a });
    const q = (await b.api(`/api/drafts/${id}/quote?provider=${prov}&model=${a}`)).json; await approve(b, id, prov, { model: c });
    const st = (await b.api(`/api/drafts/${id}`)).json, r = await b.api(`/api/drafts/${id}/send`, 'POST', { confirm: 'send', provider: prov, quote: q.quoteId, approval: st.approvalHash });
    assert.equal(r.status, 409, prov + ' ' + JSON.stringify(r.json)); assert.match(r.json.error, /differs now in: .*the model/);
  }
  const { id } = await makeDraft(b, { seconds: 8 }); const r = await approve(b, id, 'topview', { model: 'happy_wan' }); assert.equal(r.status, 400, 'Topview names it "HappyWan", not happy_wan');
});
