// What a blockout render is made of (fork file, D116 review F5): the project page, the files its import map names, its scripts (src), its static
// imports and re-exports and theirs (recursively), dof.js and the renderer. Dynamic imports (the editor, the start page) are left out: render.mjs
// opens the page without ?editor, so they never run there. Only files inside the root. Used for the blockout key of a send.
import fs from 'node:fs';
import path from 'node:path';

const IMPORTMAP = /<script\b[^>]*?\btype\s*=\s*["']?importmap["']?[^>]*>([\s\S]*?)<\/script>/gi;   // D120 (round 3 B2): spaces around =, with or without quotes
const STATIC = /\bimport\s+(?:[^'"();]*?\s+from\s+)?['"]([^'"]+)['"]/g;
const REEXPORT = /\bexport\s+[^'"();]*?\s+from\s+['"]([^'"]+)['"]/g, SCRIPT_SRC = /<script\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;   // round 2 B2; D120 (round 3 B2): spaces around =, single quotes, no quotes, other attributes first
const PROJECT_PAGE = /^projects\/[a-z0-9][a-z0-9-]{2,60}\/index\.html$/;
/** round 2 B2: the page the renderer opens for a draft, relative to the root: the request's project page, else what render.mjs makes of PAGE */
export const renderPageOf = (req, env = process.env) => (req && typeof req.page === 'string' && PROJECT_PAGE.test(req.page) ? req.page : String((env && env.PAGE) || 'index.html').replace(/^\.?\//, ''));
const exists = (f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };

/** files the render of `page` reads, sorted, every one inside `root` */
export function renderInputs(root, page) {
  const R = path.resolve(root), inside = (f) => { const x = path.resolve(f); return x === R || x.startsWith(R + path.sep); }, out = new Set(), map = {};
  const resolve = (spec, from) => { const s = String(spec).split('?')[0].split('#')[0]; if (map[s]) return path.resolve(path.dirname(page), map[s]);
    if (/^[a-z]+:/i.test(s)) return null; if (s.startsWith('/')) return path.join(R, s); if (s.startsWith('.')) return path.resolve(path.dirname(from), s); return null; };
  const visit = (f) => { if (!f || out.has(f) || !inside(f) || !exists(f)) return; out.add(f); const txt = fs.readFileSync(f, 'utf8');
    for (const m of txt.matchAll(STATIC)) visit(resolve(m[1], f)); for (const m of txt.matchAll(REEXPORT)) visit(resolve(m[1], f)); };
  { const html = exists(page) ? fs.readFileSync(page, 'utf8') : ''; for (const m of html.matchAll(IMPORTMAP)) { try { Object.assign(map, JSON.parse(m[1]).imports || {}); } catch (e) {} }
    out.add(path.resolve(page)); for (const v of Object.values(map)) visit(path.resolve(path.dirname(page), String(v)));
    for (const m of html.matchAll(STATIC)) visit(resolve(m[1], page));
    for (const m of html.matchAll(SCRIPT_SRC)) { const v = String(m[1] ?? m[2] ?? m[3] ?? '').trim().split('?')[0].split('#')[0]; if (!v) continue; if (!/^[a-z]+:|^\/\//i.test(v)) visit(v.startsWith('/') ? path.join(R, v) : path.resolve(path.dirname(page), v)); } }
  for (const n of ['dof.js', 'render.mjs']) visit(path.join(R, n));
  return [...out].filter(exists).sort();
}
/** the settings render.mjs takes from its environment (render.mjs, D116 review F5): what the helper sets and what it inherits */
export const RENDER_ENV = ['NEUTRAL', 'SKETCH', 'STYLE', 'CHARS', 'DOF', 'FSTOP', 'FOCUS', 'AMOUNT'];
