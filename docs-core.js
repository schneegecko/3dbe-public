// Docs, the pure part (fork file, D137): Markdown to HTML for the docs page, the changelog as releases, marks for search words.
// No DOM, no network: the page (docs-ui.js) and the tests use the same functions. The Markdown is this repository's own
// (wiki, changelog, specs, ADRs), so the subset is small: headings, paragraphs, lists, tables, quotes, code, links, bold, italic.
// Every piece of text is escaped first; a link is kept only when it is http(s), an anchor, a route of the page (#/id) or a file of the docs.
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/[`*_]/g, '').replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'section';

/** a link target as the page may open it, or '' */
export function href(u, o = {}) { const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s)) return s; if (/^#\/[a-z0-9-]+(#[\w-]+)?$/.test(s)) return s; if (/^#[\w%.-]+$/.test(s)) return o.page ? '#/' + o.page + s : s;
  if (o.resolve) { const r = o.resolve(s); if (r) return r; } return ''; }

/** inline Markdown of one line (already split from its block) */
export function inline(text, o = {}) {
  const keep = []; let t = String(text).replace(/`([^`]+)`/g, (m, c) => { keep.push('<code>' + esc(c) + '</code>'); return '\u0000' + (keep.length - 1) + '\u0000'; });
  t = esc(t).replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt) => (alt ? '<em>' + alt + '</em>' : ''))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, u) => { const h = href(u.replace(/&amp;/g, '&'), o); return h ? `<a href="${esc(h)}"${/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>` : label; })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:])/g, (m, a, u) => `${a}<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  return t.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[+i]);
}

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
/** Markdown to { html, toc: [{ level, text, id }], title }. o.page = the id of the page (for anchors), o.resolve(path) -> href or '' */
export function render(md, o = {}) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').split('\n'), out = [], toc = [], ids = new Map(); let i = 0, title = '';
  const idOf = (text) => { const b = slug(text), n = (ids.get(b) || 0) + 1; ids.set(b, n); return n > 1 ? b + '-' + n : b; };
  const isBlock = (l) => /^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s|\|)/.test(l) || /^\s*$/.test(l) || /^(-{3,}|\*{3,})\s*$/.test(l);
  function list(indent) { const ordered = /^\s*\d+[.)]\s/.test(lines[i]), items = [];
    while (i < lines.length) { const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]); if (!m || m[1].length < indent) break; if (m[1].length > indent) { items[items.length - 1] += list(m[1].length); continue; }
      let body = m[3]; i++; while (i < lines.length && lines[i].trim() && !/^\s*([-*+]|\d+[.)])\s/.test(lines[i]) && !/^(#{1,6}\s|```|>|\|)/.test(lines[i])) body += ' ' + lines[i++].trim();
      const box = /^\[( |x|X)\]\s+/.exec(body); items.push(box ? `<span class="dk-box">${box[1] === ' ' ? '☐' : '☑'}</span> ` + inline(body.slice(box[0].length), o) : inline(body, o)); }
    return `<${ordered ? 'ol' : 'ul'}>${items.map((x) => '<li>' + x + '</li>').join('')}</${ordered ? 'ol' : 'ul'}>`; }
  while (i < lines.length) { const l = lines[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    const fence = /^```\s*([\w+-]*)\s*$/.exec(l); if (fence) { const buf = []; i++; while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre${fence[1] ? ` data-lang="${esc(fence[1])}"` : ''}><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    const h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l); if (h) { const level = h[1].length, text = h[2], id = idOf(text); if (level === 1 && !title) title = text.replace(/[`*_]/g, ''); if (level >= 2 && level <= 3) toc.push({ level, text: text.replace(/[`*_]/g, ''), id }); out.push(`<h${level} id="${esc(id)}">${inline(text, o)}</h${level}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^>/.test(l)) { const buf = []; while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); const inner = render(buf.join('\n'), o).html, warn = /^\s*\*\*(Achtung|Warning|Caution|Note)/i.test(buf[0] || ''); out.push(`<blockquote${warn ? ' class="dk-warn"' : ''}>${inner}</blockquote>`); continue; }
    if (/^\|/.test(l) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1])) { const head = cells(l); i += 2; const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(`<div class="dk-tw"><table><thead><tr>${head.map((c) => '<th>' + inline(c, o) + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + head.map((x, k) => '<td>' + inline(r[k] || '', o) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`); continue; }
    if (/^\s*([-*+]|\d+[.)])\s/.test(l)) { out.push(list(/^(\s*)/.exec(l)[1].length)); continue; }
    const buf = [l]; i++; while (i < lines.length && !isBlock(lines[i])) buf.push(lines[i++]); out.push('<p>' + inline(buf.join(' '), o) + '</p>'); }
  return { html: out.join('\n'), toc, title };
}

/** CHANGELOG.md as releases: [{ version, date, id, groups: [{ title, items: [markdown] }], intro }]. "## Unreleased" is one too. */
export function parseChangelog(md) { const out = []; let rel = null, grp = null, item = null; const flush = () => { if (item != null && grp) grp.items.push(item.trim()); item = null; };
  for (const raw of String(md || '').replace(/\r\n?/g, '\n').split('\n')) { const line = raw.replace(/\s+$/, '');
    const h2 = /^##\s+(.+)$/.exec(line); if (h2) { flush(); const m = /^v?(\d+\.\d+\.\d+(?:[-.][0-9A-Za-z.-]+)?)\s*[-·–]\s*(\d{4}-\d{2}-\d{2})/.exec(h2[1]); rel = { version: m ? m[1] : null, date: m ? m[2] : null, heading: h2[1].trim(), id: 'v' + slug(m ? m[1] : h2[1]), groups: [], intro: [] }; grp = null; out.push(rel); continue; }
    if (!rel) continue; const h3 = /^###\s+(.+)$/.exec(line); if (h3) { flush(); grp = { title: h3[1].trim(), items: [] }; rel.groups.push(grp); continue; }
    if (/^- /.test(line)) { flush(); if (!grp) { grp = { title: 'Notes', items: [] }; rel.groups.push(grp); } item = line.slice(2); continue; }
    if (item != null && /^\s+\S/.test(line)) { item += ' ' + line.trim(); continue; } if (!line.trim()) { flush(); continue; }
    flush(); if (!grp) rel.intro.push(line.trim()); else { item = line.trim(); flush(); } }
  flush(); return out.filter((r) => r.groups.some((g) => g.items.length) || r.intro.length); }

/** html with every search word marked; only text between tags is touched */
export function mark(html, words) { const ws = (words || []).map((w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter((w) => w.length > 1); if (!ws.length) return html; const rx = new RegExp('(' + ws.join('|') + ')', 'gi');
  return String(html).replace(/(^|>)([^<]+)(?=<|$)/g, (m, a, text) => a + text.replace(rx, '<mark>$1</mark>')); }
