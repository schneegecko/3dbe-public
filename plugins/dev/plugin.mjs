// 3DBE dev (ADR 0021): Higgsfield, Topview, ComfyUI, Magnific and OpenArt for the 3DBE core. The core calls register(core)
// once at start; everything here reaches the core only through that API.
import * as higgs from './providers/higgsfield.mjs';
import * as topview from './providers/topview.mjs';
import * as comfy from './providers/comfyui.mjs';
import * as comfyRun from './providers/comfyrun.mjs';
import * as magnific from './providers/magnific.mjs';
import * as openart from './providers/openart.mjs';
import * as local from './local.mjs';
import { providers as P } from './core.mjs';

// where a provider keeps its jobs (the warning before a second paid send names it)
higgs.adapter.where = 'your generations at Higgsfield';
topview.adapter.where = 'the Topview board';
magnific.adapter.where = 'your Magnific library';

// the draft page names the local run from this (ADR 0021: the core's draft.js knows no provider by name)
// H3 lengths: 17k+5 frames at 24 fps, 124 to 362 frames (5.17 to 15.08 s), D94, D95
comfyRun.adapter.ui = { name: 'ComfyUI', model: 'MiniMax H3', short: 'H3', grid: { fps: 24, step: 17, off: 5, min: 124, max: 362 }, sizes: [['480p', '480p · 864 × 480'], ['720p', '720p · 1280 × 736']] };

// OpenArt keeps the export package and gets the sign-in of its MCP server (auth, check); see providers/openart.mjs
const openartAdapter = { ...P.exportOnly('openart', 'OpenArt', 'Sign-in only for now: sending is still by export package. OpenArt publishes the arguments of its video tools only to a signed-in account; Check in Settings reads them so the send path can be built.'), auth: openart.auth, check: openart.check };

export function register(core) {
  // the order of v0.16.1: Higgsfield, Topview, (Tein, core 30), ComfyUI, Magnific, OpenArt
  core.addProvider(higgs.adapter, { order: 10 });
  core.addProvider(topview.adapter, { order: 20 });
  core.addProvider(comfyRun.adapter, { order: 40 });
  core.addProvider(magnific.adapter, { order: 50 });
  core.addProvider(openartAdapter, { order: 60 });

  core.addSignIn('higgsfield', higgs);
  core.addSignIn('magnific', magnific);
  core.addSignIn('openart', openart);

  // fork (D76): Settings saves the Topview user ID and key after Topview accepted them; the answer never holds the key
  core.addRoute('POST', '/api/providers/topview/key', async ({ req, res, p, send, body, NET, provider }) => {
    if (p.length !== 4) return send(res, 404, { error: 'not found' });
    let b; try { b = JSON.parse((await body(req)) || '{}'); } catch (e) { return send(res, 400, { error: 'The key could not be read.' }); }
    const r = await topview.saveKey(b.uid, b.key, { net: NET }); if (r.error) return send(res, r.removed ? 409 : 400, { error: r.error, refused: !!r.refused });
    return send(res, 200, { checked: r.checked, unchecked: r.unchecked, balance: r.balance, auth: await provider.auth() });
  });
  core.addRoute('DELETE', '/api/providers/topview/key', async ({ res, p, send, provider }) => {
    if (p.length !== 4) return send(res, 404, { error: 'not found' });
    await topview.removeKey(); return send(res, 200, { auth: await provider.auth() });
  });

  // fork (D77, ADR 0014): the local ComfyUI setting, its test, start and stop; the route checks the page itself (reading is open)
  core.addRoute('*', '/api/local-platforms', ({ req, res, p, needPage, send, body, self }) => comfy.route(req, res, p, { needPage, send, body, self }), { origin: false });

  // Settings > Video platforms, the partner links and the docs lines of the five (the editor loads it after its own modules)
  core.addUi('platforms-ui.js');

  core.addLocalMode({ provider: 'comfyui', label: 'ComfyUI', send: local.send, cancel: local.cancel, scrub: local.scrub, notSetUp: local.NOT_SET_UP });

  // the tags of the Cast window's preview; H3: <Picture 1> is the draft's look still, figure pictures start at 2
  // hints: the Cast window shows them on a figure's card ({h3} is the figure whose picture goes up, {n} how many have one)
  core.addCastTags('comfyui', { label: 'ComfyUI · H3', video: '<Video 1>', image: '<Picture {n}>', first: 2, max: 1, hints: {
    place: 'ComfyUI · H3 · local does not send a place picture.',
    many: 'ComfyUI · H3 · local takes a picture for one figure only (graphics memory 23.5 of 24.5 GB). {n} figures have one: H3 sends {h3}\'s, the paid providers send all.',
    one: 'ComfyUI · H3 · local: one figure with a picture per run.',
    pv: 'On H3 the look still of the draft is <Picture 1>; figure pictures start at <Picture 2>.' } });
  const others = { others: 'Tein, Magnific and OpenArt get the same lines in their own tags. Picture numbers follow the draft\'s other pictures.' };
  core.addCastTags('higgsfield', { label: 'Higgsfield', video: '@Video1', image: '@Image{n}', first: 1, max: 30, hints: others });
  core.addCastTags('topview', { label: 'Topview', video: '<<<Video1>>>', image: '<<<Image{n}>>>', first: 1, max: 30, hints: others });
}
