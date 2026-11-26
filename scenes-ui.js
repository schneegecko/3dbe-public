// fork (D126): the scene browser. One grid for the start screen (tab "My scenes") and the editor (Shift+S, a floating window): pictures, search, sort,
// favourites, colour marks, collections, archive, and per scene rename, duplicate and delete (to projects/_trash, with Undo).
// It only talks to the local helper's project routes. Nothing here sends or spends.
import { makeFloating } from './windows-ui.js';
const BR = () => (window.BRIDGE_URL || 'http://127.0.0.1:5812');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const COLORS = [['red', 'Red', '#e5484d'], ['yellow', 'Yellow', '#e6b422'], ['green', 'Green', '#3fa85a'], ['blue', 'Blue', '#3e8ef7'], ['purple', 'Purple', '#9b6cf2']];
const HEX = Object.fromEntries(COLORS.map(([k, , h]) => [k, h])), NAME = Object.fromEntries(COLORS.map(([k, t]) => [k, t]));
const when = (iso) => { const d = new Date(iso), s = (Date.now() - d) / 1000; return isNaN(d) ? '' : s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
export const isBuilt = (p) => p.scene !== 'own' || p.built === true;
const STAR = (on) => `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1.6l1.95 4.1 4.45.55-3.3 3.05.85 4.4L8 11.5l-3.95 2.2.85-4.4-3.3-3.05 4.45-.55z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
const DOTS = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="3.2" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="12.8" cy="8" r="1.4" fill="currentColor"/></svg>';

const CSS = `
.scn{--sc-bg:var(--t-panel,#0b0b0e);--sc-well:var(--t-well,#000);--sc-line:var(--t-line,#26262c);--sc-line2:var(--t-line-strong,#5a5a66);--sc-ink:var(--t-ink,#f4f4f6);--sc-ink2:var(--t-ink-2,#d9d9de);--sc-muted:var(--t-muted,#9b9ca6);--sc-hover:var(--t-hover,#ffffff14);--sc-acc:var(--t-primary,#f4f4f2);--sc-acc-ink:var(--t-primary-ink,#050606);--sc-focus:var(--t-focus,#7fb6ff);
  display:flex;flex-direction:column;align-items:stretch;gap:10px;min-width:0;min-height:0;color:var(--sc-ink);font:400 13.5px/1.4 'Hanken Grotesk',system-ui,sans-serif;text-align:left}
.scn *{box-sizing:border-box}
.scn .sc-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.scn input.sc-q{flex:1;min-width:140px;height:34px;padding:0 11px;border:1px solid var(--sc-line2);border-radius:9px;background:var(--sc-well)!important;color:var(--sc-ink)!important;font:inherit;outline:none}
.scn .sc-q:focus{border-color:var(--sc-focus)}
.scn select.sc-sort{height:34px;min-width:118px;padding:0 24px 0 9px!important;border:1px solid var(--sc-line2);border-radius:9px;background-color:var(--sc-well)!important;color:var(--sc-ink)!important;font:inherit}
.scn .sc-fl{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.scn button.sc-chip{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--sc-line);border-radius:999px;color:var(--sc-ink2);font:500 12.5px/1 inherit;cursor:pointer;white-space:nowrap}
.scn button.sc-chip:hover{border-color:var(--sc-line2);background:var(--sc-hover)}
.scn button.sc-chip{min-height:0!important;padding:0 10px!important;border-radius:999px!important;transform:none!important}
.scn button.sc-chip[aria-pressed="true"]{background:var(--sc-acc)!important;border-color:var(--sc-acc)!important;color:var(--sc-acc-ink)!important}
.scn button.sc-chip:focus-visible,.scn .sc-card:focus-visible,.scn .sc-ic:focus-visible{outline:2px solid var(--sc-focus);outline-offset:1px}
.scn button.sc-chip i{font-style:normal;opacity:.8;font-variant-numeric:tabular-nums;color:inherit!important;background:none!important;width:auto;height:auto}
.scn button.sc-dot{all:unset;box-sizing:border-box;width:20px;height:20px;border-radius:50%;border:2px solid transparent;cursor:pointer;display:inline-grid;place-items:center}
.scn button.sc-dot{min-height:0!important;padding:0!important;border:2px solid transparent!important;border-radius:50%!important;background:transparent!important;transform:none!important}
.scn button.sc-dot::after{content:"";width:12px;height:12px;border-radius:50%;background:var(--c)}
.scn button.sc-dot[aria-pressed="true"]{border-color:var(--sc-ink)!important}
.scn .sc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--sc-min,176px),1fr));gap:10px;align-content:start;min-height:0}
.scn.scroll .sc-grid{overflow:auto;flex:1;padding:2px}
.scn .sc-card{position:relative;display:flex;flex-direction:column;border:1px solid var(--sc-line);border-radius:10px;background:var(--sc-bg);overflow:hidden;cursor:pointer;min-width:0;outline:none}
.scn .sc-card:hover{border-color:var(--sc-line2)}
.scn .sc-card.cur{border-color:var(--t-primary,#ff9a3c)}
.scn .sc-card.off{cursor:default}
.scn .sc-card.arch{opacity:.62}
.scn .sc-th{position:relative;aspect-ratio:16/9;background:var(--sc-well);display:grid;place-items:center;overflow:hidden}
.scn .sc-th img{width:100%;height:100%;object-fit:cover;display:block}
.scn .sc-th .sc-ph{font:600 26px 'Space Grotesk',system-ui,sans-serif;color:var(--sc-muted)}
.scn .sc-mark{position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--c,transparent)}
.scn .sc-now{position:absolute;left:10px;top:8px;padding:3px 7px;border-radius:5px;background:var(--t-primary,#ff9a3c);color:var(--t-primary-ink,#1a0d02);font:700 10px/1.2 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.scn .sc-acts{display:flex;gap:1px;flex:none}
.scn button.sc-ic{all:unset;box-sizing:border-box;width:28px;height:28px;display:grid;place-items:center;cursor:pointer}
.scn button.sc-ic{min-height:0!important;min-width:0!important;padding:0!important;border:0!important;border-radius:8px!important;background:transparent!important;color:var(--sc-muted)!important;transform:none!important}
.scn button.sc-ic:hover,.scn button.sc-ic[aria-expanded="true"]{background:var(--sc-hover)!important;color:var(--sc-ink)!important}
.scn button.sc-star[aria-pressed="true"]{color:var(--t-key-edge,#ffcc33)!important}
.scn button.sc-col i{width:13px;height:13px;border-radius:50%;box-sizing:border-box;background:var(--c,transparent);border:1.5px solid var(--sc-muted)}
.scn button.sc-col.set i{border-color:transparent}
.scn .sc-tx{padding:7px 5px 8px 10px;display:flex;align-items:center;gap:4px;min-width:0}
.scn .sc-nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.scn .sc-tx b{font:600 14px/1.25 'Space Grotesk',system-ui,sans-serif;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;color:var(--sc-ink)}
.scn .sc-tx small{font-size:12px;color:var(--sc-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.scn .sc-tx input{width:100%;height:26px;padding:0 6px;border:1px solid var(--sc-focus);border-radius:6px;background:var(--sc-well);color:var(--sc-ink);font:600 14px 'Space Grotesk',system-ui,sans-serif;outline:none}
.scn .sc-empty{grid-column:1/-1;padding:22px 8px;color:var(--sc-muted);text-align:center}
.scn .sc-note{min-height:20px;font-size:13px;color:var(--sc-muted);display:flex;gap:10px;align-items:center}
.scn .sc-note.err{color:var(--t-err,#ff8d8b)}
.scn .sc-note button{all:unset;cursor:pointer;color:var(--t-accent-text,#9cc3ff)!important;font-weight:600;text-decoration:underline;text-underline-offset:3px;min-height:0!important;padding:0!important;border:0!important;background:transparent!important}
.sc-menu{position:fixed;z-index:400;min-width:210px;max-width:280px;padding:6px;border:1px solid var(--t-line-strong,#5a5a66);border-radius:10px;background:var(--t-panel,#15151a);color:var(--t-ink,#f4f4f6);font:400 13.5px/1.3 'Hanken Grotesk',system-ui,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.45)}
.sc-menu button.sc-mi{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-height:30px;padding:0 9px;border-radius:7px;cursor:pointer}
.sc-menu button.sc-mi:hover,.sc-menu button.sc-mi:focus-visible{background:var(--t-hover,#ffffff14)}
.sc-menu button.sc-mi[disabled]{opacity:.45;cursor:not-allowed}
.sc-menu button.sc-mi.bad{color:var(--t-err,#ff8d8b)}
.sc-menu .sc-mh{padding:7px 9px 3px;font:700 10px/1.2 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--t-muted,#9b9ca6)}
.sc-menu hr{border:0;border-top:1px solid var(--t-line,#26262c);margin:5px 0}
.sc-menu .sc-cols{display:flex;gap:6px;padding:4px 9px 6px;align-items:center}
.sc-menu .sc-cols button{all:unset;box-sizing:border-box;width:22px;height:22px;border-radius:50%;border:2px solid transparent;cursor:pointer;display:grid;place-items:center}
.sc-menu .sc-cols button::after{content:"";width:13px;height:13px;border-radius:50%;background:var(--c);border:1px solid var(--t-line-strong,#5a5a66)}
.sc-menu .sc-cols button[aria-pressed="true"]{border-color:var(--t-ink,#f4f4f6)}
.sc-menu .sc-new{display:flex;gap:6px;padding:4px 9px 6px}
.sc-menu .sc-new input{flex:1;min-width:0;height:28px;padding:0 8px;border:1px solid var(--t-line-strong,#5a5a66);border-radius:7px;background:var(--t-well,#000);color:var(--t-ink,#f4f4f6);font:inherit;outline:none}
.sc-menu .sc-new button{all:unset;box-sizing:border-box;height:28px;padding:0 10px;border:1px solid var(--t-line-strong,#5a5a66);border-radius:7px;cursor:pointer;font-weight:600}
#scWin{position:fixed;left:10vw;top:10vh;z-index:75;display:none;flex-direction:column;width:80vw;height:80vh;box-sizing:border-box;background:var(--t-panel,#16161a);color:var(--t-ink,#f4f4f6);border:1px solid var(--t-line-strong,#6e6e78);border-radius:12px;font:13px/1.45 system-ui,sans-serif;overflow:hidden}
#scWin .sc-wh{display:flex;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-bottom:1px solid var(--t-line,#2a2a30);flex:none}
#scWin .sc-wh b{font-size:14px}#scWin .sc-wh small{flex:1;color:var(--t-muted,#a6a6b0);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#scWin .sc-body{flex:1;min-height:0;padding:12px 14px 10px;--sc-min:190px;--sc-bg:var(--t-soft,#1a1a1a)}
`;
function css() { if (document.querySelector('#scnCss')) return; const s = document.createElement('style'); s.id = 'scnCss'; s.textContent = CSS; document.head.appendChild(s); }
async function call(path, body) { const r = await fetch(BR() + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The local helper answered ' + r.status); return j; }

export const thumbHTML = (p, root = '') => (p.thumb ? `<img alt="" loading="lazy" src="${esc(root)}projects/${esc(p.id)}/thumb.png?m=${encodeURIComponent(p.modified)}">` : p.still && /^stills(-[a-z]+)?\/t\d{3}\.\d{2}\.png$/.test(p.still) ? `<img alt="" loading="lazy" src="${esc(root)}projects/${esc(p.id)}/${esc(p.still)}">` /* fork (D137): no thumb.png, one of its stills */ : p.scene === 'own' || p.hasStory ? `<span class="sc-ph">${esc((p.name || '?').trim().charAt(0).toUpperCase())}</span>` : `<img alt="" loading="lazy" src="${esc(root)}assets/thumb-street-pov.jpg">`);
// what the user sees first: the open scene, then favourites, then the newest (the editor's narrow panel uses this too)
export function shortList(list, cur, max = 6) { const live = list.filter((p) => !p.archived || p.id === cur), by = (a, b) => String(b.modified).localeCompare(String(a.modified));
  const out = [...live.filter((p) => p.id === cur), ...live.filter((p) => p.id !== cur && p.star).sort(by)]; for (const p of live.filter((p) => p.id !== cur && !p.star).sort(by)) { if (out.length >= max) break; out.push(p); } return out; }

// host: an element. opt: { cur, root (URL prefix of the app, '' on the start screen), open(p), sub(p) -> html for the second line, scroll, onChange(list) }
export function mountScenes(host, opt = {}) {
  css(); const root = opt.root || '', S = { list: [], q: '', sort: 'new', f: 'all', col: '', menu: null, edit: null };
  try { const k = JSON.parse(localStorage.getItem('s3dbe-scenes-view') || '{}'); if (['new', 'name', 'color'].includes(k.sort)) S.sort = k.sort; } catch (e) {}
  host.classList.add('scn'); if (opt.scroll) host.classList.add('scroll');
  host.innerHTML = `<div class="sc-bar"><input class="sc-q" type="text" role="searchbox" autocomplete="off" spellcheck="false" placeholder="Search scenes" aria-label="Search scenes"><select class="sc-sort" aria-label="Sort"><option value="new">Last edited</option><option value="name">Name</option><option value="color">Colour mark</option></select></div><div class="sc-fl" role="group" aria-label="Filter"></div><div class="sc-grid" role="list"></div><div class="sc-note" aria-live="polite"></div>`;
  const $ = (q) => host.querySelector(q), grid = $('.sc-grid'), fl = $('.sc-fl'), noteEl = $('.sc-note'); $('.sc-sort').value = S.sort;
  const note = (msg, bad, undo) => { noteEl.className = 'sc-note' + (bad ? ' err' : ''); noteEl.textContent = msg || ''; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = undo; noteEl.appendChild(b); } };
  const cols = () => [...new Set(S.list.map((p) => p.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const shown = () => { const q = S.q.trim().toLowerCase(); let l = S.list.filter((p) => (S.f === 'arch' ? p.archived : !p.archived));
    if (S.f === 'star') l = l.filter((p) => p.star); else if (S.f === 'none') l = l.filter((p) => !p.collection); else if (S.f.startsWith('c:')) l = l.filter((p) => p.collection === S.f.slice(2));
    if (S.col) l = l.filter((p) => p.color === S.col); if (q) l = l.filter((p) => (p.name + ' ' + p.id + ' ' + (p.collection || '')).toLowerCase().includes(q));
    const t = (a, b) => String(b.modified).localeCompare(String(a.modified)), ci = (p) => { const i = COLORS.findIndex(([k]) => k === p.color); return i < 0 ? 9 : i; };
    return l.sort(S.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) || t(a, b) : S.sort === 'color' ? (a, b) => ci(a) - ci(b) || t(a, b) : (a, b) => (b.id === opt.cur) - (a.id === opt.cur) || t(a, b)); };
  const thumb = (p) => thumbHTML(p, root);
  const sub = (p) => (opt.sub ? opt.sub(p) : null) || `${p.collection ? esc(p.collection) + ' · ' : ''}${isBuilt(p) ? 'edited ' + esc(when(p.modified)) : 'not built yet'}`;
  function draw() {
    const live = S.list.filter((p) => !p.archived), n = (f) => (f === 'all' ? live.length : f === 'star' ? live.filter((p) => p.star).length : f === 'none' ? live.filter((p) => !p.collection).length : f === 'arch' ? S.list.length - live.length : live.filter((p) => p.collection === f.slice(2)).length), cs = cols();
    if (S.f.startsWith('c:') && !cs.includes(S.f.slice(2))) S.f = 'all'; if (S.f === 'arch' && !n('arch')) S.f = 'all';
    const chip = (f, label) => `<button type="button" class="sc-chip" data-f="${esc(f)}" aria-pressed="${S.f === f}">${label} <i>${n(f)}</i></button>`;
    fl.innerHTML = chip('all', 'All') + chip('star', '★ Favourites') + cs.map((c) => chip('c:' + c, esc(c))).join('') + (cs.length ? chip('none', 'No collection') : '') + (n('arch') ? chip('arch', 'Archive') : '') +
      `<span style="flex:1"></span>` + COLORS.map(([k, t, h]) => `<button type="button" class="sc-dot" data-col="${k}" style="--c:${h}" aria-pressed="${S.col === k}" title="Only ${t.toLowerCase()} marks" aria-label="Only ${t.toLowerCase()} marks"></button>`).join('');
    const l = shown();
    grid.innerHTML = l.length ? l.map((p) => { const ok = !opt.canOpen || opt.canOpen(p), on = p.id === opt.cur;
      return `<div class="sc-card${on ? ' cur' : ''}${ok ? '' : ' off'}${p.archived ? ' arch' : ''}" role="listitem" tabindex="0" data-id="${esc(p.id)}" title="${esc(on ? 'Open now' : ok ? 'Open ' + p.name : 'Not built yet: open it from the start screen')}"${on ? ' aria-current="true"' : ''}>` +
        `<div class="sc-th">${thumb(p)}<span class="sc-mark" style="--c:${HEX[p.color] || 'transparent'}"></span>${on ? '<span class="sc-now">Open now</span>' : ''}` +
        `</div><div class="sc-tx"><div class="sc-nm">${S.edit === p.id ? `<input type="text" maxlength="60" value="${esc(p.name)}" aria-label="Scene name">` : `<b>${esc(p.name)}</b>`}<small>${sub(p)}</small></div><div class="sc-acts">` +
        `<button type="button" class="sc-ic sc-star" data-act="star" aria-pressed="${p.star}" title="${p.star ? 'Favourite: click to remove' : 'Make it a favourite'}" aria-label="${p.star ? 'Remove from favourites' : 'Add to favourites'}">${STAR(p.star)}</button>` +
        `<button type="button" class="sc-ic sc-col${p.color ? ' set' : ''}" data-act="color" aria-haspopup="menu" aria-expanded="false" title="Colour mark: ${p.color ? NAME[p.color] + ', click to change or remove' : 'none, click to set one'}" aria-label="Colour mark for ${esc(p.name)}"><i style="--c:${HEX[p.color] || 'transparent'}"></i></button>` +
        `<button type="button" class="sc-ic sc-more" data-act="more" aria-haspopup="menu" aria-expanded="false" title="Rename, duplicate, collection, archive, delete" aria-label="More for ${esc(p.name)}">${DOTS}</button></div></div></div>`; }).join('')
      : `<div class="sc-empty">${S.list.length ? 'No scene matches. Clear the search or pick "All".' : 'No scenes yet.'}</div>`;
    if (S.edit) { const i = grid.querySelector('.sc-tx input'); if (i) { i.focus(); i.select(); } }
  }
  const find = (id) => S.list.find((p) => p.id === id);
  const put = (p) => { const i = S.list.findIndex((x) => x.id === p.id); if (i < 0) S.list.unshift(p); else S.list[i] = { ...S.list[i], ...p }; draw(); if (opt.onChange) opt.onChange(S.list); };
  const meta = async (id, body) => { try { put(await call(`/api/projects/${id}/meta`, body)); note(''); } catch (e) { note(e.message, true); } };
  const closeMenu = () => { if (!S.menu) return; S.menu.el.remove(); if (S.menu.btn.isConnected) S.menu.btn.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', S.menu.away, true); S.menu = null; };
  function openMenu(btn, p, only) { closeMenu(); const m = document.createElement('div'); m.className = 'sc-menu'; m.setAttribute('role', 'menu'); const cs = cols(), on = p.id === opt.cur;
    const colours = `<div class="sc-mh">Colour mark</div><div class="sc-cols"><button type="button" data-c="" style="--c:transparent" aria-pressed="${!p.color}" title="No mark" aria-label="No mark"></button>${COLORS.map(([k, t, h]) => `<button type="button" data-c="${k}" style="--c:${h}" aria-pressed="${p.color === k}" title="${t}" aria-label="${t}"></button>`).join('')}</div>`;
    if (only === 'color') { m.style.minWidth = '0'; m.innerHTML = colours; } else m.innerHTML = `<button type="button" class="sc-mi" data-m="rename" role="menuitem">Rename</button><button type="button" class="sc-mi" data-m="dup" role="menuitem">Duplicate</button><hr>` +
      colours +
      `<div class="sc-mh">Collection</div>${cs.map((c) => `<button type="button" class="sc-mi" data-col="${esc(c)}" role="menuitemradio" aria-checked="${p.collection === c}">${p.collection === c ? '✓ ' : ''}${esc(c)}</button>`).join('')}${p.collection ? '<button type="button" class="sc-mi" data-col="" role="menuitem">Take out of the collection</button>' : ''}` +
      `<div class="sc-new"><input type="text" maxlength="40" placeholder="New collection" aria-label="New collection"><button type="button" data-m="newcol">Add</button></div><hr>` +
      `<button type="button" class="sc-mi" data-m="arch" role="menuitem">${p.archived ? 'Take out of the archive' : 'Archive (hide, keep)'}</button>` +
      `<button type="button" class="sc-mi bad" data-m="del" role="menuitem"${on || p.id === 'street-pov' ? ' disabled title="' + (on ? 'This scene is open. Open another one first.' : 'The built-in scene stays.') + '"' : ''}>Delete (to the trash)</button>`;
    for (const ev of ['keydown', 'keyup', 'pointerdown', 'wheel']) m.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(m); const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = Math.max(8, r.bottom + 6 + h > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
    btn.setAttribute('aria-expanded', 'true'); const away = (e) => { if (!m.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closeMenu(); }; addEventListener('pointerdown', away, true); S.menu = { el: m, btn, away };
    const newCol = () => { const v = m.querySelector('.sc-new input').value.trim(); if (!v) return m.querySelector('.sc-new input').focus(); closeMenu(); meta(p.id, { collection: v }); };
    if (m.querySelector('.sc-new input')) m.querySelector('.sc-new input').addEventListener('keydown', (e) => { if (e.key === 'Enter') newCol(); });
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); btn.focus(); } });
    m.onclick = async (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
      if (d.c != null) { closeMenu(); return meta(p.id, { color: d.c }); } if (d.col != null) { closeMenu(); return meta(p.id, { collection: d.col }); }
      if (d.m === 'newcol') return newCol(); closeMenu();
      if (d.m === 'rename') { S.edit = p.id; return draw(); } if (d.m === 'arch') return meta(p.id, { archived: !p.archived });
      if (d.m === 'dup') { try { const c = await call(`/api/projects/${p.id}/duplicate`); put(c); note(`"${c.name}" is made.`); } catch (er) { note(er.message, true); } return; }
      if (d.m === 'del') { try { const t = await call(`/api/projects/${p.id}/trash`); S.list = S.list.filter((x) => x.id !== p.id); draw(); if (opt.onChange) opt.onChange(S.list);
        note(`"${p.name}" is in the trash (${t.folder}).`, false, async () => { try { put(await call('/api/projects/restore', { trash: t.trash })); note(`"${p.name}" is back.`); } catch (er) { note(er.message, true); } }); } catch (er) { note(er.message, true); } } };
    m.querySelector('button').focus(); }
  const open = (p) => { if (!p || (opt.canOpen && !opt.canOpen(p))) return; if (opt.open) opt.open(p); };
  grid.addEventListener('click', (e) => { const card = e.target.closest('.sc-card'); if (!card) return; const p = find(card.dataset.id), act = e.target.closest('[data-act]'); if (!p) return;
    if (act && act.dataset.act === 'star') return meta(p.id, { star: !p.star }); if (act && (act.dataset.act === 'more' || act.dataset.act === 'color')) return S.menu && S.menu.btn === act ? closeMenu() : openMenu(act, p, act.dataset.act === 'color' ? 'color' : null);
    if (e.target.closest('.sc-tx input')) return; open(p); });
  grid.addEventListener('keydown', (e) => { const inp = e.target.closest('.sc-tx input');
    if (inp) { if (e.key === 'Enter') { const id = S.edit, v = inp.value.trim(); S.edit = null; if (v && v !== find(id).name) meta(id, { name: v }); else draw(); } else if (e.key === 'Escape') { S.edit = null; draw(); } return; }
    if (e.target.classList.contains('sc-card') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(find(e.target.dataset.id)); } if (e.target.classList.contains('sc-card') && e.key === 'F2') { S.edit = e.target.dataset.id; draw(); } });
  grid.addEventListener('focusout', (e) => { if (e.target.closest('.sc-tx input') && S.edit) { const id = S.edit, v = e.target.value.trim(); S.edit = null; if (v && find(id) && v !== find(id).name) meta(id, { name: v }); else draw(); } });
  fl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f != null) S.f = b.dataset.f; if (b.dataset.col != null) S.col = S.col === b.dataset.col ? '' : b.dataset.col; draw(); });
  $('.sc-q').addEventListener('input', (e) => { S.q = e.target.value; draw(); });
  $('.sc-sort').addEventListener('change', (e) => { S.sort = e.target.value; try { localStorage.setItem('s3dbe-scenes-view', JSON.stringify({ sort: S.sort })); } catch (er) {} draw(); });
  const api = { set(list) { if (S.edit || S.menu) { const ids = new Set(list.map((p) => p.id)); if (!ids.has(S.edit)) S.edit = null; S.list = list.slice(); return; } S.list = list.slice(); draw(); },   // a refresh must not take a name being typed or an open menu away
    async load() { try { const r = await fetch(BR() + '/api/projects'); if (!r.ok) throw new Error(r.status); api.set(await r.json()); note(''); return S.list; } catch (e) { note('The local helper is not running, so the scenes cannot be listed. Start it with: npm start', true); return null; } },
    get list() { return S.list; }, redraw: draw, note, focus() { $('.sc-q').focus(); }, close: closeMenu };
  draw(); return api;
}
// the editor's window (Shift+S): the same grid in a floating window like Lucia's and the Cast's (drag the head, resize at the corner,
// the place is kept). Made once; opt as for mountScenes, the newest opt wins. Returns { toggle, close, shown }.
let win = null;
export function openScenesDialog(opt = {}) {
  css();
  if (!win) { const el = document.createElement('div'); el.id = 'scWin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'All scenes');
    el.innerHTML = `<div class="sc-wh"><b>All scenes</b><small>Click a scene to open it. Your work in this one is saved first.</small></div><div class="sc-body"></div>`;
    for (const ev of ['keydown', 'keyup', 'wheel']) el.addEventListener(ev, (e) => { if (!(ev === 'keydown' && e.key === 'Escape')) e.stopPropagation(); });
    document.body.appendChild(el); win = { el, opt, sc: null };
    win.shown = () => el.style.display === 'flex';
    win.close = () => { if (!win.shown()) return; win.sc.close(); el.style.display = 'none'; if (win.opt.onClose) win.opt.onClose(win.sc.list); };
    win.sc = mountScenes(el.querySelector('.sc-body'), { scroll: true, get cur() { return win.opt.cur; }, get root() { return win.opt.root; }, canOpen: (p) => !win.opt.canOpen || win.opt.canOpen(p), open: (p) => win.opt.open && win.opt.open(p), onChange: (l) => win.opt.onChange && win.opt.onChange(l) });
    makeFloating(el, 'scenes', { head: '#scWin .sc-wh', close: win.close, x: true, resize: { w: 520, h: 360 } }); }
  win.opt = opt; if (win.shown()) { win.close(); return win; }
  win.el.style.display = 'flex'; if (opt.list) win.sc.set(opt.list); win.sc.load().then(() => { if (win.shown()) win.sc.focus(); }); return win;
}
