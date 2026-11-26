// States (fork file, ADR 0004, AK11): one look for loading, empty and error messages, and one banner when the local
// helper (bridge.mjs) does not answer. The banner watches every request the page sends to the helper, so the many places
// that talk to it need no code of their own: a failed request shows the banner, the next answer hides it. While it is
// shown it asks the helper again every 5 s and on Retry. Loaded by the editor, the start screen, the build view and the
// generations page (through their imports), never by the render page (ADR 0005). Styles live in theme.css.
//   stateHTML(kind, text)                -> '<p class="st-msg st-loading|st-empty|st-error" role=…>text</p>'
//   addEventListener('helper-up', fn)    -> the helper answers again after it was down (reload a list)
//   addEventListener('helper-down', fn)  -> the helper stopped answering
const BR = (typeof window !== 'undefined' && window.BRIDGE_URL) || 'http://127.0.0.1:5812';
const ROLE = { loading: 'status', empty: 'status', error: 'alert' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** One message in the common style. kind: loading, empty or error. */
export function stateHTML(kind, text) {
  const role = ROLE[kind]; if (!role) throw new Error('stateHTML: unknown kind ' + kind);
  return `<p class="st-msg st-${kind}" role="${role}">${esc(text)}</p>`;
}

let down = null, el = null, again = 0;   // down: null = not known yet, true, false

function banner() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'stBanner'; el.setAttribute('role', 'alert'); el.hidden = true;
  el.innerHTML = '<span class="st-dot" aria-hidden="true"></span><span class="st-txt">The local helper is not reachable, so nothing loads, saves or sends. Start it with: <code>npm start</code></span><button type="button" title="Ask the helper again">Retry</button>';
  for (const ev of ['keydown', 'pointerdown', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation());   // keep the editor's shortcuts and menus out
  el.querySelector('button').onclick = (e) => { e.stopPropagation(); check(true); };
  (document.body || document.documentElement).appendChild(el);
  return el;
}

function setDown(v) {
  const was = down; down = v;
  if (v) { banner().hidden = false; clearInterval(again); again = setInterval(() => check(false), 5000); if (was !== true) dispatchEvent(new Event('helper-down')); return; }
  clearInterval(again); if (el) el.hidden = true;
  if (was === true) dispatchEvent(new Event('helper-up'));
}

let checking = null;
/** Asks the helper once (its info route). `loud`: the Retry button shows that it is checking. */
export function check(loud) {
  if (checking) return checking;
  const b = loud && el && el.querySelector('button'); if (b) { b.disabled = true; b.textContent = 'Checking…'; }
  checking = fetch(BR + '/api/info', { cache: 'no-store' }).then(() => true, () => false)
    .finally(() => { checking = null; if (b) { b.disabled = false; b.textContent = 'Retry'; } });
  return checking;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__stateUi) {
  window.__stateUi = true;
  const f0 = window.fetch;
  window.fetch = function (u, o) {
    const p = f0.apply(this, arguments), url = String(u && u.url ? u.url : u);
    if (!url.startsWith(BR)) return p;
    // Any answer (even an error status) means the helper runs; only a failed connection means it does not.
    return p.then((r) => { setDown(false); return r; }, (e) => { if (!(e && e.name === 'AbortError')) setDown(true); throw e; });
  };
  const first = () => check(false);
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', first, { once: true }); else setTimeout(first, 0);
}
