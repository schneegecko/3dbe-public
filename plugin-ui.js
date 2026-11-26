// ADR 0021: the browser modules plugins register with addUi(), loaded once per page after the editor's own modules.
// The helper lists them in /api/info (pluginUi); the page server serves them at /plugins/<id>/<file>. Without a plugin,
// or with the helper down, the list is empty and the page shows the core alone.
let P = null;
/** the loaded plugin modules (never throws; a module that fails to load is left out and named in the console) */
export function pluginUi(bridge) {
  if (P) return P;
  const BR = bridge || window.BRIDGE_URL || 'http://127.0.0.1:5812';
  P = fetch(BR + '/api/info', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    .then((I) => Promise.all(((I && I.pluginUi) || []).filter((u) => /^\/plugins\/[a-z][a-z0-9-]*\/[\w./-]+\.m?js(\?v=[\w.-]+)?$/.test(u) && !u.includes('..'))
      .map((u) => import(u).catch((e) => { console.error('A plugin module failed to load: ' + u, e); return null; }))))
    .then((a) => a.filter(Boolean));
  return P;
}
