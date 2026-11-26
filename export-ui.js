// fork: "Export blockout" in the editor's top bar, left of Generate (D56). Renders the blockout of the open project on this computer (the local helper runs
// render.mjs) and downloads the MP4. Nothing is sent to any provider and nothing costs money.
const LOOKS = [['neutral', 'Neutral', 'Grey world, subjects in colour. This is what the video model gets.'], ['sketch', 'Sketch', 'Ink lines on paper.'], ['depth', 'Depth', 'Near is white, far is black.'], ['normal', 'Normal', 'The coloured view of the editor.']];

export function mountExport(o) {
  const { tb, after, pid, toast } = o, BR = window.BRIDGE_URL || 'http://127.0.0.1:5812', AU = (k) => `${BR}/api/projects/${pid}/${k}`;
  if (!tb || document.querySelector('#bExport')) return null;
  if (!document.querySelector('#exCss')) { const css = document.createElement('style'); css.id = 'exCss'; css.textContent = `
  #exMenu{position:fixed;z-index:9000;min-width:270px;background:#15171c;border:1px solid #343945;border-radius:10px;padding:6px;box-shadow:0 12px 34px rgba(0,0,0,.55);font:13px/1.35 system-ui,sans-serif;color:#e8eaf0}
  #exMenu button{display:block;width:100%;text-align:left;background:none;border:0;color:inherit;padding:8px 10px;border-radius:7px;cursor:pointer;font:inherit}
  #exMenu button:hover{background:#232733}
  #exMenu small{display:block;color:#98a0b3;font-size:11.5px;margin-top:2px}
  #exMenu .w{padding:0 10px 6px;font-size:12px}
  #exMenu .h{padding:6px 10px 4px;color:#98a0b3;font-size:11px;letter-spacing:.08em;text-transform:uppercase}`; document.head.append(css); }
  // D56: "⤓ Export blockout", an outlined secondary button left of Generate; below 1500 px the header shows the icon only, the
  // progress text always (shell.css). The progress shows in the button itself.
  const IDLE = 'Export blockout', ICON = '<svg class="ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11"/></svg>';
  const b = document.createElement('button'); b.id = 'bExport'; b.type = 'button'; b.setAttribute('aria-label', IDLE);
  b.title = 'Export blockout: render the blockout of this project to an MP4 on this computer and download it. Free: nothing is sent anywhere.';
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  // it sits right after the Settings button; that one is mounted by another module, so the place is set again once it is there.
  // In the one-row header (shell.js, data-arranged) the shell owns the order: just hand the button over once.
  const place = () => { if (tb.dataset.arranged) { if (!b.parentElement) tb.append(b); return; } const h = tb.querySelector('#tnHost'), u = tb.querySelector('#bUndo'); if (h) { if (h.nextSibling !== b) tb.insertBefore(b, h.nextSibling); } else if (!b.parentElement) { if (u) tb.insertBefore(b, u); else tb.append(b); } };
  place(); for (const ms of [300, 1200, 3000]) setTimeout(place, ms);
  let busy = false, timer = 0, menu = null;
  // fork (D123): the take window of the time line (take-window.js) is what gets exported; without one the whole take
  const win = () => { try { const w = window.TWIN && window.TWIN.get(); return w && isFinite(w.start) && isFinite(w.len) ? { start: +w.start, len: +w.len } : null; } catch (e) { return null; } }, span = (w) => `${w.start.toFixed(1)}–${(w.start + w.len).toFixed(1)} s`;
  const say = (m) => { try { toast(m); } catch (e) {} }, label = (t) => { b.innerHTML = ICON + '<span class="lb"></span>'; b.lastChild.textContent = t; b.setAttribute('aria-label', t); b.classList.toggle('busy', t !== IDLE); };
  label(IDLE);
  const close = () => { if (menu) { menu.remove(); menu = null; document.removeEventListener('pointerdown', away, true); } };
  const away = (e) => { if (menu && !menu.contains(e.target) && !b.contains(e.target)) close(); };   // the button holds an icon now
  const stop = (text) => { busy = false; clearInterval(timer); label(IDLE); if (text) say(text); };
  const download = (look) => { const a = document.createElement('a'); a.href = AU('export/' + look + '.mp4') + '?t=' + Date.now(); a.download = ''; document.body.append(a); a.click(); a.remove(); };
  async function run(look) { close(); if (busy) return; busy = true; label('Export · starting');
    let st; try { st = await (await fetch(AU('job/export'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ look, window: win() }) })).json(); } catch (e) { return stop('Could not reach the local helper.'); }
    if (st.error && !st.running) return stop(st.error);
    timer = setInterval(async () => { let s; try { s = await (await fetch(AU('job/export'))).json(); } catch (e) { return; } if (!busy) return;   // fork (round 8): an answer that lands after Stop changes nothing
      if (s.running) return label('Export · ' + Math.round(s.pct || 3) + ' %');
      if (s.error) return stop(s.error); stop(s.window ? `Blockout video ready (${span(s.window)}). Downloading…` : 'Blockout video ready. Downloading…'); download(look); }, 1000); }
  b.addEventListener('click', async () => { if (busy) { if (confirm('Stop the export that is running?')) { try { await fetch(AU('job/export'), { method: 'DELETE' }); } catch (e) {} stop('Export stopped.'); } return; }
    if (menu) return close(); menu = document.createElement('div'); menu.id = 'exMenu'; menu.className = 'w-menu'; { const w = win(); menu.innerHTML = '<div class="h">Export the blockout as MP4</div><div class="w" id="exWin"></div>'; menu.querySelector('#exWin').textContent = w ? `Window ${span(w)} (${w.len.toFixed(1)} s), as set on the time line` : 'The whole take. Drag the band on the time line for a shorter clip.'; }
    for (const [k, name, what] of LOOKS) { const i = document.createElement('button'); i.type = 'button'; i.dataset.look = k; i.innerHTML = `${name}<small>${what}</small>`; i.addEventListener('click', () => run(k)); menu.append(i); }
    document.body.append(menu); const r = b.getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(r.left, innerWidth - 290)) + 'px'; menu.style.top = r.bottom + 6 + 'px'; setTimeout(() => document.addEventListener('pointerdown', away, true), 0); });
  // an export that is still running from before a reload: show it again
  fetch(AU('job/export')).then((r) => r.json()).then((s) => { if (s && s.running) { busy = true; label('Export · ' + Math.round(s.pct || 3) + ' %'); const look = s.look || 'neutral';
      timer = setInterval(async () => { let q; try { q = await (await fetch(AU('job/export'))).json(); } catch (e) { return; } if (!busy) return; if (q.running) return label('Export · ' + Math.round(q.pct || 3) + ' %'); if (q.error) return stop(q.error); stop('Blockout video ready. Downloading…'); download(q.look || look); }, 1000); } }).catch(() => {});
  return { button: b, run };
}
