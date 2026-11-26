// Cast window (fork file, D119, spec docs/specs/spec-cast.md): who the pills and grey shapes of this project are. People and objects on
// the left, one card on the right, a preview of the lines the prompt writer writes (cast-core.js, the same functions as the helper).
// Loaded on the first click on Cast in the header (shell.js), never with the editor start (D27). Saves projects/<id>/cast.json
// through the helper; a figure's picture goes to projects/<id>/cast-pictures/. A floating window like the others (ADR 0012).
import { makeFloating } from './windows-ui.js';
import { PILLS, TAGS, addTags, previewIds, onePictureId, normCast, isFigure, isLiving, warningsOf, WARN_TEXT, figureLines, previewPictures, subjectOf, colourIn, pillWords, startingPose } from './cast-core.js';

const BR = (typeof window !== 'undefined' && window.BRIDGE_URL) || 'http://127.0.0.1:5812';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PID = () => { const p = new URLSearchParams(location.search).get('project') || ''; return /^[a-z0-9][a-z0-9-]{2,60}$/.test(p) ? p : 'street-pov'; };
const TYPES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 };
const POSE_HINT = 'The starting pose. It goes into the prompt when filled; the action comes from the scenes.', POSE_OLD = 'Written for pictures. Edit it to use it as the starting pose.';

const CSS = `#castWin{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:74;display:none;flex-direction:column;width:min(1040px,calc(100vw - 24px));height:min(940px,calc(100vh - 84px));box-sizing:border-box;background:var(--t-panel,#16161a);color:var(--t-ink,#f4f4f6);border:1px solid var(--t-line-strong,#6e6e78);border-radius:10px;font:13px/1.4 system-ui,"Segoe UI",sans-serif;overflow:hidden}
#castWin *{box-sizing:border-box}
#castWin .cw-head{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 16px;flex:none}#castWin .cw-head b{flex:1}
#castWin .cw-body{display:flex;min-height:0;flex:1}
#castWin .cw-side{width:220px;flex:none;border-right:1px solid var(--w-line,var(--t-line,#2a2a30));background:var(--w-nav,transparent);padding:8px;overflow:auto}
#castWin h4{margin:8px 8px 6px;font:600 11px/1.3 system-ui,sans-serif;letter-spacing:.1em;color:var(--t-muted,#a6a6b0)}
#castWin button{font:inherit;color:inherit;cursor:pointer;height:auto}#castWin .cw-foot .pill{height:26px}
#castWin :is(button,input,textarea,select,.cw-slot):focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:1px}
#castWin .cw-fig{display:flex;align-items:center;gap:10px;width:100%;height:auto;min-height:44px;text-align:left;border:0;background:transparent;padding:7px 8px;border-radius:5px;line-height:1.3;white-space:normal}
#castWin .cw-fig:hover{background:var(--w-hov,var(--t-hover,#ffffff14))}#castWin .cw-fig.on{background:var(--t-soft,#22222a);box-shadow:inset 3px 0 0 var(--t-accent,#2f66d8)}
#castWin .cw-fig span.n{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis}#castWin .cw-fig small{display:block;color:var(--t-muted,#a6a6b0);font-size:11px;line-height:1.3}
#castWin .cw-sw{width:14px;height:30px;border-radius:7px;flex:none;border:1px solid #0005;background:var(--t-faint,#7f89a6)}#castWin .cw-sw.obj{width:22px;height:16px;border-radius:3px;background:#8b93a8}
#castWin .cw-warn{margin-left:auto;color:var(--t-warn,#ffc96b);font-weight:700;flex:none}
#castWin .cw-add{margin:8px;border:1px dashed var(--t-line-strong,#6e6e78);background:transparent;border-radius:5px;padding:6px 10px;color:var(--t-muted,#a6a6b0);width:calc(100% - 16px)}
#castWin .cw-none{margin:2px 8px 8px;color:var(--t-muted,#a6a6b0);font-size:12px}
#castWin .cw-main{flex:1;min-width:0;overflow:auto;padding:8px 16px 16px}
#castWin .cw-box{background:var(--box-bg);border:1px solid var(--box-border,var(--t-line,#2a2a30));border-radius:6px;padding:12px 14px;margin:0 0 12px}
#castWin .cw-row{display:grid;grid-template-columns:150px 1fr;gap:6px 12px;align-items:start;margin:0 0 9px}#castWin .cw-row:last-child{margin-bottom:0}
#castWin .cw-row>label,#castWin .cw-row>.lb{text-align:right;color:var(--label,var(--t-muted,#a6a6b0));padding-top:5px}
#castWin :is(input[type=text],textarea){width:100%;padding:5px 8px;font:inherit}#castWin textarea{resize:vertical;min-height:44px;display:block}#castWin select{padding:5px 22px 5px 8px;font:inherit}
#castWin .cw-hint{color:var(--t-muted,#a6a6b0);font-size:12px;margin-top:3px}#castWin .cw-hint.w{color:var(--t-warn,#ffc96b)}#castWin .cw-hint.e{color:var(--t-err,#ff9d9a)}
#castWin .cw-pill{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#castWin .cw-pill .cw-sw{height:34px;width:16px;border-radius:8px}#castWin .cw-pill .cw-hint{margin:0}
#castWin .cw-seg{display:inline-flex;justify-self:start;border:1px solid var(--t-line-strong,#6e6e78);border-radius:4px;overflow:hidden}
#castWin .cw-seg button{border:0;border-radius:0;background:transparent;padding:4px 10px}#castWin .cw-seg button[aria-pressed=true]{background:var(--t-soft,#22222a);font-weight:600}
#castWin .cw-pic{display:flex;gap:12px;align-items:center}
#castWin .cw-slot{width:150px;height:84px;flex:none;border:1px dashed var(--t-line-strong,#6e6e78);border-radius:5px;display:grid;place-items:center;color:var(--t-muted,#a6a6b0);font-size:12px;text-align:center;cursor:pointer;background:var(--t-well,#0a0e1a) center/contain no-repeat;overflow:hidden}
#castWin .cw-slot.has{border-style:solid;color:transparent}#castWin .cw-slot.drop{border-color:var(--t-accent,#2f66d8)}
#castWin .cw-btn{border:1px solid var(--t-line-strong,#6e6e78);background:transparent;border-radius:5px;padding:4px 12px}
#castWin .cw-pvh{display:flex;align-items:center;gap:10px;margin:0 0 8px;flex-wrap:wrap}#castWin .cw-pvh .cw-hint{margin:0}#castWin .cw-pvh .cw-seg button{padding:3px 10px;font-size:12px}
#castWin .cw-pv{font:12px/1.5 ui-monospace,Consolas,monospace;background:var(--f-bg);border:1px solid var(--f-border,transparent);border-radius:4px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--t-ink-2,#dde2f0)}
#castWin .cw-pv mark{background:color-mix(in srgb,var(--t-accent,#2f66d8) 30%,transparent);color:inherit;border-radius:2px}
#castWin .cw-check{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-radius:5px;border:1px solid var(--t-warn,#ffc96b);margin:0 0 8px}#castWin .cw-check>b{color:var(--t-warn,#ffc96b);flex:none}
#castWin .cw-check.ok{border-color:var(--t-ok,#7fe8b0)}#castWin .cw-check.ok>b{color:var(--t-ok,#7fe8b0)}#castWin .cw-checks{margin:0 0 4px}
#castWin .cw-foot{display:flex;align-items:center;gap:12px;padding:10px 16px;border-top:1px solid var(--w-line,var(--t-line,#2a2a30));flex:none}#castWin .cw-foot .cw-hint{flex:1;margin:0}
#castWin .cw-save:disabled{opacity:.55;cursor:default}#castWin .cw-save.dirty:not(:disabled){background:var(--t-accent,#2f66d8);border-color:var(--t-accent,#2f66d8);color:var(--t-accent-ink,#fff)}
#castWin .cw-del{margin:0 0 4px;color:var(--t-muted,#a6a6b0)}
@media (max-width:760px){#castWin .cw-body{flex-direction:column}#castWin .cw-side{width:auto;border-right:0;border-bottom:1px solid var(--t-line,#2a2a30);max-height:180px}#castWin .cw-row{grid-template-columns:1fr}#castWin .cw-row>label,#castWin .cw-row>.lb{text-align:left;padding-top:0}}`;

let W = null;
/** opens the window (built on the first call), or closes it when it is open */
export function toggle() { if (!W) W = build(); W.toggle(); return W; }

function build() {
  if (!document.getElementById('castCss')) { const st = document.createElement('style'); st.id = 'castCss'; st.textContent = CSS; document.head.appendChild(st); }
  const pid = PID(), el = document.createElement('div'); el.id = 'castWin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cast');
  el.innerHTML = `<div class="cw-head"><b>Cast · who the pills and shapes are</b></div>
<div class="cw-body"><nav class="cw-side" aria-label="Figures"><h4>PEOPLE</h4><div data-l="p"></div><h4>OBJECTS</h4><div data-l="o"></div><h4>PLACES</h4><div data-l="l"></div><button type="button" class="cw-add">+ Add figure</button></nav>
<div class="cw-main"></div></div>
<div class="cw-foot"><p class="cw-hint" role="status">Saved into this project's cast.json. The prompt writer reads it for every provider.</p><button type="button" class="pill cw-cancel">Cancel</button><button type="button" class="pill cw-save" disabled>Save</button></div>
<input type="file" accept="image/jpeg,image/png,image/webp" hidden>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), main = $('.cw-main'), foot = $('.cw-foot .cw-hint'), saveB = $('.cw-save'), file = $('input[type=file]'), FOOT = foot.textContent;
  const hide = () => { el.style.display = 'none'; press(); }, shown = () => el.style.display === 'flex';
  const press = () => { const b = document.getElementById('bCast'); if (b) b.setAttribute('aria-pressed', String(shown())); };
  makeFloating(el, 'cast', { head: '#castWin .cw-head', close: hide, opener: '#bCast', x: true, resize: { w: 560, h: 420 } });
  const api = async (p, method = 'GET', body) => { const r = await fetch(`${BR}/api/projects/${pid}/${p}`, { method, ...(body != null ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }); let j = null; try { j = await r.json(); } catch (e) {} if (!r.ok) throw new Error((j && j.error) || 'The helper answered ' + r.status + '.'); return j; };

  let cast = [], places = 0, sel = null, prov = 'default', dirty = false, busy = false, seq = 0, loaded = false, lib = [];
  const cur = () => cast.find((c) => c.id === sel) || null;
  const freePill = (but) => Object.keys(PILLS).find((k) => !cast.some((c) => c !== but && isLiving(c) && c.pill === k)) || 'red';
  const take = (list) => { const all = normCast(list); cast = all.map((c) => ({ ...c, id: 'f' + ++seq, was: c.name, pic: null })); if (!cast.some((c) => c.id === sel)) sel = cast.length ? cast[0].id : null; };
  const nameBad = (f) => (!f.name.trim() ? 'Every figure needs a name.' : cast.some((c) => c.id !== f.id && c.name.trim().toLowerCase() === f.name.trim().toLowerCase()) ? `Two figures are called "${f.name.trim()}". Give each its own name.` : '');
  const picUrl = (f) => (f.pic ? f.pic.url : f.picture ? `${BR}/api/projects/${pid}/cast-picture/${encodeURIComponent(f.picture.replace(/^cast-pictures\//, ''))}` : '');
  const hasPic = (f) => !!(f.pic || f.picture);
  // what the writer gets: the working state with a stand-in file name for a picture that is not saved yet
  const view = () => cast.map((c) => ({ ...c, picture: hasPic(c) ? c.picture || 'cast-pictures/new.jpg' : '' }));

  function list() {
    const v = view(), item = (f) => { const w = warningsOf(f, v).length || nameBad(f);
      return `<button type="button" class="cw-fig${f.id === sel ? ' on' : ''}" data-id="${f.id}"${f.id === sel ? ' aria-current="true"' : ''}><span class="cw-sw${isLiving(f) ? '' : ' obj'}"${isLiving(f) && f.pillHex ? ` style="background:${esc(f.pillHex)}"` : ''}></span><span class="n">${esc(f.name || 'No name')}<small>${isLiving(f) ? (f.pill ? esc(f.pill) + ' pill' : 'no pill') : isFigure(f) ? 'grey shape' : 'the set'}${hasPic(f) ? ' · picture' : ''}</small></span>${w ? '<span class="cw-warn" title="Something is missing or names a pill colour">!</span>' : ''}</button>`; };
    $('[data-l=p]').innerHTML = v.filter(isLiving).map(item).join('') || '<p class="cw-none">No people yet.</p>'; $('[data-l=o]').innerHTML = v.filter((c) => !isLiving(c) && isFigure(c)).map(item).join('') || '<p class="cw-none">No objects yet.</p>';
    $('[data-l=l]').innerHTML = v.filter((c) => !isFigure(c)).map(item).join('') || '<p class="cw-none">No places yet.</p>';   // fork (D137)
  }
  function preview(f) {
    const T = TAGS[prov] || TAGS.default, v = view(), me = v.find((c) => c.id === f.id), lines = figureLines(me, { ref: T.video, picture: previewPictures(v, prov)[me.name] || '' });
    const tags = [T.video, ...Array.from({ length: 31 }, (x, i) => T.image(i + 1))].map(esc).sort((a, b) => b.length - a.length);
    return lines.map((l) => { let h = esc(l); for (const t of tags) if (h.startsWith(t + ' ') || h.includes(' ' + t + ' ')) { h = h.replace(t, '<mark>' + t + '</mark>'); break; } return h; }).join('\n') || 'Give the figure a name first.';
  }
  function checks(f) {
    const v = view(), me = v.find((c) => c.id === f.id), ws = warningsOf(me, v), nb = nameBad(f);
    const rows = [...(nb ? [`<div class="cw-check"><b>!</b><span><b>${esc(nb)}</b></span></div>`] : []), ...ws.map((w) => { const [h, t] = WARN_TEXT[w.code](me, w); return `<div class="cw-check" data-w="${w.code}"><b>!</b><span><b>${esc(h)}</b> ${esc(t)}</span></div>`; })];
    if (!rows.length && f.kind === 'person') { const s = subjectOf(me); rows.push(`<div class="cw-check ok" data-w="ok"><b>✓</b><span>Ready: the prompt finds ${esc(me.name)} by place and says what ${s === me.name ? esc(s) : s.toLowerCase()} wears. No pill colour reaches the prompt.</span></div>`); }
    return rows.join('');
  }
  function card() {
    const f = cur(); if (!f) { main.innerHTML = loaded ? '<p class="cw-hint" style="margin:12px 8px">This project has no figures yet. Add the people and objects of the blockout.</p>' : '<p class="cw-hint" style="margin:12px 8px">Reading the cast …</p>'; return; }
    const living = isLiving(f), plc = !isFigure(f) /* fork (D137): a place */, v = view(), pics = v.filter((c) => c.picture && isFigure(c)), one = onePictureId(), H = one && TAGS[one].hints, h3 = one ? Object.keys(previewPictures(v, one))[0] : null, url = picUrl(f);   // ADR 0021: the one-picture provider and its hints come from a plugin
    main.innerHTML = `<div class="cw-checks">${checks(f)}</div>
<h4>FIGURE</h4><div class="cw-box">
<div class="cw-row"><label for="cwNm">Name</label><input id="cwNm" type="text" maxlength="60" value="${esc(f.name)}"></div>
<div class="cw-row"><span class="lb">Kind</span><span class="cw-seg" role="group" aria-label="Kind"><button type="button" data-kind="person" aria-pressed="${living}">Person</button><button type="button" data-kind="object" aria-pressed="${!living && !plc}">Object</button><button type="button" data-kind="place" aria-pressed="${plc}">Place</button></span></div>
${living ? `<div class="cw-row"><label for="cwPl">Pill</label><div><div class="cw-pill"><span class="cw-sw" style="background:${esc(f.pillHex || PILLS[f.pill] || '')}"></span><select id="cwPl">${[...new Set([...Object.keys(PILLS), ...(f.pill ? [f.pill] : [])])].map((k) => `<option${k === f.pill ? ' selected' : ''}${k !== f.pill && cast.some((c) => c !== f && isLiving(c) && c.pill === k) ? ' disabled' : ''}>${esc(k)}</option>`).join('')}${f.pill ? '' : '<option selected value="">none</option>'}</select><span class="cw-hint">editor label only · never in the prompt</span></div><div class="cw-hint">Helps you tell the pills apart in the editor. Each person gets a colour of their own.</div></div></div>` : ''}
${plc ? '' : `<div class="cw-row"><label for="cwCu">Found in the blockout by</label><div><input id="cwCu" type="text" maxlength="200" value="${esc(f.cue)}" placeholder="${living ? 'e.g. standing alone in the middle of the yard · with the small black block on its shoulder' : 'optional, e.g. in the middle of the frame'}"><div class="cw-hint" data-h="cue">Place, facing or prop. Never a colour: the prompt says “the ${living ? 'capsule' : 'grey shape'} … is ${esc(f.name || 'the figure')}”.</div></div></div>`}
<div class="cw-row"><label for="cwLk">${living ? 'Look' : plc ? 'The place' : 'What it is'}</label><div><textarea id="cwLk" maxlength="300">${esc(f.look)}</textarea><div class="cw-hint">${living ? 'Face, hair, age, build. Clothing goes below.' : plc ? 'Buildings, ground, materials, light and time of day in plain words.' : 'Size and shape in words; the shape in the blockout gives place and size.'}</div></div></div>
${living ? `<div class="cw-row"><label for="cwCl">Clothing</label><div><textarea id="cwCl" maxlength="300" placeholder="e.g. olive-grey flight suit, white helmet">${esc(f.clothing)}</textarea><div class="cw-hint" data-h="clothing">Colours and cut in plain words.</div></div></div>
<div class="cw-row"><label for="cwPs">Pose</label><div><input id="cwPs" type="text" maxlength="200" value="${esc(f.pose)}" placeholder="optional, e.g. seated, both hands on the stick"><div class="cw-hint" data-h="pose"></div></div></div>` : ''}
</div>
<h4>ASSET LIBRARY</h4><div class="cw-box"><div class="cw-row"><span class="lb">${f.library ? 'From' : 'Bring in'}</span><div class="cw-lib">${libRow(f)}</div></div></div>
<h4>PICTURE · OPTIONAL</h4><div class="cw-box"><div class="cw-row"><span class="lb">Reference</span><div class="cw-pic">
<div class="cw-slot${url ? ' has' : ''}" tabindex="0" role="button" aria-label="${url ? 'Picture of ' + esc(f.name) + ': choose another' : 'Choose a picture'}"${url ? ` style="background-image:url('${esc(url)}')"` : ''}>${url ? '' : 'Drop a picture<br>or click to choose'}</div>
<div><div class="cw-hint" style="margin:0 0 6px">${living ? 'A castkit sheet or a photo: face, hair and clothing are taken from it, not the background or light.' : plc ? 'A plate of the place: architecture, materials and light are taken from it, never the camera or framing.' : 'Shape, colour and materials are taken from it.'} JPG, PNG or WebP, at least 300 px.</div>
${url ? '<button type="button" class="cw-btn" data-a="rmpic">Remove picture</button>' : '<button type="button" class="cw-btn" data-a="addpic">Choose…</button>'}
${!H ? '' : plc ? `<div class="cw-hint" data-h="h3">${esc(H.place)}</div>` : pics.length > 1 ? `<div class="cw-hint e" data-h="h3">${esc(H.many.split('{n}').join(String(pics.length))).split('{h3}').join(esc(h3))}</div>` : `<div class="cw-hint" data-h="h3">${esc(H.one)}</div>`}
</div></div></div></div>
<h4>WHAT THE PROMPT SAYS</h4><div class="cw-box"><div class="cw-pvh"><span class="cw-hint">Preview for</span><span class="cw-seg" role="group" aria-label="Provider">${previewIds().map((k) => [k, TAGS[k]]).map(([k, T]) => `<button type="button" data-pv="${k}" aria-pressed="${k === prov}">${esc(T.label)}</button>`).join('')}</span></div>
<div class="cw-pv">${plc ? esc('The prompt writer describes ' + (f.name || 'the place') + ' from the text above.' + (hasPic(f) ? ' Its picture goes along as a reference of the place.' : '')) : preview(f)}</div><div class="cw-hint" data-h="pv">${TAGS[prov] && TAGS[prov].hints && TAGS[prov].hints.pv ? esc(TAGS[prov].hints.pv) : (TAGS[prov] && TAGS[prov].hints && TAGS[prov].hints.others) ? esc(TAGS[prov].hints.others) : 'The other providers get the same lines in their own tags. Picture numbers follow the draft\'s other pictures.'} A draft takes these lines when its prompt is written.</div></div>
<button type="button" class="cw-btn cw-del" data-a="del">Remove this figure</button>`;
    hints(f);
  }
  // fork (D132): a figure of the character library (start screen, tab Characters). Its files are copied into this project; empty fields are filled, typed ones stay.
  const sortOf = (k) => (k === 'place' ? 'location' : k === 'object' ? 'prop' : 'character'), SORT_TAB = { character: 'Characters', location: 'Locations', prop: 'Props' };   // fork (D137): the three sorts of the asset library
  function libRow(f) { const mine = lib.filter((c) => sortOf(c.kind) === sortOf(f.kind)), so = sortOf(f.kind), has = f.library && lib.find((c) => c.slug === f.library.slug), stale = has && has.rev !== f.library.rev, extra = [(f.extras || []).length ? (f.extras.length + 1) + ' pictures' : '', f.voice ? 'voice ' + (f.voiceSecs || 0).toFixed(1) + ' s' : '', (f.videos || []).length ? f.videos.length + ' video' + (f.videos.length > 1 ? 's' : '') /* fork (D136) */ : ''].filter(Boolean).join(' · ');
    if (f.library) return `<div><b>${esc(has ? has.name : f.library.slug)}</b>${extra ? ' · ' + esc(extra) : ''}</div>${stale ? '<div class="cw-hint w" data-lib="stale">The library changed since this figure was brought in.</div>' : !has ? '<div class="cw-hint">It is no longer in the library. This scene keeps its copies.</div>' : ''}<div style="margin-top:6px">${has ? `<button type="button" class="cw-btn" data-a="libupd">${stale ? 'Update from library' : 'Bring in again'}</button> ` : ''}<button type="button" class="cw-btn" data-a="librm">Unlink</button></div>`;
    if (!mine.length) return `<div class="cw-hint" style="margin:0">No ${so}s in the library yet. Make one on the start screen, tab “Assets”, ${SORT_TAB[so]}: ${so === 'character' ? 'pictures, a voice and videos' : 'pictures and a description'}, once for every scene.</div>`;
    return `<select id="cwLib" aria-label="${so} of the library">${mine.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('')}</select> <button type="button" class="cw-btn" data-a="libadd">From library</button><div class="cw-hint">${so === 'character' ? 'Fills the empty fields, sets the picture and brings more pictures, the voice and the videos along.' : 'Fills the empty fields, sets the picture and brings its other pictures along.'}</div>`; }
  async function fromLib(f, slug) { if (busy) return; busy = true; state(); say('Bringing it in from the library …');
    try { const r = await api('cast-library', 'POST', { slug }); if (!f.look.trim()) f.look = r.look; if (isLiving(f) && !f.clothing.trim()) f.clothing = r.clothing; if (/^New figure( \d+)?$/.test(f.name.trim()) && !cast.some((c) => c !== f && c.name.trim().toLowerCase() === r.name.toLowerCase())) f.name = r.name;
      if (r.picture) { f.picture = r.picture; f.pic = null; } f.extras = r.extras; f.voice = isLiving(f) ? r.voice : ''; f.voiceSecs = isLiving(f) ? r.voiceSecs : 0; f.videos = isLiving(f) && Array.isArray(r.videos) ? r.videos : []; /* fork (D136, ADR 0020) */ f.library = r.library; touch();
      say(`From the library: ${[r.picture ? 1 + r.extras.length + ' picture' + (r.extras.length ? 's' : '') : '', r.voice && isLiving(f) ? 'the voice' : ''].filter(Boolean).join(' and ') || 'the description'}${f.videos.length ? '. Its ' + f.videos.length + ' video' + (f.videos.length > 1 ? 's come' : ' comes') + ' along too: a draft sends one only when you add it on “Check it and send”' : ''}. Press Save.`); }
    catch (e) { say('Not brought in: ' + e.message, true); } busy = false; paint(); }
  // the hints that follow the typing without a redraw of the card (the field keeps its focus)
  function hints(f) {
    const v = view(), me = v.find((c) => c.id === f.id), ws = warningsOf(me, v).map((w) => w.code), q = (k) => main.querySelector(`[data-h=${k}]`);
    const cl = q('clothing'); if (cl) { const miss = ws.includes('clothing'); cl.classList.toggle('w', miss); cl.textContent = miss ? 'Required for people.' : 'Colours and cut in plain words.'; }
    const cu = q('cue'); if (cu) cu.classList.toggle('w', ws.includes('cue') || ws.includes('colour'));
    // a pose from "describe characters" was written for pictures and stays out of the prompt until it is edited here (poseBy "you")
    const ps = q('pose'); if (ps) { const old = !!me.pose.trim() && me.poseBy !== 'you'; ps.textContent = old ? POSE_OLD : POSE_HINT; ps.classList.toggle('w', old || !!colourIn(startingPose(me), pillWords(v))); }
  }
  const paint = () => { list(); card(); state(); };
  const light = () => { const f = cur(); list(); if (f) { const c = main.querySelector('.cw-checks'), p = main.querySelector('.cw-pv'); if (c) c.innerHTML = checks(f); if (p) p.innerHTML = preview(f); hints(f); } state(); };
  const state = () => { const bad = cast.map(nameBad).find(Boolean) || ''; saveB.disabled = busy || !dirty || !!bad; saveB.classList.toggle('dirty', dirty); if (bad) { foot.textContent = bad; foot.className = 'cw-hint e'; } else if (foot.classList.contains('e') && !foot.dataset.err) { foot.textContent = FOOT; foot.className = 'cw-hint'; } };
  const say = (t, err) => { foot.textContent = t; foot.className = 'cw-hint' + (err ? ' e' : ''); if (err) foot.dataset.err = '1'; else delete foot.dataset.err; };
  const touch = () => { dirty = true; delete foot.dataset.err; if (!foot.classList.contains('e')) say(FOOT); };

  async function load() { try { const r = await fetch(`${BR}/api/cast-tags`); if (r.ok) { addTags((await r.json()).tags); prov = onePictureId() || previewIds()[0]; } } catch (e) { /* the Seedance 2.5 spelling */ }   // ADR 0021
  try { const r = await fetch(`${BR}/api/characters`); lib = r.ok ? (await r.json()).characters || [] : []; } catch (e) { lib = []; }   /* fork (D132) */
    try { take(await api('cast.json')); loaded = true; dirty = false; say(FOOT); } catch (e) { loaded = true; say('The cast could not be read: ' + e.message, true); } paint(); }
  async function save() { if (busy || !dirty) return; busy = true; state(); say('Saving …');
    try { for (const f of cast) if (f.pic) { const r = await api('cast-picture', 'POST', { figure: f.name, type: f.pic.type, data: f.pic.data }); f.picture = r.picture; f.pic = null; }
      const keep = cur(), r = await api('cast.json?places=1' /* fork (D137): the window shows the places too */, 'PUT', cast.map((f) => ({ was: f.was, name: f.name.trim(), kind: f.kind, look: f.look, clothing: f.clothing, cue: isFigure(f) ? f.cue : '', pose: f.pose, poseBy: f.poseBy, pill: isLiving(f) ? f.pill : '', pillHex: isLiving(f) ? f.pillHex : '', picture: f.picture, extras: f.extras || [], voice: f.voice || '', voiceSecs: f.voiceSecs || 0, videos: f.videos || [] /* fork (D136) */, library: f.library || null })));
      const name = keep && keep.name.trim(); take(r.cast); const again = cast.find((c) => c.name === name); if (again) sel = again.id; dirty = false; say('Saved. A draft takes the cast when its prompt is written.'); }
    catch (e) { say('Not saved: ' + e.message, true); }
    busy = false; paint(); }
  function pick(fl) { const f = cur(); if (!f || !fl) return; if (!TYPES[fl.type]) return say('Pictures can be JPG, PNG or WebP.', true); if (fl.size > 10e6) return say('A picture can be up to 10 MB.', true);
    const rd = new FileReader(); rd.onload = () => { const url = String(rd.result); f.pic = { url, type: fl.type, data: url.slice(url.indexOf(',') + 1) }; touch(); paint(); }; rd.onerror = () => say('This picture could not be read.', true); rd.readAsDataURL(fl); }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button,.cw-slot'); if (!t || !el.contains(t)) return; const f = cur();
    if (t.dataset.id) { sel = t.dataset.id; paint(); return; }
    if (t.dataset.pv) { prov = t.dataset.pv; card(); return; }
    if (t.classList.contains('cw-add')) { const n = { id: 'f' + ++seq, was: '', name: 'New figure', kind: 'person', look: '', pose: '', poseBy: '', clothing: '', cue: '', picture: '', pill: '', pillHex: '', pic: null }; n.pill = freePill(n); n.pillHex = PILLS[n.pill]; let k = 2; while (cast.some((c) => c.name === n.name)) n.name = 'New figure ' + k++; cast.push(n); sel = n.id; touch(); paint(); const nm = main.querySelector('#cwNm'); if (nm) { nm.focus(); nm.select(); } return; }
    if (t.classList.contains('cw-cancel')) { hide(); load(); return; }
    if (t.classList.contains('cw-save')) { save(); return; }
    if (!f) return;
    if (t.dataset.kind) { const k = t.dataset.kind; if (k === f.kind || (k === 'person' && isLiving(f))) return; if (f.library) { f.library = null; f.extras = []; f.voice = ''; f.voiceSecs = 0; f.videos = []; } /* another sort: the link to the library goes */ f.kind = k; if (k === 'person' && !f.pill) { f.pill = freePill(f); f.pillHex = PILLS[f.pill]; } touch(); paint(); return; }
    if (t.dataset.a === 'libadd') { const s = main.querySelector('#cwLib'); if (s) fromLib(f, s.value); return; }
    if (t.dataset.a === 'libupd') { fromLib(f, f.library.slug); return; }
    if (t.dataset.a === 'librm') { f.library = null; f.extras = []; f.voice = ''; f.voiceSecs = 0; f.videos = []; touch(); say('Unlinked. The picture and the text stay; the extra pictures, the voice and the videos no longer go along. Press Save.'); paint(); return; }
    if (t.dataset.a === 'rmpic') { f.pic = null; f.picture = ''; touch(); paint(); return; }
    if (t.dataset.a === 'addpic' || t.classList.contains('cw-slot')) { file.value = ''; file.click(); return; }
    if (t.dataset.a === 'del') { cast = cast.filter((c) => c !== f); sel = cast.length ? cast[0].id : null; touch(); paint(); }
  });
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('cw-slot')) { e.preventDefault(); file.value = ''; file.click(); } if (e.key !== 'Escape') e.stopPropagation(); });   // the editor's keys stay out of the fields; Esc goes on to the window system and closes
  file.addEventListener('change', () => pick(file.files && file.files[0]));
  el.addEventListener('dragover', (e) => { const s = e.target.closest && e.target.closest('.cw-slot'); if (s) { e.preventDefault(); s.classList.add('drop'); } });
  el.addEventListener('dragleave', (e) => { const s = e.target.closest && e.target.closest('.cw-slot'); if (s) s.classList.remove('drop'); });
  el.addEventListener('drop', (e) => { const s = e.target.closest && e.target.closest('.cw-slot'); if (s) { e.preventDefault(); pick(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); } });
  const MAP = { cwNm: 'name', cwLk: 'look', cwCl: 'clothing', cwPs: 'pose', cwCu: 'cue' };
  el.addEventListener('input', (e) => { const f = cur(), k = MAP[e.target.id]; if (!f || !k) return; f[k] = e.target.value; if (k === 'pose') f.poseBy = f.pose.trim() ? 'you' : ''; /* typed or edited here: the starting pose */ touch(); light(); });
  el.addEventListener('change', (e) => { const f = cur(); if (f && e.target.id === 'cwPl') { f.pill = e.target.value; f.pillHex = PILLS[f.pill] || ''; touch(); paint(); } });

  const api2 = { el, toggle() { if (shown()) return hide(); el.style.display = 'flex'; press(); if (!dirty) load(); else paint(); }, state: () => ({ cast, sel, dirty }) };
  paint();
  return api2;
}
