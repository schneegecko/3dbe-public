// Settings > Video platforms (fork file, fork.8, D74 to D79, ADR 0014). tein-ui.js loads it with the Settings styles on
// the first open and puts its one live element under the Tein box: Higgsfield, Magnific and OpenArt (sign in, check, sign out;
// OpenArt still sends by export package), Topview (user ID
// and API key, test, replace, remove), and under LOCAL the ComfyUI address with its
// workflow and a Test. All setup lives here; the draft page only chooses a provider and links back here.
// Secrets: a key goes from its field straight to the local helper and the field is emptied; the page only ever gets
// "set", the last four characters and where the key comes from. The buttons act at once (Cancel of Settings does not undo them).
import { affHTML, esc as escL } from '../../links.js';   // fork (D138): marked affiliate links; a provider without one gets no line
// D156: the partner links of Higgsfield, Topview and Magnific moved back into the core's links.js (one list for all)
// ComfyUI has no affiliate programme: the two channels the local setup of this fork builds on
export const COMFY = [
  { what: 'the optimised ComfyUI build', who: 'Dr. Furkan Gözükara (SECourses)', url: 'https://www.youtube.com/@SECourses' },
  { what: 'the Ultra workflows', who: 'Aitrepreneur', url: 'https://www.youtube.com/@Aitrepreneur' },
];
const channels = () => COMFY.map((c) => `${escL(c.what)} by <a href="${escL(c.url)}" target="_blank" rel="noopener">${escL(c.who)}</a>`).join(' and ');
/** the two ComfyUI channels as one paragraph (plain links, no affiliate) */
export function comfyHTML() { return `<p class="aff" data-aff-line="comfyui">ComfyUI has no affiliate programme. This setup builds on two channels worth following: ${channels()}.</p>`; }
/** the docs page (docs-ui.js) adds this under "No account yet?" */
export function docsHTML() { return `<p>ComfyUI has no affiliate programme. Two channels the local setup builds on: ${channels()}.</p>`; }
export function mountPlatforms({ api, esc, row, box, changed }) {
  const el = document.createElement('div'); el.id = 'tsPlat';
  let provs, down = false, local = null, localErr = null;
  const siNew = () => ({ msg: '', err: false, out: false, url: null, iv: null }), hf = siNew(), tv = { msg: '', err: false, entry: false, del: false }, cf = { msg: '', err: false, result: null, busy: false };
  // fork (D118): one box and one set of handlers for the providers with a browser sign-in; k = id prefix (pfHfIn, pfHfCheck, pfHfOut, pfHfKeep, pfHfMsg)
  const SI = { higgsfield: { k: 'Hf', s: hf, label: 'Higgsfield', site: 'higgsfield.ai', note: ', and spends your plan credits, never the dollar balance of the API.' },
    magnific: { k: 'Mg', s: siNew(), label: 'Magnific', site: 'magnific.com', hint: 1, note: ', and spends the credits of your Magnific account only when you confirm a send.' },
    openart: { k: 'Oa', s: siNew(), label: 'OpenArt', site: 'openart.ai', hint: 1, byExport: 1, note: '. Signing in and Check cost nothing.' } };
  const $ = (q) => el.querySelector(q), auth = (id) => ((provs && provs.providers.find((p) => p.id === id)) || {}).auth || {}, prov = (id) => (provs && provs.providers.find((p) => p.id === id)) || null;
  const st = (cls, text) => `<span class="st ${cls}">${text}</span>`, msg = (id, o) => `<p class="m${o.err ? ' err' : ''}" id="${id}" role="status">${esc(o.msg)}</p>`;
  const tell = () => { window.dispatchEvent(new CustomEvent('platforms-change')); if (changed) changed(); };   // the cog's dot and the draft page's chip

  const siBox = (id) => { const c = SI[id], s = c.s, K = 'pf' + c.k, a = auth(id), on = !!a.set, p = prov(id);
    return box(c.label, row('Status', st(on ? 'ok' : down ? 'bad' : '', on ? 'Signed in' + (a.since ? ' · since ' + esc(new Date(a.since).toLocaleDateString()) : '') + (c.byExport ? ' · sending by export package' : '') : down ? 'The local helper is not running.' : 'Not signed in.'))
      + (down ? '' : row('Account', `<div class="r">${on ? `<button id="${K}Check">Check</button><button class="red" id="${K}Out">${s.out ? 'Yes, sign out' : 'Sign out'}</button>${s.out ? `<button id="${K}Keep">Stay signed in</button>` : ''}` : `<button class="blue" id="${K}In">Sign in</button>`}</div>`))
      + (c.byExport ? row('Sending', `<p>Still by export package: in Generate, choose ${c.label} and press Export package. You upload its files in ${c.label} yourself; nothing is sent or charged from the editor.</p>`) : '')
      + row('', msg(K + 'Msg', s) + (s.url ? `<p>The sign-in page did not open? <a href="${esc(s.url)}" target="_blank" rel="noopener">Open it again</a></p>` : '')
        + `<p>${s.out ? `This removes the sign-in token from this computer. Your ${c.label} account and its credits stay as they are.` : `You sign in on ${c.site} in your browser. The editor keeps only the sign-in token, outside this project folder${c.note}`} <a href="https://${c.site}" target="_blank" rel="noopener">${c.site}</a></p>${c.hint && p && p.hint ? `<p class="m">${esc(p.hint)}</p>` : ''}${affHTML(id)}`)); };

  const tvBox = () => { const a = auth('topview'), on = !!a.set, entry = !down && (!on || (tv.entry && a.from !== 'env'));
    const src = { editor: 'saved in this editor', file: 'from the Topview skill', env: 'from the environment' }[a.from] || '';
    return box('Topview', row('Status', st(on ? 'ok' : down ? 'bad' : '', on ? `User ID ${a.uid4 ? '••' + esc(a.uid4) : 'set'} · API key ${a.last4 ? '••' + esc(a.last4) : 'set'} · ${esc(src)}` : down ? 'The local helper is not running.' : 'Not connected.'))
      + (entry ? row('User ID', '<input id="pfTvUid" type="text" autocomplete="off" spellcheck="false" placeholder="Your Topview user ID">', 'pfTvUid')
        + row('API key', `<input id="pfTvKey" type="password" autocomplete="off" spellcheck="false" placeholder="Your Topview API key"><p class="m">Both are on topview.ai/api-settings. The helper checks them with Topview (a free balance read) and keeps them on this computer only, never in the project or in this page.</p><div class="r"><button class="blue" id="pfTvSave">${on ? 'Save new key' : 'Connect Topview'}</button>${on ? '<button id="pfTvCancel">Cancel</button>' : ''}</div>`, 'pfTvKey') : '')
      + (on && !entry ? row('Key', `<div class="r"><button id="pfTvTest">Check</button>${a.from !== 'env' ? '<button id="pfTvReplace">Replace key</button>' : ''}${a.from === 'editor' ? `<button class="red" id="pfTvDel">${tv.del ? 'Yes, remove the key' : 'Remove key'}</button>${tv.del ? '<button id="pfTvKeep">Keep it</button>' : ''}` : ''}</div>`) : '')
      + row('', msg('pfTvMsg', tv) + `<p>${tv.del ? 'This deletes the user ID and key from this computer. The key stays valid on topview.ai until you change it there.' : a.from === 'file' ? 'Read from the sign-in of the Topview skill on this computer. Replace key saves your own key in this editor; the skill\'s file is not changed.' : a.from === 'env' ? 'From TOPVIEW_UID and TOPVIEW_API_KEY in the environment. Change them there.' : 'Topview bills its own API credit wallet, not the Ultra credits of the app.'} <a href="https://www.topview.ai/api-settings" target="_blank" rel="noopener">topview.ai/api-settings</a></p>${affHTML('topview')}`)); };


  const cfBox = () => { const c = local, r = cf.result;
    if (!c) return box('ComfyUI (Furkan) · H3', row('Status', st('bad', esc(localErr || 'The local helper is not running.'))));
    const need = (c.needs && c.needs[c.workflow]) || { models: [], nodes: [] }, mark = (f) => (f === true ? '<b class="ok">found</b>' : f === false ? '<b class="bad">missing</b>' : r && r.reachable ? '<b class="bad">not listed</b>' : '<span class="m">not tested</span>');
    const found = (list, key, val) => (r && r.reachable ? (r[list].find((x) => x[key] === val) || {}).found : undefined);
    const status = cf.busy ? st('', 'Asking ComfyUI…') : r ? (r.reachable ? st(r.ok ? 'ok' : 'bad', `Reachable · ComfyUI ${esc(r.version || '?')}${r.device ? ' · ' + esc(r.device) : ''} · ${r.ok ? 'all H3 parts found' : esc(r.reason || 'something is missing')}`) : st('bad', 'Not reachable: ' + esc(r.reason || ''))) : st('', c.saved ? 'Saved · not tested yet' : 'Not set up yet · the default is shown');
    // fork.9 (D83 to D85, ADR 0015): the start folder of this computer, the state of the process, Start and Stop (Stop only for a ComfyUI 3DBE started)
    const ps = (c.process || {}).state, pst = st(/ours|yours/.test(ps) ? 'ok' : ps === 'other' ? 'bad' : '', { ours: 'Running · started by 3DBE', yours: 'Running · started by you', starting: 'Starting…', off: 'Not running', other: 'The port answers, but not like ComfyUI', remote: 'On another computer' }[ps] || 'Unknown'), ls = c.lastStart && !c.lastStart.ok && !/ours|yours/.test(ps) ? `<p class="m err">${esc(c.lastStart.error)}</p>` : '';
    return '<h5 class="lochd">Local</h5>' + box('ComfyUI (Furkan) · H3', row('Status', status)
      + row('Address', `<input id="pfCfAddr" type="text" autocomplete="off" spellcheck="false" value="${esc(c.address)}" placeholder="${esc(c.defaults.address)}"><p class="m">Default ${esc(c.defaults.address)}. http or https with a port, no user name or password. The helper asks only the address you save here.</p>`, 'pfCfAddr')
      + row('Workflow', `<select id="pfCfWf">${c.workflows.map((w) => `<option${w === c.workflow ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select>`, 'pfCfWf')
      + row('Start folder', `<input id="pfCfRoot" type="text" autocomplete="off" spellcheck="false" value="${esc(c.root || c.rootSaved || '')}" placeholder="${esc(c.rootDefault || '')}"><p class="m">${c.rootError ? '<b class="bad" style="color:#ff8d8b">The saved folder cannot be used: ' + esc(c.rootError) + ' Generate starts nothing until you fix or clear it.</b> ' : ''}${c.rootDefault ? 'Default here: ' + esc(c.rootDefault) + '. ' : ''}3DBE starts ComfyUI from this folder with fixed settings.</p>`, 'pfCfRoot')
      + row('Free VRAM', `<input id="pfCfVram" type="text" inputmode="decimal" value="${esc(c.reserveVram == null ? 6 : c.reserveVram)}"><p class="m">GB kept free for this computer when 3DBE starts ComfyUI (0 to 16, default 6).</p>`, 'pfCfVram')
      + row('Setting', `<div class="r"><button class="blue" id="pfCfSave">Save</button><button id="pfCfTest">Check</button></div>`)
      + row('ComfyUI', `${pst}<div class="r"><button id="pfCfStart"${c.root && ps === 'off' ? '' : ' disabled'}>Start ComfyUI</button><button id="pfCfStop"${ps === 'ours' ? '' : ' disabled'}>Stop ComfyUI</button></div>${ls}`)
      + row('Needs', `<ul class="mods">${need.nodes.map((n) => `<li>${mark(found('nodes', 'name', n))} <span><code>${esc(n)}</code> <span class="m">custom node</span></span></li>`).join('')}${need.models.map((m) => `<li>${mark(found('models', 'file', m.file))} <span><code>${esc(m.file)}</code> <span class="m">${esc(m.folder)}</span></span></li>`).join('')}</ul>`)
      + row('', msg('pfCfMsg', cf) + '<p>Generate starts ComfyUI when nothing answers and leaves it running. Stop ends only a ComfyUI started by 3DBE, never one started by you. Kept on this computer, outside the project.</p>' + comfyHTML())); };

  const render = () => {
    const keep = {}; for (const i of el.querySelectorAll('input, select')) keep[i.id] = i.value; const had = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
    el.innerHTML = `<div data-pf="higgsfield">${siBox('higgsfield')}</div><div data-pf="topview">${tvBox()}</div><div data-pf="magnific">${siBox('magnific')}</div><div data-pf="openart">${siBox('openart')}</div><div data-pf="comfyui">${cfBox()}</div>`;
    for (const [id, v] of Object.entries(keep)) { const i = $('#' + id); if (i && v != null && id !== 'pfTvKey') i.value = v; }   // a typed key never survives a redraw
    if (had && $('#' + had)) $('#' + had).focus();
    wire(); };
  const say = (o, text, err) => { o.msg = text; o.err = !!err; render(); };
  const wire = () => {
    const on = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
    // Higgsfield, Magnific, OpenArt (fork D118): the same sign-in for each (OAuth 2.1 with PKCE through the helper)
    for (const [id, c] of Object.entries(SI)) { const s = c.s, K = 'pf' + c.k, base = '/api/providers/' + id;
      on(K + 'In', async () => { say(s, 'Opening the ' + c.label + ' sign-in…'); try { const r = await api(base + '/connect', 'POST', {}); if (!/^https?:\/\//.test(r.url || '')) throw new Error('the helper gave no sign-in address');
        s.url = r.url; window.open(r.url, '_blank', 'noopener'); say(s, 'Sign in on the page that just opened. This box updates by itself.'); watch(id); } catch (e) { s.url = null; say(s, 'Could not start the sign-in: ' + e.message, true); } });
      on(K + 'Check', async () => { say(s, 'Checking…'); try { const r = await api(base + '/check', 'POST', {}); say(s, r.ok ? 'Works. Nothing was charged.' + (r.balance != null ? ' Balance: ' + r.balance + ' credits' + (r.plan ? ' (' + r.plan + ' plan)' : '') + '.' : '')
        + (r.tools != null ? ` ${c.label} lists ${+r.tools} tools, ${+r.found} of the ${+r.needed} a send needs.` + (r.saved ? ' The list was saved on this computer, outside the project.' : '') : '') : (r.reason || 'Not accepted.'), !r.ok); } catch (e) { say(s, e.message, true); } });
      on(K + 'Out', async () => { if (!s.out) { s.out = true; return say(s, ''); } s.out = false; try { const left = await api(base + '/connect', 'DELETE'); await load(); say(s, left && left.set ? 'Sign out did not finish: a sign-in token is still saved. Try again.' : 'Signed out. The sign-in token was removed from this computer.', !!(left && left.set)); tell(); } catch (e) { say(s, 'Could not sign out: ' + e.message, true); } });
      on(K + 'Keep', () => { s.out = false; say(s, ''); }); }
    // Topview: user ID and key from the fields straight to the helper, which checks them with Topview before it saves them
    const tvSave = async () => { const u = $('#pfTvUid'), k = $('#pfTvKey'); if (!u.value.trim() || !k.value.trim()) return say(tv, 'Paste the user ID and the API key first.', true);
      say(tv, 'Checking with Topview…'); const body = { uid: u.value, key: k.value }; k.value = '';
      try { const r = await api('/api/providers/topview/key', 'POST', body); body.key = ''; tv.entry = false; await load(); if ($('#pfTvUid')) $('#pfTvUid').value = '';
        say(tv, r.checked ? 'Saved. Topview accepted the key.' + (r.balance != null ? ' API wallet: ' + r.balance + ' credits.' : '') + ' Nothing was charged.' : 'Saved, but it could not be checked with Topview just now (' + (r.unchecked || 'no answer') + ').'); tell(); }
      catch (e) { body.key = ''; say(tv, e.message, true); } };
    on('pfTvSave', tvSave); for (const id of ['pfTvUid', 'pfTvKey']) { const i = $('#' + id); if (i) i.onkeydown = (e) => { if (e.key === 'Enter') tvSave(); }; }
    on('pfTvCancel', () => { tv.entry = false; say(tv, ''); });
    on('pfTvReplace', () => { tv.entry = true; tv.del = false; say(tv, ''); const u = $('#pfTvUid'); if (u) u.focus(); });
    on('pfTvTest', async () => { say(tv, 'Checking…'); try { const r = await api('/api/providers/topview/check', 'POST', {}); say(tv, r.ok ? 'Connected.' + (r.balance != null ? ' API wallet: ' + r.balance + ' credits.' : '') + ' Nothing was charged.' : (r.reason || 'Not accepted.'), !r.ok); } catch (e) { say(tv, 'Could not test: ' + e.message, true); } });
    on('pfTvDel', async () => { if (!tv.del) { tv.del = true; return say(tv, ''); } tv.del = false; try { const left = ((await api('/api/providers/topview/key', 'DELETE')) || {}).auth || {}; await load(); say(tv, !left.set ? 'The user ID and key were removed from this computer.' : 'The key saved in this editor was removed. Topview still uses the key ' + (left.from === 'env' ? 'from TOPVIEW_UID and TOPVIEW_API_KEY in the environment.' : 'from the sign-in of the Topview skill on this computer.')); tell(); /* review (M4): the real result and what is still in use */ } catch (e) { say(tv, 'Could not remove: ' + e.message, true); } });
    on('pfTvKeep', () => { tv.del = false; say(tv, ''); });
    // ComfyUI: Save the setting, then Test asks the saved address (the helper never takes an address from the Test call)
    const a = $('#pfCfAddr'), w = $('#pfCfWf'), t = $('#pfCfTest'), rt = $('#pfCfRoot');
    const fresh = () => { if (!t || !local) return; const same = local.saved && a.value.trim().replace(/\/+$/, '') === local.address && w.value === local.workflow && (!rt || rt.value.trim() === (local.root || '')); t.disabled = !same || cf.busy; t.title = same ? 'Asks ComfyUI at the saved address. Nothing is generated.' : 'Save the address first'; };
    if (a) { a.oninput = fresh; w.onchange = fresh; if (rt) { rt.oninput = fresh; rt.onkeydown = (e) => { if (e.key === 'Enter') $('#pfCfSave').click(); }; } a.onkeydown = (e) => { if (e.key === 'Enter') $('#pfCfSave').click(); }; fresh(); }
    on('pfCfSave', async () => { const b = { address: a.value, workflow: w.value }; if (rt && rt.value.trim() !== (local.root || '')) b.root = rt.value; const vr = $('#pfCfVram'); if (vr && vr.value.trim() !== String(local.reserveVram == null ? 6 : local.reserveVram)) b.reserveVram = vr.value.trim();   // fork.9: the start folder and the free VRAM only when changed
      try { local = (await api('/api/local-platforms/comfyui', 'PUT', b)).comfyui; cf.result = null; say(cf, 'Saved. Press Check to ask ComfyUI.'); $('#pfCfAddr').value = local.address; $('#pfCfRoot').value = local.root || ''; tell(); } catch (e) { say(cf, e.message, true); } });
    const lp = async (u, t) => { say(cf, t); try { const r = await api('/api/local-platforms/comfyui/' + u, 'POST', {}); local = r.comfyui || local; say(cf, r.stopped ? 'Stopped.' : r.reason || ''); follow(); tell(); } catch (e) { say(cf, e.message, true); } };
    on('pfCfStart', () => lp('start', 'Starting ComfyUI… up to three minutes.')); on('pfCfStop', () => lp('stop', 'Stopping ComfyUI…'));
    on('pfCfTest', async () => { cf.busy = true; cf.result = null; say(cf, ''); try { cf.result = await api('/api/local-platforms/comfyui/test', 'POST', {}); cf.busy = false; say(cf, cf.result.ok ? 'ComfyUI runs and has everything the H3 workflow needs.' : cf.result.reachable ? 'ComfyUI runs, but something the H3 workflow needs is missing.' : '', !cf.result.ok && cf.result.reachable); } catch (e) { cf.busy = false; say(cf, 'Could not test: ' + e.message, true); } });
  };
  // fork.9: while ComfyUI starts, read its state every 2 s (at most 200 s)
  let fiv; const follow = () => { clearInterval(fiv); const t0 = Date.now(); fiv = setInterval(async () => { if (((local || {}).process || {}).state !== 'starting' || Date.now() - t0 > 2e5) { clearInterval(fiv); return tell(); } try { local = (await api('/api/local-platforms')).comfyui; render(); } catch (e) {} }, 2000); };
  const watch = (id) => { const c = SI[id], s = c.s; clearInterval(s.iv); const t0 = Date.now();
    s.iv = setInterval(async () => { if (Date.now() - t0 > 600000) return clearInterval(s.iv); try { provs = await api('/api/providers'); if (auth(id).set) { clearInterval(s.iv); s.url = null; say(s, 'Signed in to ' + c.label + '. Nothing was charged.'); tell(); } } catch (e) {} }, 2500); };
  async function load() {
    const [p, l] = await Promise.all([api('/api/providers').then((x) => ({ x }), (e) => ({ e })), api('/api/local-platforms').then((x) => ({ x }), (e) => ({ e }))]);
    if (p.x) { provs = p.x; down = false; } else { provs = null; down = true; }
    if (l.x) { local = l.x.comfyui; localErr = null; } else { local = null; localErr = down ? null : l.e.message; }
    render(); }
  render();
  return { el, load,
    clear() { const k = $('#pfTvKey'); if (k) k.value = ''; tv.entry = false; tv.del = false; for (const c of Object.values(SI)) c.s.out = false; },
    focus(id) { const b = $(`[data-pf="${id}"]`); if (!b) return; b.scrollIntoView({ block: 'start' }); const f = b.querySelector('input, button'); if (f) f.focus({ preventScroll: true }); } };
}
