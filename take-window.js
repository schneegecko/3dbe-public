// Take window band on the editor's ruler (fork file, D116, ADR 0016). Like In and Out in Resolve: drag the start or the end,
// drag the bar at the bottom to move the whole window, double-click it (or × next to "Time") for the whole take. Dragging
// snaps to quarter seconds (6 frames), with Alt to single frames; at least 1 s. Kept per project in this browser and in editor-project.json (takeWindow); a new draft
// takes it (draft.js). Loaded after the editor's first paint (editor.js imports it), so it costs the start nothing.
// D117: once timeline-edit.js is loaded it takes the pointer on the band before this file does (capture on the ruler) and
// drags it like every other clip: whole frames, the common snapping and magnet, tooltip, Esc, one undo step. It also hides
// the words and the × beside "Time" (its take readout under "Shots" says the same). The drag below, the words and the × are
// what is left when that module did not load.
const FPS = 24, MIN = 1, KEY = (pid) => 's3dbe-twin-' + pid;
const r3 = (v) => Math.round(v * 1000) / 1000, snap = (t) => Math.round(t * FPS) / FPS, snapQ = (t) => Math.round(t * 4) / 4;

/** the window on the take of length L: { start, len } or null for the whole take */
export function norm(w, L) { if (!w || !(L > 0)) return null; let a = snap(Math.max(0, +w.start || 0)), n = snap(+w.len || 0); if (!isFinite(a) || !isFinite(n)) return null;
  a = Math.min(a, Math.max(0, L - MIN)); n = Math.max(MIN, Math.min(n, L - a)); if (a < 0.5 / FPS && n >= L - 0.5 / FPS) return null; return { start: r3(a), len: r3(n) }; }

export function mount(E) {
  const { ruler, LEN } = E, lab = ruler.previousElementSibling, pid = E.pid || 'street-pov';
  let W = null; try { W = norm(JSON.parse(localStorage.getItem(KEY(pid)) || 'null'), LEN()); } catch (e) {}
  if (Object.prototype.hasOwnProperty.call(window, '__twinFile')) W = norm(window.__twinFile, LEN());
  const css = document.createElement('style'); css.textContent = `
#twin{position:absolute;top:0;bottom:0;z-index:2;pointer-events:none;box-sizing:border-box}
#twin .f{position:absolute;inset:0;background:color-mix(in srgb,var(--t-accent,#2f66d8) 20%,transparent);border-left:2px solid var(--t-accent,#2f66d8);border-right:2px solid var(--t-accent,#2f66d8)}
#twin .h{position:absolute;top:0;bottom:0;width:9px;pointer-events:auto;cursor:col-resize}
#twin .h.l{left:-4px} #twin .h.r{right:-4px}
#twin .h::after{content:'';position:absolute;top:0;width:6px;height:6px;background:var(--t-accent,#2f66d8)}
#twin .h.l::after{left:4px;border-radius:0 0 4px 0} #twin .h.r::after{right:4px;border-radius:0 0 0 4px}
#twin .b{position:absolute;left:4px;right:4px;bottom:0;height:6px;pointer-events:auto;cursor:grab;background:color-mix(in srgb,var(--t-accent,#2f66d8) 60%,transparent);border-radius:3px 3px 0 0}
#twin.none .f,#twin.none .b{display:none} #twin.none .h::after{opacity:.45} #twin.drag .b{cursor:grabbing}
.lab .twl{font:600 10.5px var(--ed-mono,ui-monospace,monospace);color:var(--t-accent-text,#9dc0ff);margin-left:4px;white-space:nowrap}
.lab .twx{all:unset;cursor:pointer;margin-left:3px;border-radius:3px;color:var(--ed-muted,#999)} .lab .twx:hover{color:var(--ed-ink,#fff)}
#ed #tracks .lab button.twx,html[data-theme] #ed #tracks .lab button.twx{box-sizing:border-box!important;flex:none;height:16px!important;min-height:0!important;width:auto!important;min-width:0!important;padding:0 3px!important;border:0!important;background:none!important;box-shadow:none!important;font-size:12px!important;line-height:16px!important}
#ed #tracks .lab button.twx:hover,html[data-theme] #ed #tracks .lab button.twx:hover{background:var(--ed-hover,#ffffff1a)!important}`;   // D117: the × keeps its own small box. The editor's and the themes' button rules outrank "all:unset" (34 px high, 14 px padding): the Time row grew by 16 px whenever a window was set and every track below jumped
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'twin'; el.innerHTML = '<i class="f"></i><i class="h l" title="Window start: drag. Double-click: whole take"></i><i class="h r" title="Window end: drag. Double-click: whole take"></i><i class="b" title="The window that goes out: drag to move it. Double-click: whole take"></i>';
  ruler.appendChild(el);
  const tl = document.createElement('span'), tx = document.createElement('button'); tl.className = 'twl'; tx.className = 'twx'; tx.textContent = '×'; tx.title = 'Whole take (no window)'; tx.setAttribute('aria-label', 'Whole take, no window');
  if (lab) lab.append(tl, tx);
  const words = (w) => `${w.start.toFixed(1)}–${(w.start + w.len).toFixed(1)} s`;
  function render() { const L = LEN(), w = norm(W, L), Wd = ruler.clientWidth, x = (t) => (t / L) * Wd;
    el.classList.toggle('none', !w); const a = w ? w.start : 0, n = w ? w.len : L; el.style.left = x(a) + 'px'; el.style.width = Math.max(2, x(n)) + 'px';
    tl.textContent = w ? words(w) : ''; tx.style.display = w ? '' : 'none'; lab && (lab.title = w ? 'Window ' + words(w) + ' (' + w.len.toFixed(1) + ' s) goes out with a new draft' : ''); }
  const save = () => { try { localStorage.setItem(KEY(pid), JSON.stringify(W)); } catch (e) {} window.dispatchEvent(new CustomEvent('twin-change', { detail: W })); };
  const set = (w) => { W = norm(w, LEN()); render(); save(); };
  // drag: the start, the end or the whole window; the pointer stays with the handle (capture), the ruler does not scrub
  let dr = null; const tOf = (e) => { const r = ruler.getBoundingClientRect(); return Math.max(0, Math.min(LEN(), ((e.clientX - r.left) / r.width) * LEN())); };
  for (const h of el.querySelectorAll('.h, .b')) {
    h.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); e.preventDefault(); const L = LEN(), w = norm(W, L) || { start: 0, len: L }; if (h.classList.contains('b') && !norm(W, L)) return;
      dr = { kind: h.classList.contains('l') ? 'l' : h.classList.contains('r') ? 'r' : 'b', t0: tOf(e), a: w.start, e: w.start + w.len }; el.classList.add('drag'); try { h.setPointerCapture(e.pointerId); } catch (er) {} });
    h.addEventListener('pointermove', (e) => { if (!dr) return; e.stopPropagation(); const L = LEN(), q = e.altKey ? snap : snapQ, t = q(tOf(e)), dt = q(tOf(e) - dr.t0);   // quarter seconds (6 frames), Alt: single frames
      if (dr.kind === 'l') W = norm({ start: Math.min(t, dr.e - MIN), len: dr.e - Math.min(t, dr.e - MIN) }, L);
      else if (dr.kind === 'r') { const b = Math.max(t, dr.a + MIN); W = norm({ start: dr.a, len: b - dr.a }, L); }
      else { const n = dr.e - dr.a, a = Math.max(0, Math.min(L - n, dr.a + dt)); W = norm({ start: a, len: n }, L); }
      render(); });
    const end = (e) => { if (!dr) return; e.stopPropagation(); dr = null; el.classList.remove('drag'); save(); };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    h.addEventListener('dblclick', (e) => { e.stopPropagation(); set(null); });
  }
  tx.addEventListener('click', (e) => { e.stopPropagation(); set(null); });
  addEventListener('resize', render);
  window.TWIN = { get: () => norm(W, LEN()), set, load: (w) => { W = norm(w, LEN()); render(); try { localStorage.setItem(KEY(pid), JSON.stringify(W)); } catch (e) {} }, render };
  render(); return window.TWIN;
}
