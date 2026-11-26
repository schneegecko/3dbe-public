// Asset library on the start screen (fork file, D132 and D137, docs/specs/spec-character-library.md, docs/specs/spec-assets.md): the tab "Assets".
// An asset is made once here and brought into a scene from the Cast window ("From library"). Three sorts, as one list with filters:
// a character (pictures, a voice, videos), a location and a prop (pictures). The helper keeps everything in characters/<slug>/
// (characters.mjs; kind person or animal = character, place = location, object = prop); this file only shows it and sends files to it.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
#st .chr{display:flex;flex-direction:column;gap:14px}
#st .chr .chr-top{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
#st .chr .chr-top p{flex:1 1 200px;margin:0;color:var(--muted);font-size:13.5px}
#st .chr input[type=text],#st .chr input[type=search],#st .chr textarea,#st .chr select{min-height:34px;padding:6px 10px;border-radius:8px;background:transparent;color:inherit;border:1px solid var(--line);font:inherit;font-size:14px;box-sizing:border-box}
#st .chr textarea{min-height:34px;height:34px;max-height:160px;resize:none;width:100%;line-height:1.45;overflow:hidden;display:block}
#st #chr input[type=text],#st #chr input[type=search],#st #chr textarea,#st #chr select{background:var(--f-bg,transparent)}
#st .chr .chr-chips{display:flex;flex-wrap:wrap;gap:6px}
#st .chr .chr-chip{min-height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);font:inherit;font-size:13px;cursor:pointer}
#st .chr .chr-chip i{font-style:normal;margin-left:6px;opacity:.7} #st .chr .chr-chip[aria-pressed=true]{color:inherit;border-color:var(--line2);background:var(--panel)}
#st .chr #chrFind{flex:0 1 240px;margin-left:auto}
#st .chr .chr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
#st .chr .chr-card{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--panel);text-align:left;cursor:pointer;color:inherit;font:inherit;min-width:0}
#st .chr .chr-card:hover,#st .chr .chr-card:focus-visible,#st .chr .chr-new:focus-within{border-color:var(--line2)}
#st .chr .chr-th{aspect-ratio:4/3;border-radius:8px;background:#0006 center/cover no-repeat;display:grid;place-items:center;color:var(--muted);font-size:12.5px}
#st .chr .chr-card b{font:600 14.5px 'Space Grotesk',sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} #st .chr .chr-card small{color:var(--muted);font-size:12px}
#st .chr .chr-new{cursor:default;border-style:dashed;justify-content:center;gap:8px} #st .chr .chr-new .plus{aspect-ratio:4/3;border-radius:8px;display:grid;place-items:center;font-size:30px;color:var(--muted);background:#0003;cursor:pointer;border:0;width:100%}
#st .chr .chr-new form{display:flex;flex-direction:column;gap:6px} #st .chr .chr-new input,#st .chr .chr-new select{width:100%}
#st .chr .chr-none{color:var(--muted);font-size:13.5px;margin:0}
#st .chr .chr-det{display:flex;flex-direction:column;gap:12px}
#st .chr .chr-sort{font-size:11.5px;padding:3px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
#st .chr .chr-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px 18px;max-width:1100px}
#st .chr .chr-row{display:grid;grid-template-columns:84px 1fr;gap:10px;align-items:start;min-width:0} #st .chr .chr-row label{color:var(--muted);font-size:13px;padding-top:8px} #st .chr .chr-row input{width:100%}
#st .chr .chr-drop{border:1px dashed var(--line2);border-radius:12px;padding:12px 16px;text-align:center;color:var(--muted);font-size:13.5px;cursor:pointer} #st .chr .chr-drop.over{border-style:solid;color:inherit}
#st .chr .chr-media{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
#st .chr .chr-m{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--line);border-radius:10px;min-width:0}
#st .chr .chr-m img,#st .chr .chr-m video{width:100%;aspect-ratio:16/10;object-fit:contain;background:#0008;border-radius:6px} #st .chr .chr-m audio{width:100%;height:36px}
#st .chr .chr-m .nm{font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} #st .chr .chr-m .inf{font-size:12px;color:var(--muted)}
#st .chr .chr-m .act{display:flex;flex-wrap:wrap;gap:6px;align-items:center} #st .chr .chr-m select{min-height:30px;padding:2px 6px;font-size:12.5px}
#st .chr .chr-tag{font-size:11px;padding:2px 6px;border-radius:6px;border:1px solid var(--line2);color:var(--muted)} #st .chr .chr-tag.on{color:inherit}
#st .chr .chr-warn{font-size:12px;color:#e0a23c}
#st .chr .chr-say{font-size:13px;color:var(--muted);min-height:18px;margin:0} #st .chr .chr-say.err{color:#f07574}
#st .chr button.sm{min-height:30px;padding:0 10px;font-size:12.5px;border-radius:8px}
#st .chr #chrDel{color:#ff8a3c;border:1px solid #ff8a3c88;border-radius:8px;min-height:32px;padding:0 12px;background:transparent;font:inherit;font-size:13px;font-weight:600;cursor:pointer} #st .chr #chrDel:hover,#st .chr #chrDel:focus-visible{background:#ff8a3c22;border-color:#ff8a3c}
:root[data-theme=light] #st .chr #chrDel,:root[data-theme=sepia] #st .chr #chrDel{color:#c2410c;border-color:#c2410c88}`;
// the three sorts: what they are called, which kind the helper stores, what their fields and pictures are called
const SORTS = {
  character: { one: 'character', many: 'Characters', kind: 'person', look: ['Look', 'Face, hair, age, build'], roles: { sheet: 'Character sheet', face: 'Face', outfit: 'Outfit', extra: 'More' }, drop: 'Drop pictures, a voice file or videos here, or click to choose.', small: 'Pictures JPG, PNG, WebP · voice MP3, WAV, M4A up to 30 s · videos MP4 or MOV, 2 to 30 s. A video with sound becomes the voicesheet: its voice and one still are taken from it.', accept: 'image/jpeg,image/png,image/webp,audio/*,video/mp4,video/quicktime,.m4a,.mov', eg: 'Vio' },
  location: { one: 'location', many: 'Locations', kind: 'place', look: ['The place', 'Buildings, ground, materials, light, time of day'], roles: { sheet: 'Main view', extra: 'More' }, drop: 'Drop pictures of the place here, or click to choose.', small: 'Pictures JPG, PNG, WebP: plates of the empty place, the main view first. A scene takes architecture, materials and light from them, never the camera.', accept: 'image/jpeg,image/png,image/webp', eg: 'Farmyard' },
  prop: { one: 'prop', many: 'Props', kind: 'object', look: ['What it is', 'Shape, size, colour, materials'], roles: { sheet: 'Reference sheet', extra: 'More' }, drop: 'Drop pictures of the prop here, or click to choose.', small: 'Pictures JPG, PNG, WebP: the object alone on a plain ground, more angles as “More”.', accept: 'image/jpeg,image/png,image/webp', eg: 'Red scooter' },
};
const ROLE_ALL = { voice: 'Voice', voicesheet: 'Voicesheet', motion: 'Motion' }, MEDIA_ROLES = { audio: ['voice'], video: ['voicesheet', 'motion'] };
const sortOf = (c) => c.sort || (c.kind === 'place' ? 'location' : c.kind === 'object' ? 'prop' : 'character');
const countsText = (c) => [c.images ? c.images + ' picture' + (c.images > 1 ? 's' : '') : '', c.audio ? 'voice' : '', c.videos ? c.videos + ' video' + (c.videos > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') || 'empty';
const size = (m) => (m.kind === 'image' ? `${m.w} × ${m.h}` : `${(m.seconds || 0).toFixed(1)} s` + (m.kind === 'video' ? ` · ${m.w} × ${m.h}` : '')) + ' · ' + (m.bytes > 1e6 ? (m.bytes / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(m.bytes / 1e3)) + ' KB');
const grow = (t) => { if (!t) return; t.style.height = '34px'; t.style.height = Math.min(160, Math.max(34, t.scrollHeight + 2)) + 'px'; };

/** el: the tab panel. o: { BR, api(path, method, body), onCount(n) } */
export function mountAssets(el, o) {
  if (!document.getElementById('chrCss')) { const st = document.createElement('style'); st.id = 'chrCss'; st.textContent = CSS; document.head.appendChild(st); }
  const { BR, api } = o, url = (slug, file) => `${BR}/api/characters/${slug}/media/${encodeURIComponent(file)}`;
  el.innerHTML = '<div class="chr" id="chr"></div>'; const box = el.firstChild; let list = [], open = null, msg = '', bad = false, undo = null, busy = false, chip = 'all', find = '', adding = false;
  const say = (t, e) => { msg = t || ''; bad = !!e; const p = box.querySelector('.chr-say'); if (p) { p.textContent = msg; p.classList.toggle('err', bad); } };
  const load = async () => { try { list = (await api('/api/characters')).characters || []; } catch (e) { list = []; say('The library could not be read: ' + e.message, true); } if (o.onCount) o.onCount(list.length); };
  const shown = () => { const q = find.trim().toLowerCase(); return list.filter((c) => (chip === 'all' || sortOf(c) === chip) && (!q || (c.name + ' ' + c.look + ' ' + (c.clothing || '')).toLowerCase().includes(q))); };

  function tiles() { const L = shown(), so = chip === 'all' ? 'character' : chip;
    const neu = adding ? `<div class="chr-card chr-new"><form id="chrForm"><input type="text" id="chrNew" maxlength="60" placeholder="Name, e.g. ${esc(SORTS[so].eg)}" aria-label="Name of the new asset"><select id="chrSort" aria-label="Sort of asset">${Object.entries(SORTS).map(([k, S]) => `<option value="${k}"${k === so ? ' selected' : ''}>${S.many.slice(0, -1)}</option>`).join('')}</select><button type="submit" id="chrAdd">Create</button><button type="button" class="quiet sm" id="chrNo">Cancel</button></form></div>`
      : `<div class="chr-card chr-new"><button type="button" class="plus" id="chrPlus" aria-label="New ${esc(SORTS[so].one)}">+</button><b>New ${esc(chip === 'all' ? 'asset' : SORTS[so].one)}</b><small>${chip === 'all' ? 'character, location or prop' : 'made once, for every scene'}</small></div>`;
    return neu + L.map((c) => `<button type="button" class="chr-card" data-slug="${esc(c.slug)}"><span class="chr-th"${c.main ? ` style="background-image:url('${esc(url(c.slug, c.main))}')"` : ''}>${c.main ? '' : 'no picture yet'}</span><b>${esc(c.name)}</b><small>${esc(SORTS[sortOf(c)].many.slice(0, -1))} · ${esc(countsText(c.counts))}</small></button>`).join('') +
      (!L.length && list.length ? '' : ''); }
  function grid() { const n = (k) => list.filter((c) => k === 'all' || sortOf(c) === k).length;
    box.innerHTML = `<div class="chr-top"><div class="chr-chips" role="group" aria-label="Sort of asset">${[['all', 'All'], ...Object.entries(SORTS).map(([k, S]) => [k, S.many])].map(([k, t]) => `<button type="button" class="chr-chip" data-chip="${k}" aria-pressed="${k === chip}">${t}<i>${n(k)}</i></button>`).join('')}</div><input type="search" id="chrFind" placeholder="Search assets" aria-label="Search assets" value="${esc(find)}"></div>
<p class="chr-say${bad ? ' err' : ''}" role="status">${esc(msg)}${undo ? ' <button type="button" class="sm quiet" id="chrUndo">Undo</button>' : ''}</p>
<div class="chr-grid" id="chrGrid">${tiles()}</div>
<p class="chr-none">${list.length ? (shown().length ? 'Made once, used in every scene: open <b>Cast</b> in a scene and press <b>From library</b>.' : 'Nothing matches.') : 'No assets yet. A character brings pictures, a voice and videos; a location and a prop bring pictures. Press + to make the first one.'}</p>`;
  }
  function detail() {
    const c = open, so = sortOf(c), S = SORTS[so], thing = so !== 'character', tile = (m) => { const u = esc(url(c.slug, m.file)), derived = m.derived ? '<span class="chr-tag">from the voicesheet</span>' : '', roles = m.kind === 'image' ? Object.keys(S.roles) : MEDIA_ROLES[m.kind], nameOf = (r) => S.roles[r] || ROLE_ALL[r] || r;
      return `<div class="chr-m" data-file="${esc(m.file)}">${m.kind === 'image' ? `<img src="${u}" alt="" loading="lazy">` : m.kind === 'video' ? `<video src="${u}" controls muted preload="metadata"></video>` : `<audio src="${u}" controls preload="none"></audio>`}
<div class="nm" title="${esc(m.name || m.file)}">${esc(m.name || m.file)}</div><div class="inf">${esc(size(m))}</div>
<div class="act">${m.derived ? `<span class="chr-tag on">${esc(nameOf(m.role))}</span>${derived}` : `<select data-role aria-label="What this file is">${[...new Set([...roles, m.role])].map((r) => `<option value="${r}"${r === m.role ? ' selected' : ''}>${esc(nameOf(r))}</option>`).join('')}</select>`}
${m.kind === 'image' ? (c.main === m.file ? '<span class="chr-tag on">Main picture</span>' : '<button type="button" class="sm quiet" data-a="main">Make main</button>') : ''}${m.derived ? '' : '<button type="button" class="sm quiet" data-a="rm">Remove</button>'}</div>
${m.deriveNote ? `<div class="chr-warn">${esc(m.deriveNote)}</div>` : ''}${m.kind === 'video' ? `<div class="inf">${m.role === 'voicesheet' ? 'Its voice and one still go into a scene. ' : ''}A scene gets a copy; a draft sends the video only when you add it on “Check it and send”.</div>` : ''}</div>`; };
    box.innerHTML = `<div class="chr-det"><div class="chr-top"><button type="button" class="quiet" id="chrBack">‹ All assets</button><span class="chr-sort">${esc(S.many.slice(0, -1))}</span><p></p><button type="button" id="chrDel">Delete ${esc(S.one)}</button></div>
<div class="chr-fields"><div class="chr-row"><label for="chrName">Name</label><input type="text" id="chrName" maxlength="60" value="${esc(c.name)}"></div>
<div class="chr-row"><label for="chrLook">${esc(S.look[0])}</label><textarea id="chrLook" rows="1" maxlength="300" placeholder="${esc(S.look[1])}">${esc(c.look)}</textarea></div>
${thing ? '' : `<div class="chr-row"><label for="chrCloth">Clothing</label><textarea id="chrCloth" rows="1" maxlength="300" placeholder="Colours and cut in plain words">${esc(c.clothing)}</textarea></div>`}</div>
<div class="chr-drop" id="chrDrop" tabindex="0" role="button">${esc(S.drop)}<br><small>${esc(S.small)}</small></div>
<input type="file" id="chrFile" multiple hidden accept="${S.accept}">
<p class="chr-say${bad ? ' err' : ''}" role="status">${esc(msg)}</p>
${c.media.length ? `<div class="chr-media">${c.media.map(tile).join('')}</div>` : '<p class="chr-none">No files yet.</p>'}</div>`;
    box.querySelectorAll('textarea').forEach(grow);
  }
  const paint = () => (open ? detail() : grid());
  const show = async (slug) => { try { open = await api('/api/characters/' + slug); msg = ''; bad = false; } catch (e) { open = null; say(e.message, true); } paint(); };
  const field = async (key, value) => { if (!open || open[key] === value.trim()) return; try { open = await api('/api/characters/' + open.slug, 'POST', { [key]: value }); say('Saved.'); } catch (e) { say(e.message, true); paint(); } };
  async function send(files) { if (!open || busy || !files.length) return; busy = true; const errs = []; let n = 0;
    for (const f of files) { say(`Adding ${++n} of ${files.length}: ${f.name} …`); try { const r = await fetch(`${BR}/api/characters/${open.slug}/media?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The helper answered ' + r.status); open = j.character; } catch (e) { errs.push(f.name + ': ' + e.message); } }
    busy = false; msg = errs.length ? errs.join(' ') : files.length > 1 ? files.length + ' files added.' : 'Added.'; bad = !!errs.length; paint(); }
  async function create() { const name = box.querySelector('#chrNew').value.trim(), so = box.querySelector('#chrSort').value; if (!name) return say('Type a name first.', true);
    try { const c = await api('/api/characters', 'POST', { name, kind: (SORTS[so] || SORTS.character).kind }); undo = null; adding = false; await load(); open = c; msg = ''; bad = false; paint(); } catch (er) { say(er.message, true); } }

  box.addEventListener('submit', (e) => { if (e.target.id === 'chrForm') { e.preventDefault(); create(); } });
  box.addEventListener('click', async (e) => { const t = e.target.closest('button,.chr-drop'); if (!t) return;
    if (t.dataset.chip) { chip = t.dataset.chip; adding = false; msg = ''; bad = false; paint(); return; }
    if (t.id === 'chrPlus') { adding = true; paint(); const i = box.querySelector('#chrNew'); if (i) i.focus(); return; }
    if (t.id === 'chrNo') { adding = false; paint(); return; }
    if (t.id === 'chrAdd') return;   // the form's submit
    if (t.id === 'chrUndo' && undo) { try { await api('/api/characters/restore', 'POST', { trash: undo }); undo = null; await load(); msg = 'It is back.'; bad = false; } catch (er) { say(er.message, true); } paint(); return; }
    if (t.dataset.slug) return show(t.dataset.slug);
    if (t.id === 'chrBack') { open = null; msg = ''; bad = false; await load(); paint(); return; }
    if (t.id === 'chrDel' && open) { try { const r = await api('/api/characters/' + open.slug + '/trash', 'POST', {}); undo = r.trash; msg = '“' + open.name + '” was deleted. Scenes that use it keep their copies.'; bad = false; open = null; await load(); } catch (er) { say(er.message, true); } paint(); return; }
    if (t.id === 'chrDrop') { const f = box.querySelector('#chrFile'); f.value = ''; f.click(); return; }
    const tile = t.closest('.chr-m'); if (!tile || !open) return; const file = tile.dataset.file;
    try { if (t.dataset.a === 'main') open = await api('/api/characters/' + open.slug, 'POST', { main: file }); if (t.dataset.a === 'rm') open = await api('/api/characters/' + open.slug + '/media/' + encodeURIComponent(file), 'DELETE'); msg = ''; bad = false; } catch (er) { msg = er.message; bad = true; } paint(); });
  box.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') grow(e.target);
    if (e.target.id === 'chrFind') { find = e.target.value; const g = box.querySelector('#chrGrid'); if (g) g.innerHTML = tiles(); const p = box.querySelector('.chr-none'); if (p && list.length) p.innerHTML = shown().length ? 'Made once, used in every scene: open <b>Cast</b> in a scene and press <b>From library</b>.' : 'Nothing matches.'; } });
  box.addEventListener('change', async (e) => { if (e.target.id === 'chrFile') return send([...e.target.files]); if (e.target.id === 'chrName') return field('name', e.target.value); if (e.target.id === 'chrLook') return field('look', e.target.value); if (e.target.id === 'chrCloth') return field('clothing', e.target.value);
    if (e.target.matches('[data-role]') && open) { const file = e.target.closest('.chr-m').dataset.file; say(e.target.value === 'voicesheet' ? 'Taking the voice and a still from the video …' : ''); try { open = await api('/api/characters/' + open.slug + '/media/' + encodeURIComponent(file) + '/meta', 'POST', { role: e.target.value }); msg = ''; bad = false; } catch (er) { msg = er.message; bad = true; } paint(); } });
  box.addEventListener('keydown', (e) => { if (e.target.id === 'chrNew' && e.key === 'Escape') { adding = false; paint(); } if (e.target.id === 'chrDrop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); } });
  box.addEventListener('dragover', (e) => { const d = e.target.closest && e.target.closest('.chr-det'); if (d) { e.preventDefault(); const z = box.querySelector('#chrDrop'); if (z) z.classList.add('over'); } });
  box.addEventListener('dragleave', () => { const z = box.querySelector('#chrDrop'); if (z) z.classList.remove('over'); });
  box.addEventListener('drop', (e) => { if (!open) return; e.preventDefault(); const z = box.querySelector('#chrDrop'); if (z) z.classList.remove('over'); send([...(e.dataTransfer ? e.dataTransfer.files : [])]); });
  load().then(paint);
  return { reload: () => load().then(paint) };
}
export const mountCharacters = mountAssets;   // the name from before D137
