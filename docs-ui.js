// Docs page (fork file, D137): the wiki, the changelog, the providers that are connected and the developer papers of this copy.
// Everything is read through the local helper (docs.mjs: /api/docs, /api/docs/page/<id>, /api/docs/search); the page keeps nothing.
// Routes are in the hash: #/<page id>, #/<page id>#<heading>, #/search?q=words. "#changelog" (the link of the page foot) opens the changelog.
import { esc, render, parseChangelog, mark, inline } from './docs-core.js';
import { brandHTML, mountFoot, versionInfo } from './page-chrome.js';
import { AFF, AFF_NOTE, SUPPORT, affLink } from './links.js';   // fork (D138)
import { pluginUi } from './plugin-ui.js';   // ADR 0021: a plugin adds its partner links (addAff) and lines (docsHTML)
import { mountSwitcher } from './theme-ui.js';
const BR = window.BRIDGE_URL || 'http://127.0.0.1:5812', ROOT = new URL('./', import.meta.url);
const getJSON = async (p) => { const r = await fetch(BR + p, { cache: 'no-store' }); let j = null; try { j = await r.json(); } catch (e) {} if (!r.ok) throw new Error((j && j.error) || 'The helper answered ' + r.status + '.'); return j; };
const day = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { dateStyle: 'medium' }); };
const LANG = { de: 'German', en: 'English' };

export function mountDocs({ top, nav, main, toc, foot }) {
  top.innerHTML = `${brandHTML()}<span class="sub">Docs</span><span class="sp"></span><label class="dk-search"><input type="search" id="dkQ" placeholder="Search the docs and the changelog" aria-label="Search the docs and the changelog" autocomplete="off"><kbd>/</kbd></label><a href="index.html?editor=1">Editor</a><a href="index.html">Start screen</a>`;
  try { mountSwitcher(top); } catch (e) {}
  mountFoot(foot);
  const q = top.querySelector('#dkQ'); let chapters = [], pages = new Map(), ver = null, seq = 0, timer = 0;
  const route = () => { const h = location.hash; if (h === '#changelog') return { id: 'changelog', anchor: '' }; const s = /^#\/search\?q=(.*)$/.exec(h); if (s) return { search: decodeURIComponent(s[1]) }; const m = /^#\/([a-z0-9-]+)(?:#(.+))?$/.exec(h); return m ? { id: m[1], anchor: m[2] ? decodeURIComponent(m[2]) : '' } : { id: '' }; };
  // a relative link in a Markdown file: another page of the docs when the file is one, else the file itself
  const resolver = (page) => (rel) => { if (!page || !page.path || /^[a-z]+:/i.test(rel)) return ''; const [file, anchor] = rel.split('#'), base = page.path.split('/').slice(0, -1), parts = [...base, ...file.split('/')].reduce((a, s) => (s === '..' ? a.slice(0, -1) : s === '.' || !s ? a : [...a, s]), []), p = parts.join('/'), hit = [...pages.values()].find((x) => x.path === p); if (hit) return '#/' + hit.id + (anchor ? '#' + anchor : ''); return /\.(md|png|jpg|pdf|html|json|mjs|js)$/i.test(p) ? new URL(p, ROOT).href : ''; };

  function paintNav(cur) { nav.innerHTML = chapters.map((c) => { const item = (p) => `<a href="#/${p.id}"${p.id === cur ? ' aria-current="page"' : ''}><span>${esc(p.title)}</span>${p.status ? `<small class="st-${esc(p.status)}">${esc(p.status)}</small>` : p.lang === 'de' ? '<small>de</small>' : p.live ? '<small>live</small>' : ''}</a>`;
      const adr = c.pages.filter((p) => /^adr-\d{4}/.test(p.id)), rest = c.pages.filter((p) => !adr.includes(p));
      return `<h4 title="${esc(c.about || '')}">${esc(c.title)}</h4>${rest.map(item).join('')}${adr.length ? `<details${adr.some((p) => p.id === cur) ? ' open' : ''}><summary>Decisions (ADR) · ${adr.length}</summary>${adr.map(item).join('')}</details>` : ''}`; }).join(''); }
  function paintToc(list, title = 'On this page') { toc.innerHTML = list.length ? `<h4>${esc(title)}</h4>` + list.map((t) => `<a class="l${t.level}" href="${esc(t.href)}">${esc(t.text)}</a>`).join('') : ''; }
  const crumb = (p, extra = '') => `<p class="dk-crumb"><span>${esc(p.chapter || '')}</span>${p.lang === 'de' ? '<span class="tag">German</span>' : ''}${p.status ? `<span class="tag">${esc(p.status)}</span>` : ''}${extra}</p>`;
  const jump = (anchor) => { if (!anchor) { window.scrollTo(0, 0); return; } const el = document.getElementById(anchor); if (el) el.scrollIntoView({ block: 'start' }); };

  async function showPage(id, anchor, words) { const my = ++seq, info = pages.get(id); if (!info) { main.innerHTML = `<div class="dk-art"><h1>Not in this copy</h1><p class="dk-note">The page “${esc(id)}” is not part of this copy of 3DBE. Some developer papers are left out of the Windows package.</p></div>`; paintNav(''); paintToc([]); return; }
    paintNav(id); document.title = info.title + ' · Docs · 3DBE';
    if (id === 'connections') return showConnections(info, my); let pg; try { pg = await getJSON('/api/docs/page/' + id); } catch (e) { if (my === seq) main.innerHTML = `<div class="dk-art"><h1>${esc(info.title)}</h1><p class="dk-note">${esc(e.message)}</p></div>`; return; } if (my !== seq) return;
    if (id === 'changelog') return showChangelog(info, pg, anchor, words);
    const r = render(pg.markdown, { page: id, resolve: resolver(info) }); let html = r.html; if (words && words.length) html = mark(html, words);
    main.innerHTML = `<article class="dk-art">${crumb(info)}${/^<h1/.test(html.trim()) ? '' : `<h1>${esc(info.title)}</h1>`}${html}<p class="dk-meta">${esc(pg.path)}${pg.modified ? ' · last changed ' + esc(day(pg.modified)) : ''}</p></article>`;
    paintToc(r.toc.map((t) => ({ ...t, href: '#/' + id + '#' + t.id }))); jump(anchor || (words && words.length ? (main.querySelector('mark') ? (main.querySelector('mark').closest('h2,h3,p,li,td') || {}).id : '') : '')); if (words && words.length && !anchor) { const m = main.querySelector('mark'); if (m) m.scrollIntoView({ block: 'center' }); } main.focus({ preventScroll: true }); }

  // ---- the changelog: one card per version, filters by sort of change and by words
  let clGroup = 'all', clFind = '';
  function showChangelog(info, pg, anchor, words) { const keyOf = (t) => { const w = String(t).split(/[ (,]/)[0]; return w === 'Known' || w === 'Not' ? 'Known limits' : w; } /* "Changed (round 7)" is a change, "Known, not changed" a known limit */, rels = parseChangelog(pg.markdown), groups = [...new Set(rels.flatMap((r) => r.groups.map((g) => keyOf(g.title))))]; if (words && words.length && !clFind) clFind = words.join(' ');
    const paint = () => { const fw = clFind.toLowerCase().split(/\s+/).filter((w) => w.length > 1), keepItem = (it) => !fw.length || fw.every((w) => it.toLowerCase().includes(w));
      const cards = rels.map((r) => { const gs = r.groups.filter((g) => clGroup === 'all' || keyOf(g.title) === clGroup).map((g) => ({ title: g.title, items: g.items.filter(keepItem) })).filter((g) => g.items.length); if (!gs.length && (fw.length || clGroup !== 'all' || !r.intro.length)) return '';
        const here = ver && r.version === ver.version; return `<section class="dk-rel" id="${esc(r.id)}"><header><b>${esc(r.version ? 'v' + r.version : r.heading)}</b>${r.date ? `<time datetime="${esc(r.date)}">${esc(day(r.date + 'T12:00:00'))}</time>` : ''}${here ? '<span class="here">this copy</span>' : ''}</header>${!fw.length && clGroup === 'all' ? r.intro.map((t) => '<p>' + inline(t) + '</p>').join('') : ''}${gs.map((g) => `<h5>${esc(g.title)}</h5><ul>${g.items.map((it) => '<li>' + mark(inline(it, { page: 'changelog' }), fw) + '</li>').join('')}</ul>`).join('')}</section>`; }).filter(Boolean);
      main.querySelector('#clList').innerHTML = cards.join('') || '<p class="dk-note">No entry matches.</p>'; main.querySelectorAll('.dk-chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === clGroup))); };
    main.innerHTML = `<article class="dk-art" style="max-width:940px">${crumb(info)}<h1>Changelog</h1><p class="dk-note">What changed in which version of this fork. ${ver ? 'This copy is <b>v' + esc(ver.version) + '</b>' + (ver.commit ? ' (' + esc(ver.commit) + ')' : '') + '.' : ''}</p>
<div class="dk-chips" role="group" aria-label="Sort of change">${['all', ...groups].map((g) => `<button type="button" class="dk-chip" data-g="${esc(g)}">${esc(g === 'all' ? 'All' : g)}</button>`).join('')}<input type="search" id="clFind" placeholder="Filter the changelog" aria-label="Filter the changelog" value="${esc(clFind)}"></div><div id="clList"></div></article>`;
    paint(); main.querySelector('.dk-chips').addEventListener('click', (e) => { const b = e.target.closest('.dk-chip'); if (!b) return; clGroup = b.dataset.g; paint(); }); main.querySelector('#clFind').addEventListener('input', (e) => { clFind = e.target.value; paint(); });
    paintToc(rels.filter((r) => r.version).slice(0, 40).map((r) => ({ level: 2, text: 'v' + r.version + (r.date ? ' · ' + r.date : ''), href: '#/changelog#' + r.id })), 'Versions'); jump(anchor); }

  // ---- providers and connections: live from the helper, nothing stored
  async function showConnections(info, my) { main.innerHTML = `<article class="dk-art" style="max-width:none">${crumb(info, '<span class="tag">live</span>')}<h1>Providers and connections</h1><p class="dk-note">Reading the helper …</p></article>`; paintToc([]);
    let P = null, I = null, PU = [], err = ''; try { [P, I, PU] = await Promise.all([getJSON('/api/providers'), getJSON('/api/info').catch(() => null), pluginUi(BR).catch(() => [])]); } catch (e) { err = e.message; } if (my !== seq) return;
    if (!P) { main.querySelector('.dk-note').textContent = 'The helper could not be read (' + err + '). Start 3DBE and reload this page.'; return; }
    const lim = (L, k, unit) => (L && L[k] != null ? (Array.isArray(L[k]) ? L[k][0] + ' to ' + L[k][1] : L[k]) + (unit ? ' ' + unit : '') : 'no limit named'), yes = (n) => (n > 1 ? 'yes, up to ' + (n - 1) + ' next to the blockout' : 'no, the blockout only');
    const card = (p) => { const a = p.auth || {}, on = !!a.set, state = a.kind === 'local' ? (a.state === 'ready' ? 'Ready' + (a.workflow ? ' · ' + a.workflow : '') : a.state || 'Not ready') : on ? (a.label || 'Connected') + (a.last4 ? ' · key …' + a.last4 : '') : 'Not connected';
      return `<div class="dk-card"><h3><span class="dk-dot${on ? (a.kind === 'local' && a.state !== 'ready' ? ' warn' : ' on') : ''}"></span>${esc(p.label)}${p.id === P.default ? ' <small class="dk-note">default</small>' : ''}</h3><div class="dk-note">${esc(state)}${a.since ? ' · since ' + esc(day(a.since)) : ''}</div>
<dl><dt>Billed in</dt><dd>${esc(p.unit || 'nothing, runs here')}${p.plans ? ' · plans ' + esc(p.plans.join(', ')) : ''}</dd><dt>Draft</dt><dd>${esc((p.draft && p.draft.resolution) || '480p')}${p.finalize && p.finalize.length ? ' · finalize ' + esc(p.finalize.join(', ')) : ' · no finalize'}</dd>
<dt>Take</dt><dd>${esc(lim(p.limits, 'secs', 's'))}</dd><dt>Pictures</dt><dd>up to ${esc(String((p.limits || {}).images ?? '?'))}</dd><dt>Reference videos</dt><dd>${esc(yes((p.limits || {}).videos || 1))}${(p.limits || {}).videoSecs ? ', all videos under ' + esc(String(p.limits.videoSecs)) + ' s' : ''}</dd>
<dt>Sound</dt><dd>${(p.limits || {}).audios ? 'up to ' + esc(String(p.limits.audios)) + ((p.limits || {}).audioSecs ? ', ' + esc(String(p.limits.audioSecs)) + ' s in total' : '') : 'none'}</dd><dt>Prompt</dt><dd>${(p.limits || {}).promptChars ? 'up to ' + esc(String(p.limits.promptChars)) + ' characters' : 'no limit named'}</dd></dl>${p.hint ? `<p>${esc(p.hint)}</p>` : ''}${!on && a.how ? `<p>${esc(a.how)}</p>` : ''}</div>`; };
    main.innerHTML = `<article class="dk-art" style="max-width:none">${crumb(info, '<span class="tag">live</span>')}<h1>Providers and connections</h1>
<p class="dk-note" style="max-width:860px">Read from the local helper just now. Keys and sign-ins are kept in your user profile, never in the folder of 3DBE. Connect or check a provider in the editor: Settings, Video platforms.</p>
<h2 id="state">The helper</h2><div class="dk-cards"><div class="dk-card"><h3><span class="dk-dot ${P.sending ? 'warn' : 'on'}"></span>Paid sending</h3><div class="dk-note">${P.locked ? 'Locked off for this run' : P.sending ? 'ON: the next send is paid' : 'Off. It is off at every start and after every send.'}</div><dl><dt>Network</dt><dd>${P.network ? 'on' : 'off: no provider is reached'}</dd>${I ? `<dt>Version</dt><dd>${esc(I.version || '?')}${I.commit ? ' · ' + esc(I.commit) : ''}${I.dirty ? ' · local changes' : ''}</dd><dt>Prompt writer</dt><dd>${esc(I.promptWriter || '?')}</dd><dt>Drafts folder</dt><dd><code>${esc(I.drafts || '?')}</code></dd><dt>Node</dt><dd>${esc(I.node || '?')}</dd>` : ''}</dl></div></div>
<h2 id="providers">Video providers</h2><div class="dk-cards">${(P.providers || []).map(card).join('')}</div><p class="dk-note">What a provider cannot take is refused on “Check it and send” with the reason, before anything is paid. See <a href="#/send-and-prices">Send and prices</a>.</p>
<h2 id="accounts">No account yet?</h2><p>These are affiliate links. ${esc(AFF_NOTE)} The other links of 3DBE are plain links.</p><ul>${Object.keys(AFF).map((id) => `<li>${affLink(id)}</li>`).join('')}</ul>
${(PU || []).map((m) => (typeof m.docsHTML === 'function' ? m.docsHTML() : '')).join('')}${SUPPORT.url ? `<p>3DBE is free. If it saves you time, you can support the work directly: <a href="${esc(SUPPORT.url)}" target="_blank" rel="noopener">${esc(SUPPORT.url.replace('https://', ''))}</a>.</p>` : ''}</article>`;
    paintToc([{ level: 2, text: 'The helper', href: '#/connections#state' }, { level: 2, text: 'Video providers', href: '#/connections#providers' }, { level: 2, text: 'No account yet?', href: '#/connections#accounts' }]); }

  // ---- search over every page and the changelog
  async function showSearch(text) { const my = ++seq; paintNav(''); paintToc([]); document.title = 'Search · Docs · 3DBE'; if (q.value !== text) q.value = text;
    if (text.trim().length < 2) { main.innerHTML = '<div class="dk-art"><h1>Search</h1><p class="dk-note">Type two letters or more. Every word has to be in the same section.</p></div>'; return; }
    let r; try { r = await getJSON('/api/docs/search?q=' + encodeURIComponent(text)); } catch (e) { if (my === seq) main.innerHTML = `<div class="dk-art"><h1>Search</h1><p class="dk-note">${esc(e.message)}</p></div>`; return; } if (my !== seq) return; const ws = r.words || [];
    main.innerHTML = `<div class="dk-art"><p class="dk-crumb"><span>Search</span></p><h1>${r.hits.length} ${r.hits.length === 1 ? 'section' : 'sections'} for “${esc(text)}”</h1>${r.hits.map((h) => `<a class="dk-hit" href="#/${h.id}${h.anchor ? '#' + encodeURIComponent(h.anchor) : ''}" data-words="${esc(ws.join(' '))}"><b>${mark(esc(h.title), ws)}</b>${h.heading ? `<small>${mark(esc(h.heading), ws)}</small>` : ''}<small>${esc(h.chapter)}</small><p>${mark(esc(h.snippet), ws)}</p></a>`).join('') || '<p class="dk-note">Nothing found. Try one word, or a word of the interface such as “Paid sending”.</p>'}</div>`; }

  let pending = null;   // the words and the heading of the hit that was clicked, for the page that opens next
  main.addEventListener('click', (e) => { const a = e.target.closest('a.dk-hit'); if (a) pending = { words: a.dataset.words.split(' ').filter(Boolean) }; });
  function go() { const r = route(); if (r.search != null) return showSearch(r.search); const id = r.id || (chapters[0] && chapters[0].pages[0] && chapters[0].pages[0].id) || 'changelog', p = pending; pending = null;
    showPage(id, r.anchor, p ? p.words : null); }
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { const t = q.value.trim(); if (t.length >= 2) location.hash = '#/search?q=' + encodeURIComponent(t); else if (/^#\/search/.test(location.hash)) location.hash = '#/'; }, 220); });
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); q.select(); } if (e.key === 'Escape' && document.activeElement === q) { q.value = ''; q.blur(); if (/^#\/search/.test(location.hash)) history.back(); } });
  window.addEventListener('hashchange', go);
  (async () => { main.innerHTML = '<div class="dk-art"><p class="dk-note">Reading the docs …</p></div>'; ver = await versionInfo();
    try { chapters = (await getJSON('/api/docs')).chapters || []; } catch (e) { main.innerHTML = `<div class="dk-art"><h1>Docs</h1><p class="dk-note">The local helper could not be read (${esc(e.message)}). Start 3DBE and reload this page. An older helper has no docs yet: close its window and start 3DBE again.</p><p class="dk-note">The changelog as a plain file: <a href="CHANGELOG.md">CHANGELOG.md</a></p></div>`; return; }
    for (const c of chapters) for (const p of c.pages) pages.set(p.id, { ...p, chapter: c.title }); go(); })();
}
