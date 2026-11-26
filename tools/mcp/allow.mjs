// fork (D142): the routes of the local helper (bridge.mjs) that the headless API may call. An allowlist, not a denylist:
// a route that is not here is refused before anything goes out. Nothing here spends money, touches a key, a sign-in,
// the paid switch, or removes a project. Used by tools/mcp/3dbe-mcp.mjs and documented in docs/guides/HEADLESS.md.

// fork (D142): the same id rule as okId() in bridge.mjs (projects and drafts)
export const ID = /^[a-z0-9][a-z0-9-]{2,60}$/;
export const STILL = /^t[\d.]+\.(png|jpg)$/i;   // the names buildState() lists
const I = '[a-z0-9][a-z0-9-]{2,60}';

// fork (D142): method, path pattern, the query keys it may carry
export const ROUTES = [
  ['GET', /^\/api\/info$/, []],
  ['GET', /^\/api\/projects$/, []],
  ['POST', /^\/api\/projects$/, []],
  ['GET', new RegExp(`^/api/projects/${I}/build$`), []],
  ['POST', new RegExp(`^/api/projects/${I}/build/(start|stop)$`), []],
  ['GET', new RegExp(`^/api/projects/${I}/stills/t[\\d.]+\\.(png|jpg)$`, 'i'), []],
  ['GET', new RegExp(`^/api/projects/${I}/editor-project\\.json$`), []],
  ['GET', new RegExp(`^/api/projects/${I}/beats$`), []],
  ['GET', new RegExp(`^/api/projects/${I}/job/export$`), []],
  ['POST', new RegExp(`^/api/projects/${I}/job/export$`), []],
  ['GET', /^\/api\/drafts$/, []],
  ['POST', /^\/api\/drafts$/, []],
  ['GET', new RegExp(`^/api/drafts/${I}$`), []],
  ['POST', new RegExp(`^/api/drafts/${I}/prompt$`), []],
  ['GET', new RegExp(`^/api/drafts/${I}/quote$`), ['provider']],
];

/** true when this method, path and query are on the list. `query` is an object of strings. */
export function allowed(method, pathname, query = {}) {
  if (typeof pathname !== 'string' || pathname.includes('..') || pathname.includes('%') || pathname.includes('\\')) return false;
  const r = ROUTES.find(([m, re]) => m === method && re.test(pathname)); if (!r) return false;
  return Object.keys(query || {}).every((k) => r[2].includes(k) && /^[a-z0-9-]{1,30}$/.test(String(query[k])));
}
