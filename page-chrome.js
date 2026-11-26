// The brand and the page foot of every page outside the editor (fork file, D137): the start screen, Build, Generations and Docs.
// The brand is the editor's: the logo, "3DBE" and under it small "vio edition", which tells this fork from the original.
// The foot has the version of this copy on the left (as the editor's page bar has it) and on the right the links to the docs, the
// changelog and the credit brand/README.md requires. The editor keeps its own header (editor.js, shell.css) and page bar (credit-ui.js).
const ROOT = new URL('./', import.meta.url), BR = window.BRIDGE_URL || 'http://127.0.0.1:5812';
export const TEIN_URL = 'https://tein.ai/open-source/seedance-3d-blockout-editor', EDITION = 'vio edition';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// fork (D138): the brand's classes are its own (pc-b, pc-t); .bx is the box of every panel (theme.css)
const CSS = `.pc-b{display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:inherit;border-radius:6px;padding:2px 6px 2px 2px}
.pc-b:focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:2px}
.pc-b img{display:block;width:47px;height:28px;flex:none}
.pc-t{display:flex;flex-direction:column;gap:3px;line-height:1}
.pc-t b{font:700 16px/1 'Space Grotesk',system-ui,sans-serif;letter-spacing:.02em}
.pc-t i{font:600 9px/1 'IBM Plex Mono',ui-monospace,monospace;font-style:normal;letter-spacing:.14em;text-transform:uppercase;opacity:.62}
.pf{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 18px;width:100%;box-sizing:border-box;font:500 12px/1.3 system-ui,sans-serif;color:var(--muted,#8b8d98)}
.pf a{color:inherit;text-decoration:none;border-radius:3px} .pf a:hover{text-decoration:underline;color:var(--text,inherit)} .pf a:focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:2px}
.pf-r{display:flex;flex-wrap:wrap;gap:4px 14px;margin-left:auto}`;
function css() { if (document.getElementById('pcCss')) return; const st = document.createElement('style'); st.id = 'pcCss'; st.textContent = CSS; document.head.appendChild(st); }

/** the brand as one link; href: where it goes (the start screen) */
export function brandHTML(href = 'index.html', title = '3DBE start screen: all projects') { css();
  return `<a class="pc-b" href="${esc(href)}" title="${esc(title)}"><img src="${esc(new URL('brand/3dbe-orbs-96.png', ROOT).href)}" alt="" width="47" height="28"><span class="pc-t"><b>3DBE</b><i>${EDITION}</i></span></a>`; }

const getJSON = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
/** the version of this copy: from the helper, else from package.json, else null */
export async function versionInfo() { try { const i = await getJSON(BR + '/api/info'); if (i.version) return i; } catch (e) {} try { return { version: (await getJSON(new URL('package.json', ROOT))).version }; } catch (e) { return null; } }

/** fills `el` with the page foot. It shows at once; the version comes in when it is read. */
export function mountFoot(el) { if (!el) return; css(); const docs = new URL('docs.html', ROOT).href;
  el.classList.add('pf'); el.innerHTML = `<span class="pf-l" data-v></span><span class="pf-r"><a href="${esc(docs)}">Docs</a><a href="${esc(docs)}#changelog">Changelog</a><a href="${TEIN_URL}" target="_blank" rel="noopener" title="Seedance 3D Blockout Editor by Sirio Berati. This copy is a fork: 3DBE, ${EDITION}.">Built by Tein on the Tein API</a></span>`;
  versionInfo().then((i) => { const v = el.querySelector('[data-v]'); if (!v || !i) return;
    v.innerHTML = `<a href="${esc(docs)}#changelog" title="${esc(['3DBE ' + EDITION + ' v' + i.version, i.commitFull && 'Commit ' + i.commitFull, i.branch && 'Branch ' + i.branch, i.dirty && 'Local changes: tracked files differ from this commit', 'Click: what changed'].filter(Boolean).join('\n'))}">3DBE ${EDITION} · v${esc(i.version)}${i.commit ? ' · ' + esc(i.commit) : ''}${i.dirty ? ' · local changes' : ''}</a>`; }); }
