// Page bar ends (fork file): left the version and commit of this copy, right the credit for the original that
// brand/README.md requires (the Tein logo unmodified and the "Built by Tein" notice, visible in the app). shell.js loads it
// with a dynamic import after the first paint, in the editor only, never on the render page (ADR 0005). Styles in this file.
//   import('./credit-ui.js').then((m) => m.mountCredit(document.getElementById('shPages')))
import { teinLogo } from './brand/tein-logo.js';   // the editor already loaded it (editor.js), so no extra request
const ROOT = new URL('./', import.meta.url), BR = window.BRIDGE_URL || 'http://127.0.0.1:5812';
export const REPO = 'https://github.com/schneegecko/3dbe', TEIN_URL = 'https://tein.ai/open-source/seedance-3d-blockout-editor';
export const CREDIT = 'Built by Tein · Seedance 3D Blockout Editor by Sirio Berati';
const LIGHT = ['light', 'sepia'];   // brand/README.md: ink #16161a on light grounds, #f4f4f6 on dark ones; no other colour change
const GH = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';
// The ends are the bar's first and last items (D57): the version left before Scene (it may shrink with an ellipsis), the
// credit right, never cut; the page bar's tools drop words before they would touch an end (D69). Below 1800 px the
// credit keeps "Built by Tein · Sirio Berati" next to the logo, the full line stays in the tooltip.
const CSS = `#ed #shPages .sh-end { display: flex; align-items: center; gap: 8px; min-width: 0; font: 500 11px/1 system-ui, sans-serif; color: var(--t-muted, #b4b6be); white-space: nowrap; }
#ed #shPages .sh-end[hidden] { display: none; }
#ed #shPages .sh-l { order: -1; flex: 0 1 auto; max-width: 24%; padding-right: 10px; }
#ed #shPages .sh-r { order: 9; flex: none; padding-left: 10px; }
#ed #shPages .sh-end a { color: inherit; text-decoration: none; display: flex; align-items: center; gap: 6px; min-width: 0; border-radius: 3px; }
#ed #shPages .sh-end a:hover { color: var(--t-ink, #ececee); }
#ed #shPages .sh-end a:hover .sh-tx { text-decoration: underline; }
#ed #shPages .sh-end a:focus-visible { outline: 2px solid var(--t-focus, #7fb6ff); outline-offset: 2px; }
#ed #shPages .sh-tx { overflow: hidden; text-overflow: ellipsis; }
#ed #shPages .sh-gh { flex: none; padding: 2px; }
#ed #shPages .sh-gh svg { display: block; width: 14px; height: 14px; fill: currentColor; }
@media (max-width: 1799px) { #ed #shPages .sh-long { display: none; } }`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inkFor = (theme) => (LIGHT.includes(theme) ? '#16161a' : '#f4f4f6');
const day = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); };
const getJSON = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };

/** The left end from the helper's /api/info; if the helper is down, the version from package.json; else nothing. */
export async function fillVersion(box) {
  let i; try { i = await getJSON(BR + '/api/info'); if (!i.version) throw new Error('old helper'); }
  catch (e) { try { i = { version: (await getJSON(new URL('package.json', ROOT))).version }; } catch (e2) { box.hidden = true; return; } }
  if (!i.version) { box.hidden = true; return; }
  const tip = ['3DBE v' + i.version, i.commitFull && 'Commit ' + i.commitFull, i.commitDate && 'Committed ' + day(i.commitDate), i.branch && 'Branch ' + i.branch, i.node && 'Node ' + i.node,
    i.dirty && 'Local changes: tracked files differ from this commit', 'Click: open the changelog'].filter(Boolean).join('\n');
  box.innerHTML = `<a class="sh-v" href="${esc(new URL('docs.html#changelog', ROOT).href)}" target="_blank" rel="noopener" title="${esc(tip)}"><span class="sh-tx">v${esc(i.version)}${i.commit ? ' · ' + esc(i.commit) : ''}${i.dirty ? ' · local changes' : ''}</span></a>` +
    (i.commitFull ? `<a class="sh-gh" href="${REPO}/commit/${esc(i.commitFull)}" target="_blank" rel="noopener" title="Open commit ${esc(i.commit)} on GitHub" aria-label="Open commit ${esc(i.commit)} on GitHub">${GH}</a>` : '');
  box.hidden = false;
}

function paintLogo(a) { const s = a.querySelector('.sh-logo'), ink = inkFor(document.documentElement.dataset.theme); if (s.dataset.ink !== ink) { s.dataset.ink = ink; s.innerHTML = teinLogo(12, 13, 4, ink); } }

/** Adds both ends to the page bar once. */
export function mountCredit(bar) {
  if (!bar || bar.querySelector('.sh-end')) return;
  if (!document.getElementById('shCreditCss')) { const st = document.createElement('style'); st.id = 'shCreditCss'; st.textContent = CSS; document.head.appendChild(st); }
  const v = document.createElement('div'); v.className = 'sh-end sh-l'; v.id = 'shVer'; v.hidden = true;
  const c = document.createElement('div'); c.className = 'sh-end sh-r'; c.id = 'shCredit';
  c.innerHTML = `<a href="${TEIN_URL}" target="_blank" rel="noopener" title="${esc(CREDIT)}" aria-label="${esc(CREDIT)}"><span class="sh-logo"></span><span class="sh-tx">Built by Tein · <span class="sh-long">Seedance 3D Blockout Editor by </span>Sirio Berati</span></a>`;
  for (const e of [v, c]) e.addEventListener('contextmenu', (ev) => ev.stopPropagation());   // the browser's own link menu, not the bar's icons switch
  bar.append(v, c); paintLogo(c);
  new MutationObserver(() => paintLogo(c)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  fillVersion(v); addEventListener('helper-up', () => fillVersion(v));
}
