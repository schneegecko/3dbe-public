// Builds the handbook from docs/handbook/HANDBOOK.md:
//   node docs/handbook/build/build.mjs          -> handbook.html and handbook.pdf next to HANDBOOK.md
//   node docs/handbook/build/build.mjs html     -> only the HTML
//
// handbook.html: one file, no network. Pictures and the logo are embedded. Contents with the current section marked,
//   a search over every section, copy buttons on commands, checklists that remember their ticks in this browser.
// handbook.pdf: printed by the Chrome or Edge on this computer (puppeteer-core of this repository), cover, contents
//   with page numbers, bookmarks. The page numbers come from a first print: pdf_toc.py (PyMuPDF) finds the page of every
//   heading, then the second print carries them.
// The Markdown is a small fixed subset: front matter, #, ##, ###, paragraphs, tables, fenced code, "- " and "- [ ]" lists,
// "1. " lists, "> **Note:**" boxes, a picture alone on its line, **bold**, `code`, [text](#anchor) and [text](https://...).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DOC = path.resolve(HERE, '..'), ROOT = path.resolve(DOC, '..', '..');
const SRC = path.join(DOC, 'HANDBOOK.md'), OUT_HTML = path.join(DOC, 'handbook.html'), OUT_PDF = path.join(DOC, 'handbook.pdf');
const TMP = path.join(os.tmpdir(), '3dbe-handbook-build'); fs.mkdirSync(TMP, { recursive: true });
const ONLY_HTML = process.argv.includes('html');
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };

// ---------------------------------------------------------------- parse
const raw = fs.readFileSync(SRC, 'utf8').replace(/\r\n/g, '\n');
const fm = {}; let body = raw;
{ const m = /^---\n([\s\S]*?)\n---\n/.exec(raw); if (m) { for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) fm[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } body = raw.slice(m[0].length); } }
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (fm.version && fm.version !== pkg.version) console.warn(`NOTE: HANDBOOK.md says version ${fm.version}, package.json says ${pkg.version}. Update the front matter after a release.`);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/`/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const used = new Set(), uniq = (s) => { let x = s || 'section', n = 2; while (used.has(x)) x = s + '-' + n++; used.add(x); return x; };
const links = [];
function inline(t) {   // code first, then the rest is escaped
  const parts = t.split(/(`[^`]+`)/g);
  return parts.map((p) => {
    if (/^`[^`]+`$/.test(p)) return '<code>' + esc(p.slice(1, -1)) + '</code>';
    let s = esc(p);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, href) => { if (href.startsWith('#')) links.push(href.slice(1)); else if (!/^https?:\/\//.test(href)) die('only #anchors and https links are allowed: ' + href);
      return `<a href="${esc(href)}"${href.startsWith('#') ? '' : ' target="_blank" rel="noopener"'}>${txt}</a>`; });
    return s; }).join('');
}
const blocks = [], lines = body.split('\n'); let i = 0;
while (i < lines.length) {
  const l = lines[i];
  if (!l.trim()) { i++; continue; }
  let m;
  if ((m = /^(#{1,3}) (.+)$/.exec(l))) { blocks.push({ t: 'h', lv: m[1].length, text: m[2].trim(), id: uniq(slug(m[2])) }); i++; continue; }
  if (l.startsWith('```')) { const lang = l.slice(3).trim(), code = []; i++; while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]); if (i >= lines.length) die('a code block is not closed'); i++; blocks.push({ t: 'code', lang, code: code.join('\n') }); continue; }
  if ((m = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(l.trim()))) { const f = path.join(DOC, m[2]); if (!fs.existsSync(f)) die('picture missing: ' + m[2]); blocks.push({ t: 'img', alt: m[1], src: m[2], file: f }); i++; continue; }
  if (l.startsWith('|')) { const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]); const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const head = cells(rows[0]), n = head.length; if (!/^\|[\s:|-]+\|$/.test(rows[1].trim())) die('table without a separator line: ' + rows[0]);
    const data = rows.slice(2).map(cells); for (const r of data) if (r.length !== n) die(`table row with ${r.length} cells instead of ${n}: ${r.join(' | ')}`);
    blocks.push({ t: 'table', head, rows: data }); continue; }
  if (l.startsWith('> ')) { const q = []; while (i < lines.length && lines[i].startsWith('> ')) q.push(lines[i++].slice(2)); blocks.push({ t: 'note', text: q.join(' ') }); continue; }
  if (/^- \[ \] /.test(l)) { const it = []; while (i < lines.length && /^- \[ \] /.test(lines[i])) it.push(lines[i++].slice(6)); blocks.push({ t: 'check', items: it }); continue; }
  if (l.startsWith('- ')) { const it = []; while (i < lines.length && lines[i].startsWith('- ')) it.push(lines[i++].slice(2)); blocks.push({ t: 'ul', items: it }); continue; }
  if (/^\d+\. /.test(l)) { const it = []; while (i < lines.length && /^\d+\. /.test(lines[i])) it.push(lines[i++].replace(/^\d+\. /, '')); blocks.push({ t: 'ol', items: it }); continue; }
  const p = []; while (i < lines.length && lines[i].trim() && !/^(#{1,3} |```|\||> |- |\d+\. |!\[)/.test(lines[i])) p.push(lines[i++]); blocks.push({ t: 'p', text: p.join(' ') });
}
const ids = new Set(blocks.filter((b) => b.t === 'h').map((b) => b.id));
for (const a of links) if (!ids.has(a)) die('a link points to #' + a + ', but no heading has that anchor');

// chapters: every # starts one, its ## are its sections
const chapters = []; let cur = null;
for (const b of blocks) { if (b.t === 'h' && b.lv === 1) { cur = { ...b, secs: [], blocks: [] }; chapters.push(cur); continue; } if (!cur) die('text before the first chapter'); if (b.t === 'h' && b.lv === 2) cur.secs.push(b); cur.blocks.push(b); }

// ---------------------------------------------------------------- render blocks
let checkN = 0;
const dataUri = (f, type) => `data:${type};base64,` + fs.readFileSync(f).toString('base64');
function renderBlock(b, mode) {
  switch (b.t) {
    case 'h': return `<h${b.lv} id="${b.id}">${inline(b.text)}</h${b.lv}>`;
    case 'p': return `<p>${inline(b.text)}</p>`;
    case 'ul': return '<ul>' + b.items.map((x) => `<li>${inline(x)}</li>`).join('') + '</ul>';
    case 'ol': return '<ol>' + b.items.map((x) => `<li>${inline(x)}</li>`).join('') + '</ol>';
    case 'check': { const id = 'c' + ++checkN;
      if (mode === 'pdf') return '<ol class="steps">' + b.items.map((x) => `<li><span class="tx">${inline(x)}</span><span class="box"></span></li>`).join('') + '</ol>';
      return `<div class="check" data-check="${id}"><div class="check-head"><span class="check-count">0 of ${b.items.length} done</span><button type="button" class="check-reset">Reset</button></div><ol>` + b.items.map((x, k) => `<li><label><input type="checkbox" data-k="${k}"><span>${inline(x)}</span></label></li>`).join('') + '</ol></div>'; }
    case 'note': return `<aside class="note">${inline(b.text)}</aside>`;
    case 'code': return `<div class="code"><div class="code-bar"><span>${esc(b.lang || 'text')}</span>${mode === 'pdf' ? '' : '<button type="button" class="copy">Copy</button>'}</div><pre><code>${esc(b.code)}</code></pre></div>`;
    case 'table': return '<div class="tw"><table><thead><tr>' + b.head.map((h) => `<th>${inline(h)}</th>`).join('') + '</tr></thead><tbody>' + b.rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
    case 'img': { const src = mode === 'pdf' ? pathToFileURL(b.file).href : dataUri(b.file, 'image/jpeg');
      return `<figure><img src="${src}" alt="${esc(b.alt)}" loading="lazy"${mode === 'pdf' ? '' : ' tabindex="0"'}><figcaption>${inline(b.alt)}</figcaption></figure>`; }
  }
  die('unknown block ' + b.t);
}
const LOGO = path.join(ROOT, 'brand', 'vio-logo.png');
const brand = (mode) => `<span class="brand"><img src="${mode === 'pdf' ? pathToFileURL(LOGO).href : dataUri(LOGO, 'image/png')}" alt=""><span class="bt"><b>3DBE</b><i>vio edition</i></span></span>`;
const title = fm.title || '3DBE Handbook', ver = fm.version || pkg.version, date = fm.date || '';

// ---------------------------------------------------------------- the clickable HTML
const CSS = fs.readFileSync(path.join(HERE, 'handbook.css'), 'utf8'), JS = fs.readFileSync(path.join(HERE, 'handbook.js'), 'utf8');
function htmlPage() {
  checkN = 0;
  const toc = chapters.map((c) => `<li><a href="#${c.id}" data-ch="${c.id}">${inline(c.text)}</a>${c.secs.length ? '<ul>' + c.secs.map((s) => `<li><a href="#${s.id}">${inline(s.text)}</a></li>`).join('') + '</ul>' : ''}</li>`).join('');
  const main = chapters.map((c) => `<section class="chapter" id="sec-${c.id}" data-title="${esc(c.text)}">${renderBlock(c, 'html')}${c.blocks.map((b) => renderBlock(b, 'html')).join('\n')}</section>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · v${esc(ver)}</title>
<meta name="description" content="User handbook of 3DBE ${esc(ver)}, the 3D blockout editor (vio edition).">
<link rel="icon" href="${dataUri(LOGO, 'image/png')}">
<style>${CSS}</style></head>
<body>
<header class="top"><button type="button" class="menu" aria-label="Contents" aria-expanded="false">☰</button>${brand('html')}<span class="doc">${esc(title)} <span class="ver">v${esc(ver)}</span></span>
<label class="search"><span class="sr">Search the handbook</span><input type="search" id="q" placeholder="Search the handbook  ( / )" autocomplete="off"></label><span class="hits" id="hits" aria-live="polite"></span></header>
<nav class="side" aria-label="Contents"><p class="side-h">Contents</p><ul class="toc">${toc}</ul><p class="side-foot">${esc(date)} · checked against v${esc(ver)}<br>Also as <a href="handbook.pdf">PDF</a>.</p></nav>
<main id="main">
<div class="hero">${brand('html')}<h1 class="hero-t">${esc(title)}</h1><p class="hero-s">${esc(fm.subtitle || '')} · version ${esc(ver)} · ${esc(date)}</p></div>
<p class="empty" id="empty" hidden>Nothing found. Try another word.</p>
${main}
<footer class="foot">3DBE vio edition · handbook for v${esc(ver)} · fork of the Seedance 3D Blockout Editor by Sirio Berati, Apache-2.0</footer>
</main>
<div class="lightbox" id="lb" hidden><img alt=""><p></p></div>
<script>${JS}</script>
</body></html>`;
}
const html = htmlPage();
if (/(src|href)="(?!data:|#|https:\/\/|handbook\.pdf)/.test(html)) die('the HTML would load something from outside: ' + /(src|href)="(?!data:|#|https:\/\/|handbook\.pdf)[^"]*"/.exec(html)[0]);
fs.writeFileSync(OUT_HTML, html); console.log('handbook.html  ' + (fs.statSync(OUT_HTML).size / 1048576).toFixed(1) + ' MB');
if (ONLY_HTML) process.exit(0);

// ---------------------------------------------------------------- the PDF
const PCSS = fs.readFileSync(path.join(HERE, 'print.css'), 'utf8');
const tocEntries = []; for (const c of chapters) { tocEntries.push({ lv: 1, text: c.text, id: c.id }); for (const s of c.secs) tocEntries.push({ lv: 2, text: s.text, id: s.id }); }
function printPage(pages) {
  checkN = 0;
  const toc = tocEntries.map((e) => `<li class="l${e.lv}"><a href="#${e.id}"><span class="tt">${inline(e.text)}</span><span class="dots"></span><span class="pn">${pages && pages[e.id] ? pages[e.id] : '00'}</span></a></li>`).join('');
  const cover = `<section class="cover">${brand('pdf')}<h1 class="cv-t">${esc(title)}</h1><p class="cv-s">${esc(fm.subtitle || '')}</p><p class="cv-v">Version ${esc(ver)} · ${esc(date)}</p>
    <img class="cv-img" src="${pathToFileURL(path.join(DOC, 'img', 'editor.jpg')).href}" alt=""><p class="cv-f">The complete reference. The clickable version is handbook.html.<br>Fork of the Seedance 3D Blockout Editor by Sirio Berati · Apache-2.0</p></section>`;
  const main = chapters.map((c) => `<section class="chapter">${renderBlock(c, 'pdf')}${c.blocks.map((b) => renderBlock(b, 'pdf')).join('\n')}</section>`).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} · v${esc(ver)}</title><style>${PCSS}</style></head><body>${cover}<section class="tocp"><h1 class="toc-h">Contents</h1><ol class="toc">${toc}</ol></section>${main}</body></html>`;
}
const { launchBrowser } = await import(pathToFileURL(path.join(ROOT, 'browser.mjs')).href);
const browser = await launchBrowser();
async function print(htmlText, out) {
  const f = path.join(TMP, 'print.html'); fs.writeFileSync(f, htmlText);
  const page = await browser.newPage(); await page.goto(pathToFileURL(f).href, { waitUntil: 'load' }); await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.pdf({ path: out, format: 'A4', printBackground: true, displayHeaderFooter: true, margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
    headerTemplate: `<div style="font:8px system-ui,sans-serif;color:#7f89a6;width:100%;padding:0 16mm;display:flex;justify-content:space-between"><span>3DBE Handbook · vio edition</span><span>v${esc(ver)}</span></div>`,
    footerTemplate: '<div style="font:8px system-ui,sans-serif;color:#7f89a6;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  await page.close(); }
const py = (args) => { for (const cmd of process.platform === 'win32' ? [['py', '-3.13'], ['py', '-3'], ['python']] : [['python3']]) { const r = spawnSync(cmd[0], [...cmd.slice(1), path.join(HERE, 'pdf_toc.py'), ...args], { encoding: 'utf8' }); if (r.error) continue; if (r.status !== 0) die('pdf_toc.py: ' + (r.stderr || r.stdout)); return r.stdout; } die('Python with PyMuPDF (pip install pymupdf) is needed for the page numbers.'); };
try {
  const heads = path.join(TMP, 'heads.json'), pagesF = path.join(TMP, 'pages.json'), pass1 = path.join(TMP, 'pass1.pdf'), pass2 = path.join(TMP, 'pass2.pdf');
  fs.writeFileSync(heads, JSON.stringify(tocEntries.map((e) => ({ ...e, text: e.text.replace(/\*\*|`/g, '') }))));
  await print(printPage(null), pass1);
  py(['find', pass1, heads, pagesF]);
  const pages = JSON.parse(fs.readFileSync(pagesF, 'utf8'));
  await print(printPage(pages), pass2);
  py(['check', pass2, heads, pagesF]);   // the numbers must still be right in the final print
  py(['outline', pass2, heads, pagesF, OUT_PDF]);
  console.log('handbook.pdf   ' + (fs.statSync(OUT_PDF).size / 1048576).toFixed(1) + ' MB');
} finally { await browser.close(); }
