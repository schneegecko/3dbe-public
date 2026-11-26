// handbook.html: contents with the current section marked, search, copy buttons, checklists, picture zoom. No network.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  // ---- contents: open the chapter that is on screen, mark the section
  const tocLinks = $$('.toc a'), byId = new Map(tocLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  const heads = $$('main h1[id], main h2[id]');
  function mark() {
    let cur = heads[0];
    for (const h of heads) { if (h.offsetParent === null) continue; if (h.getBoundingClientRect().top < 120) cur = h; else break; }
    if (!cur) return;
    tocLinks.forEach((a) => a.classList.remove('on'));
    const a = byId.get(cur.id); if (!a) return; a.classList.add('on');
    const li = a.closest('.toc > li'); $$('.toc > li').forEach((x) => x.classList.toggle('open', x === li));
  }
  let raf = 0; addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(mark); }, { passive: true }); mark();
  // small screens: the contents slide in
  const menu = $('.menu');
  menu.addEventListener('click', () => { const on = document.body.classList.toggle('nav'); menu.setAttribute('aria-expanded', String(on)); });
  $('.side').addEventListener('click', (e) => { if (e.target.closest('a')) { document.body.classList.remove('nav'); menu.setAttribute('aria-expanded', 'false'); } });

  // ---- search: hides chapters without a hit, marks the words, counts the hits
  const q = $('#q'), hits = $('#hits'), empty = $('#empty'), chapters = $$('.chapter');
  const original = new Map(chapters.map((c) => [c, c.innerHTML]));
  function unmark() { for (const c of chapters) if (c.dataset.marked) { c.innerHTML = original.get(c); delete c.dataset.marked; wire(c); } }
  function highlight(root, re) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('button, script, style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const nodes = []; let n; while ((n = walk.nextNode())) if (re.test(n.nodeValue)) nodes.push(n);
    let count = 0;
    for (const t of nodes) { const frag = document.createDocumentFragment(); let last = 0; t.nodeValue.replace(re, (m, i) => { frag.append(t.nodeValue.slice(last, i)); const mk = document.createElement('mark'); mk.textContent = m; frag.append(mk); last = i + m.length; count++; return m; }); frag.append(t.nodeValue.slice(last)); t.replaceWith(frag); }
    return count;
  }
  function search() {
    const words = q.value.trim(); unmark();
    if (words.length < 2) { chapters.forEach((c) => c.classList.remove('hide')); $$('.toc > li').forEach((li) => li.classList.remove('hide')); hits.textContent = ''; empty.hidden = true; mark(); return; }
    const re = new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); let total = 0, shown = 0;
    for (const c of chapters) {
      const n = highlight(c, re); c.dataset.marked = '1'; total += n; c.classList.toggle('hide', !n); if (n) shown++;
      const li = byId.get(c.id.replace(/^sec-/, '')); if (li) li.closest('.toc > li').classList.toggle('hide', !n);
    }
    hits.textContent = total ? total + ' hits in ' + shown + (shown === 1 ? ' chapter' : ' chapters') : 'no hits'; empty.hidden = !!total;
    const first = $('main mark'); if (first) first.scrollIntoView({ block: 'center' });
  }
  let t = 0; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 180); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; search(); q.blur(); } });
  addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); } if (e.key === 'Escape') closeBox(); });

  // ---- copy buttons, checklists, pictures (wired again after a search redraws a chapter)
  function wire(root) {
    $$('.copy', root).forEach((b) => b.addEventListener('click', async () => {
      const text = b.closest('.code').querySelector('code').innerText;
      try { await navigator.clipboard.writeText(text); } catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (x) {} ta.remove(); }
      b.textContent = 'Copied'; b.classList.add('done'); setTimeout(() => { b.textContent = 'Copy'; b.classList.remove('done'); }, 1600); }));
    $$('.check', root).forEach((box) => {
      const key = 'hb-3dbe-' + box.dataset.check, boxes = $$('input', box), count = $('.check-count', box);
      let saved = []; try { saved = JSON.parse(store.get(key) || '[]'); } catch (e) {}
      boxes.forEach((x, k) => { x.checked = !!saved[k]; });
      const upd = () => { const n = boxes.filter((x) => x.checked).length; count.textContent = n === boxes.length ? 'all ' + n + ' done' : n + ' of ' + boxes.length + ' done'; count.classList.toggle('all', n === boxes.length); store.set(key, JSON.stringify(boxes.map((x) => x.checked))); };
      boxes.forEach((x) => x.addEventListener('change', upd)); $('.check-reset', box).addEventListener('click', () => { boxes.forEach((x) => { x.checked = false; }); upd(); }); upd(); });
    $$('figure img', root).forEach((img) => { const open = () => openBox(img); img.addEventListener('click', open); img.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); }); });
  }
  const lb = $('#lb');
  function openBox(img) { $('img', lb).src = img.src; $('p', lb).textContent = img.alt; lb.hidden = false; }
  function closeBox() { lb.hidden = true; }
  lb.addEventListener('click', closeBox);
  wire(document);
})();
