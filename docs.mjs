// Docs (fork file, D137, docs/specs/spec-assets.md part 2): what the page docs.html shows, read from the files of this copy.
// Nothing is generated or kept: the list is the folder as it is now, so a new wiki page, spec or ADR shows without a step.
//   GET /api/docs                  -> { chapters: [{ id, title, about, pages: [{ id, title, path, status?, lang }] }] }
//   GET /api/docs/page/<id>        -> { id, title, path, lang, markdown, modified }
//   GET /api/docs/search?q=words   -> { q, hits: [{ id, title, heading, snippet }] }   (every word has to be in the same section)
// A page is found by its id only, and an id only names a file this module listed itself: no path comes from the request.
// Two pages have no file of their own: "connections" (the page draws it from /api/providers) and the changelog is CHANGELOG.md.
import fs from 'node:fs';
import path from 'node:path';

const slug = (s) => String(s).toLowerCase().replace(/\.md$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const first = (f, n = 4000) => { try { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(n), k = fs.readSync(fd, b, 0, n, 0); fs.closeSync(fd); return b.slice(0, k).toString('utf8'); } catch (e) { return ''; } };
const titleOf = (f, fallback) => { const t = first(f), fm = /^---\n[\s\S]*?\ntitle:\s*(.+?)\s*\n[\s\S]*?\n---/.exec(t.replace(/\r\n?/g, '\n')), m = /^#\s+(.+?)\s*$/m.exec(t); return fm ? fm[1].replace(/^["']|["']$/g, '') : m ? m[1].replace(/[*_`]/g, '').trim() : fallback; };
// German or English, by the small words of the first lines (a spec or ADR of this repository is one or the other)
const langOf = (f) => { const t = first(f, 3000).toLowerCase(), de = (t.match(/\b(und|der|die|das|nicht|für|mit|ist|eine|wird)\b/g) || []).length, en = (t.match(/\b(and|the|is|of|with|that|for|not|are)\b/g) || []).length; return de > en ? 'de' : 'en'; };
const statusOf = (f) => { const m = /^Status:\s*\**\s*([a-zA-Z]+)/m.exec(first(f)); return m ? m[1].toLowerCase() : null; };
const ls = (dir, rx) => { try { return fs.readdirSync(dir).filter((n) => rx.test(n)).sort(); } catch (e) { return []; } };

// the anchor of a heading, as docs-core.js makes it (slug)
const anchorOf = (s) => String(s).toLowerCase().replace(/[`*_]/g, '').replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'section';
export function docs({ root }) {
  const D = path.join(root, 'docs');
  function chapters() {
    const page = (rel, o = {}) => { const f = path.join(root, rel); if (!fs.existsSync(f)) return null; return { id: o.id || slug(rel.replace(/^docs\/(?:de\/|specs\/|guides\/)?/, '')), title: o.title || titleOf(f, path.basename(rel, '.md')), path: rel.replace(/\\/g, '/'), lang: o.lang || langOf(f), ...(o.status ? { status: o.status } : {}) }; };
    const wiki = ls(path.join(D, 'wiki'), /^\d\d-[a-z0-9-]+\.md$/).map((n) => page('docs/wiki/' + n, { id: slug(n.replace(/^\d\d-/, '')) }));
    const adr = ls(path.join(D, 'adr'), /^\d{4}-[a-z0-9-]+\.md$/).map((n) => page('docs/adr/' + n, { status: statusOf(path.join(D, 'adr', n)) || undefined })).reverse();
    const spec = ls(path.join(D, 'specs'), /^spec-[a-z0-9-]+\.md$/).map((n) => page('docs/specs/' + n));
    const guides = ls(path.join(D, 'guides'), /^[A-Za-z0-9-]+\.md$/).map((n) => page('docs/guides/' + n));
    const out = [
      { id: 'use', title: 'Using 3DBE', about: 'How to make a scene, cast it, price it and send it.', pages: wiki },
      { id: 'reference', title: 'Reference', about: 'What is connected right now, and what changed in which version.', pages: [{ id: 'connections', title: 'Providers and connections', path: null, lang: 'en', live: true }, page('CHANGELOG.md', { id: 'changelog', title: 'Changelog' })] },
      { id: 'german', title: 'Guides in German', about: 'The longer guides, written in German.', pages: [page('docs/de/SCHNELLSTART_de.md', { lang: 'de', title: 'Schnellstart (quick start)' }), page('docs/de/HANDBUCH_de.md', { lang: 'de', title: 'Handbuch (manual)' }), page('docs/de/ABLAUF_de.md', { lang: 'de', title: 'Ablauf (how a take is made)' })] },
      { id: 'dev', title: 'For developers', about: 'How this fork is built, and why. Decisions (ADR) newest first.', pages: [page('README.md', { id: 'readme', title: 'Readme' }), page('docs/de/ENTWICKLUNG_de.md', { lang: 'de', title: 'Entwicklung (developer guide)' }), page('BUILD-PROMPT.md', { id: 'build-prompt', title: 'Build prompt' }), ...guides, ...spec, page('docs/adr/README.md', { id: 'adr-index', title: 'Decisions: the list' }), ...adr] },
    ];
    const seen = new Set(); for (const c of out) c.pages = c.pages.filter((p) => p && !seen.has(p.id) && seen.add(p.id)); return out.filter((c) => c.pages.length);
  }
  const all = () => chapters().flatMap((c) => c.pages.map((p) => ({ ...p, chapter: c.title })));
  function page(id) { const p = all().find((x) => x.id === id); if (!p) return null; if (!p.path) return { ...p, markdown: '', modified: null }; const f = path.join(root, p.path); let st; try { st = fs.statSync(f); } catch (e) { return null; } if (!st.isFile() || st.size > 4e6) return null; return { ...p, markdown: fs.readFileSync(f, 'utf8'), modified: st.mtime.toISOString() }; }
  // ---- search: by section (the text under one heading), every word of the question in it; a hit in a title or heading counts more
  const cache = new Map();
  function sections(p) { const f = path.join(root, p.path); let st; try { st = fs.statSync(f); } catch (e) { return []; } const key = st.size + '|' + st.mtimeMs, hit = cache.get(f); if (hit && hit.key === key) return hit.secs;
    const secs = []; let cur = { heading: null, text: [] }, fence = false, top = ''; for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { if (/^```/.test(line)) fence = !fence; const m = !fence && /^(#{1,4})\s+(.+?)\s*$/.exec(line); if (m) { if (cur.text.length || cur.heading) secs.push(cur); const h = m[2].replace(/[*_`]/g, ''), lv = m[1].length; if (lv <= 2) top = h; const ver = /^v?(\d+\.\d+\.\d+[0-9A-Za-z.-]*)/.exec(top || '');
        cur = p.id === 'changelog' ? { heading: lv > 2 && top ? top + ' · ' + h : h, anchor: lv >= 2 ? 'v' + anchorOf(ver ? ver[1] : top || h) : '', level: lv, text: [] } : { heading: h, anchor: lv > 1 ? anchorOf(h) : '', level: lv, text: [] }; } else if (line.trim() && !/^\|?[\s:|-]+\|?$/.test(line.trim())) cur.text.push(line.trim().replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, ' · ').replace(/^([-*+]|\d+[.)])\s+/, '').replace(/^>\s?/, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')); }
    if (cur.text.length || cur.heading) secs.push(cur); for (const s of secs) { s.body = s.text.join(' ').replace(/\s+/g, ' '); s.low = ((s.heading || '') + ' ' + s.body).toLowerCase(); delete s.text; } cache.set(f, { key, secs }); return secs; }
  function search(q) { const words = String(q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8), hits = []; if (!words.length) return { q: String(q || ''), hits };
    for (const p of all()) { if (!p.path) continue; const tl = p.title.toLowerCase();
      for (const s of sections(p)) { if (!words.every((w) => s.low.includes(w) || tl.includes(w))) continue; if (!words.some((w) => s.low.includes(w))) continue;
        const i = Math.max(0, ...words.map((w) => s.body.toLowerCase().indexOf(w)).filter((x) => x >= 0).slice(0, 1)), from = Math.max(0, i - 70), snippet = (from ? '… ' : '') + s.body.slice(from, from + 220) + (s.body.length > from + 220 ? ' …' : '');
        const score = words.reduce((a, w) => a + (tl.includes(w) ? 4 : 0) + ((s.heading || '').toLowerCase().includes(w) ? 3 : 0) + 1, 0) + (p.id === 'changelog' ? -1 : 0) + (/^docs\/wiki\//.test(p.path) ? 12 : 0) + (p.lang === 'de' && !/^docs\/(adr|spec-)/.test(p.path) ? 4 : 0)   /* the wiki first, then the guides, then the developer papers */;
        hits.push({ tier: /^docs\/wiki\//.test(p.path) ? 0 : p.id === 'changelog' || /^(Guides in German)$/.test(p.chapter) ? 1 : 2 /* the wiki first, then the guides and the changelog, then the developer papers */, id: p.id, title: p.title, chapter: p.chapter, heading: s.level > 1 || p.id === 'changelog' ? s.heading : null, anchor: s.anchor || '', snippet, score }); } }
    hits.sort((a, b) => a.tier - b.tier || b.score - a.score); return { q: String(q || ''), words, hits: hits.slice(0, 40).map(({ score, tier, ...h }) => h) }; }
  async function route(req, res, p, { send, u }) { if (req.method !== 'GET') return send(res, 405, { error: 'The docs are read only.' });
    try { if (p.length === 2) return send(res, 200, { chapters: chapters() }); if (p.length === 3 && p[2] === 'search') return send(res, 200, search(u.searchParams.get('q') || ''));
      if (p.length === 4 && p[2] === 'page') { const pg = /^[a-z0-9-]{1,80}$/.test(p[3]) ? page(p[3]) : null; return pg ? send(res, 200, pg) : send(res, 404, { error: 'This page is not in this copy of 3DBE.' }); }
      return send(res, 404, { error: 'not found' }); } catch (e) { return send(res, 500, { error: String(e.message || e) }); } }
  return { chapters, page, search, route };
}
