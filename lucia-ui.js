// Lucia-SI's window (fork file, ADR 0013; AK31 to AK41, AK55): helpers left, chat right; her scene changes (ops) use the editor's
// own functions, one undo step per answer. Loaded on the first Lucia click (AK36); talks only to /api/lucia/<project>/ (lucia/lucia.mjs).
// Model and effort chip (D29), Compact (D30), her card (D28, lucia-card.js), the field's height (D40) and growth (D45); her scene
// ops in lucia-ops.js. Exports: toggle, SIGNED_OUT, createHold, isCompact, HOLD_MS, PH, LINES.
import { makeFloating, makeSplit } from './windows-ui.js';
import { stateHTML } from './state-ui.js';
import { makeOps } from './lucia-ops.js';

const BR = (typeof window !== 'undefined' && window.BRIDGE_URL) || 'http://127.0.0.1:5812';
export const SIGNED_OUT = 'Claude Code is not signed in on this computer. Open a terminal, type claude, then /login.';
const MEKEY = 's3dbe-lucia-me-', AKEY = 's3dbe-lucia-applied', AV = new URL('brand/lucia-si_32.png', import.meta.url).href, AV2 = new URL('brand/lucia-si_48.png', import.meta.url).href;   // fork (D98): from the editor root, also on a project's own page
const NAMES = { sonnet: ['Sonnet', 'quick, the default'], opus: ['Opus', 'slower, for harder questions'] }, EFF = ['low', 'medium', 'high', 'xhigh', 'max'];
export const HOLD_MS = 2000, isCompact = (t) => /^\s*\/compact(\s|$)/.test(String(t || ''));
/** Faderline's compact.ts: onFire once held for ms without a release; a release before that does nothing. schedule(fn, ms) -> cancel */
export function createHold(o) { let cancel = null; const set = (h) => o.onChange && o.onChange(h);
  return { down() { if (cancel) return; cancel = o.schedule(() => { cancel = null; set(false); o.onFire(); }, o.ms || HOLD_MS); set(true); },
    up() { if (!cancel) return; cancel(); cancel = null; set(false); }, get holding() { return cancel !== null; } }; }
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (t) => esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
const clone = (o) => JSON.parse(JSON.stringify(o));
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const CSS = `#luWin{position:fixed;right:22px;bottom:22px;z-index:76;display:none;flex-direction:column;width:min(760px,calc(100vw - 44px));height:min(560px,calc(100vh - 110px));box-sizing:border-box;background:var(--t-panel,#16161a);color:var(--t-ink,#f4f4f6);border:1px solid var(--t-line-strong,#6e6e78);border-radius:12px;font:13px/1.45 system-ui,sans-serif;overflow:hidden}
#luWin .lu-head{display:flex;align-items:center;gap:8px;padding:7px 8px 7px 12px;border-bottom:1px solid var(--t-line,#2a2a30);flex:none}
#luWin .lu-av{width:24px;height:24px;border-radius:50%;flex:none}#luWin .lu-head b{font-size:14px}#luWin .lu-sub{color:var(--t-muted,#a6a6b0);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#luWin .sp{flex:1}
#luWin button{font:inherit;color:var(--t-ink,#f4f4f6);background:transparent;border:1px solid var(--t-line-strong,#6e6e78);border-radius:6px;height:28px;padding:0 10px;cursor:pointer;white-space:nowrap}
#luWin button:hover:not(:disabled){background:var(--t-hover,#ffffff14)}#luWin button:disabled{opacity:.5;cursor:default}
#luWin button:focus-visible,#luWin textarea:focus-visible{outline:2px solid var(--t-focus,#7fb6ff);outline-offset:1px}
#luWin .lu-i{width:28px;padding:0;border-color:transparent;font-size:16px;line-height:1}
#luWin .lu-avb{width:30px;padding:0;border:0;border-radius:50%;flex:none;display:grid;place-items:center}#luWin .lu-avb:hover .lu-av{box-shadow:0 0 0 2px var(--t-accent,#2f66d8)}
#luWin .lu-mw{position:relative;flex:none}#luWin .lu-chip{display:inline-flex;align-items:center;gap:4px;border-radius:999px;height:26px;padding:0 8px 0 10px;font-size:12px}#luWin .lu-chip[aria-expanded=true]{border-color:var(--t-accent,#2f66d8)}
#luWin svg.ic{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#luWin .lu-menu{position:absolute;right:0;top:30px;z-index:3;min-width:200px;padding:4px;background:var(--t-panel,#16161a);border:1px solid var(--t-line-strong,#6e6e78);border-radius:8px;box-shadow:0 10px 30px #0008}
#luWin .lu-menu button{display:flex;width:100%;gap:8px;align-items:baseline;border-color:transparent;text-align:left;height:28px}#luWin .lu-menu button[aria-checked=true]{font-weight:600}#luWin .lu-menu button[aria-checked=true]::after{content:'✓';margin-left:auto;color:var(--t-accent-text,#9cc3ff)}
#luWin .lu-menu small{opacity:.85}#luWin .lu-menu .lu-cap{margin:6px 6px 2px}
#luWin .lu-foot{flex:none;display:flex;align-items:center;gap:8px;padding:0 10px 8px}#luWin .lu-ctx{color:var(--t-muted,#a6a6b0);font-size:12px}
#luWin .lu-cmp{display:inline-flex;align-items:center;gap:5px;height:26px;border-radius:999px;padding:0 10px 0 6px;font-size:12px;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#luWin .lu-cmp.holding{border-color:var(--t-accent,#2f66d8)}#luWin .lu-gl{position:relative;width:18px;height:18px;flex:none}#luWin .lu-gl svg{position:absolute;inset:0}
#luWin .lu-ring{transform:rotate(-90deg)}#luWin .lu-ring circle{fill:none;stroke-width:2.4;stroke:var(--t-line-strong,#6e6e78)}#luWin .lu-ring .f{stroke:var(--t-accent,#2f66d8);stroke-dasharray:43.98;stroke-dashoffset:43.98}
#luWin .lu-cmp.holding .lu-ring .f{stroke-dashoffset:0;transition:stroke-dashoffset 2s linear}#luWin .lu-gl .ic{inset:4px;color:var(--t-ink,#f4f4f6)}
#luWin .lu-bd{display:flex;align-items:center;gap:10px;color:var(--t-muted,#a6a6b0);font-size:12px}#luWin .lu-bd::before,#luWin .lu-bd::after{content:'';flex:1;border-top:1px solid var(--t-line-strong,#6e6e78)}
#luWin .lu-body{flex:1;display:flex;min-height:0}
#luWin .lu-side{width:184px;flex:none;overflow:auto;padding:8px 6px;border-right:1px solid var(--t-line,#2a2a30);display:flex;flex-direction:column;gap:2px}
#luWin .lu-cap{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--t-muted,#a6a6b0);margin:2px 6px 6px}
#luWin .lu-side button{display:flex;align-items:center;gap:8px;width:100%;height:auto;min-height:32px;padding:4px 8px;text-align:left;white-space:normal;border-color:transparent}
#luWin .lu-side .ic{flex:none}#luWin .lu-chat{flex:1;display:flex;flex-direction:column;min-width:0}
#luWin .lu-log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px}
#luWin .lu-m{display:flex;gap:8px;align-items:flex-start}#luWin .lu-u{justify-content:flex-end}
#luWin .lu-u .lu-b{background:var(--t-soft,#232633);border-radius:10px 10px 2px 10px;padding:7px 10px;max-width:80%;white-space:pre-wrap;overflow-wrap:anywhere}
#luWin .lu-l .lu-b{flex:1;min-width:0}#luWin .lu-tx{white-space:pre-wrap;overflow-wrap:anywhere}#luWin .lu-tx:empty::before{content:'…';color:var(--t-muted,#a6a6b0)}
#luWin .lu-tx code{font:12px ui-monospace,Consolas,monospace;background:var(--t-well,#0f0f12);padding:0 3px;border-radius:3px}
#luWin .lu-acts{list-style:none;margin:6px 0 0;padding:0;color:var(--t-muted,#a6a6b0);font-size:12px}#luWin .lu-acts:empty{display:none}
#luWin .lu-acts li::before{content:'·';display:inline-block;width:14px}#luWin .lu-acts li.ok::before{content:'✓';color:var(--t-ok,#6fe09a)}#luWin .lu-acts li.error{color:var(--t-ink,#f4f4f6)}#luWin .lu-acts li.error::before{content:'✗';color:var(--t-err,#ff8d8b)}
#luWin .lu-ch{margin-top:8px;border:1px solid var(--t-line,#2a2a30);border-radius:8px;padding:6px 10px}#luWin .lu-ch ul{margin:4px 0 6px;padding-left:18px}
#luWin .lu-ch.undone li{text-decoration:line-through;color:var(--t-muted,#a6a6b0)}#luWin .lu-ch .r{display:flex;align-items:center;gap:8px}#luWin .lu-note{color:var(--t-muted,#a6a6b0);font-size:12px}
#luWin .lu-in{position:relative;flex:none;display:flex;gap:8px;align-items:flex-end;padding:8px 10px;border-top:1px solid var(--t-line,#2a2a30);background:var(--box-bg)}#luWin .lu-in .pill{margin-bottom:7px}
#luWin textarea{flex:1;resize:none;height:40px;overflow-y:hidden;box-sizing:border-box;font:13px/1.4 system-ui,sans-serif;color:var(--t-ink,#f4f4f6);background:var(--t-well,#0f0f12);border:1px solid var(--t-line-strong,#6e6e78);border-radius:8px;padding:9px;scrollbar-gutter:auto}
#luWin textarea::placeholder{color:var(--t-muted,#a6a6b0);white-space:nowrap}#luWin .lu-send{background:var(--t-accent,#2f66d8);color:var(--t-accent-ink,#fff);border-color:var(--t-accent,#2f66d8);height:40px}#luWin .lu-stop{height:40px}
#luWin ::-webkit-scrollbar{width:8px;height:8px}#luWin ::-webkit-scrollbar-button{display:none;width:0;height:0}#luWin ::-webkit-scrollbar-track,#luWin ::-webkit-scrollbar-corner{background:transparent}#luWin ::-webkit-scrollbar-thumb{background:var(--t-line-strong,#6e6e78);border:2px solid transparent;border-radius:5px;background-clip:padding-box}
@supports not selector(::-webkit-scrollbar){#luWin *{scrollbar-width:thin;scrollbar-color:var(--t-line-strong,#6e6e78) transparent}}
#luWin .lu-in>.fw-split{position:absolute;left:0;right:0;top:-4px;height:12px;margin:0}#luWin .lu-in>.fw-split::before{content:'';position:absolute;left:50%;top:3px;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:var(--t-line-strong,#6e6e78);transition:width .12s,background .12s}
#luWin .lu-in>.fw-split:is(:hover,.on,:focus-visible)::before{width:56px;margin-left:-28px;background:var(--t-focus,#7fb6ff)}#luWin .lu-in>.fw-split::after{top:5px}
#luWin .st-msg{margin:0}#luWin .lu-l .st-msg{margin-top:6px}
@media (max-width:900px){#luWin .lu-side{width:150px}#luWin .lu-sub{display:none}}@media (prefers-reduced-motion:reduce){#luWin .lu-in>.fw-split::before{transition:none}}`;
// D45: the field's hint on one line; a shorter one where the field is narrow
export const PH = ['Ask Lucia about the camera, cuts or timing (Enter sends)', 'Ask Lucia (Enter sends)', 'Ask Lucia'], LINES = 8;

let W = null;
/** opens the window (built on the first call), or closes it when it is open; ctx: { pid, NT } from the editor */
export function toggle(ctx) { if (!W) W = build(ctx); W.toggle(); return W; }

function build({ pid, NT }) {
  const ED = window.ED, $ = (s) => el.querySelector(s);
  if (!document.getElementById('luCss')) { const st = document.createElement('style'); st.id = 'luCss'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.id = 'luWin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Lucia');
  el.innerHTML = `<div class="lu-head"><button type="button" class="lu-avb" aria-haspopup="dialog" aria-label="Open Lucia's card" title="Lucia's card"><img class="lu-av" src="${AV}" srcset="${AV2} 2x" alt=""></button><b>Lucia</b><span class="lu-sub">camera and blockout</span><span class="sp"></span>
<span class="lu-mw"><button type="button" class="lu-chip" aria-haspopup="menu" aria-expanded="false" title="Model and effort, from the next message on"><span></span><svg class="ic" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="lu-menu w-menu" role="menu" aria-label="Model and effort" data-esc-own hidden></div></span>
<button type="button" class="lu-new" title="Start a new conversation (the old one is kept in Lucia's archive)">New chat</button><button type="button" class="lu-i lu-min" title="Minimise to a bubble" aria-label="Minimise">–</button><button type="button" class="lu-i lu-x" title="Close (Esc)" aria-label="Close">×</button></div>
<div class="lu-body"><nav class="lu-side" aria-label="Helpers"><div class="lu-cap">Helpers</div>${(NT.items || []).map((x) => `<button type="button" data-k="${esc(x.k)}" title="${esc(x.d)}">${x.ic || ''}<span>${esc(x.t)}</span></button>`).join('')}</nav>
<section class="lu-chat"><div class="lu-log" role="log" aria-live="polite" aria-label="Chat with Lucia"></div>
<form class="lu-in"><textarea aria-label="Message to Lucia. Enter sends, Shift+Enter starts a new line" title="Enter sends, Shift+Enter starts a new line" rows="1" placeholder="${PH[0]}"></textarea><button type="submit" class="lu-send pill">Send</button><button type="button" class="lu-stop pill" hidden>Stop</button></form>
<div class="lu-foot"><button type="button" class="lu-cmp" aria-label="Compact the conversation: hold for 2 seconds" title="Hold 2 s: Lucia summarises the conversation and keeps open tasks, decisions, times and ids word for word"><span class="lu-gl" aria-hidden="true"><svg class="lu-ring" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7"/><circle cx="9" cy="9" r="7" class="f"/></svg><svg class="ic" viewBox="0 0 24 24" width="10" height="10" style="stroke-width:2.6"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></span><span>Compact</span></button><span class="lu-ctx">Context –</span></div></section></div>`;
  document.body.appendChild(el);
  const log = $('.lu-log'), ta = $('textarea'), sendB = $('.lu-send'), stopB = $('.lu-stop'), chip = $('.lu-chip'), menu = $('.lu-menu'), cmpB = $('.lu-cmp'), ctxE = $('.lu-ctx'), avb = $('.lu-avb');
  const hide = () => { el.style.display = 'none'; }, shown = () => el.style.display === 'flex';
  const fw = makeFloating(el, 'lucia', { head: '#luWin .lu-head', close: hide, opener: '#bAssist', resize: { w: 520, h: 360 }, minimise: { label: 'Lucia', html: `<img src="${AV2}" width="48" height="48" alt="">` } });
  // D40: the message field is dragged taller at its top edge (one line up to half her window), kept. D45: it grows with its text
  // up to 8 lines (or the dragged height, when taller), then scrolls; its hint is the longest one that fits on one line
  const IK = 's3dbe-lucia-in', cv = document.createElement('canvas').getContext('2d'); let inH = +load(IK, 0) || 0, phW = 0;
  const fitIn = () => { const hi = Math.round(el.clientHeight / 2); if (hi <= 40) return; const cs = getComputedStyle(ta), n = (k) => parseFloat(cs[k]) || 0, bd = n('borderTopWidth') + n('borderBottomWidth');
    const base = inH ? Math.min(hi, Math.max(40, inH)) : 40, cap = Math.min(hi, Math.max(base, Math.ceil(LINES * n('lineHeight') + n('paddingTop') + n('paddingBottom') + bd)));
    ta.style.height = base + 'px'; const want = ta.scrollHeight + bd, h = Math.min(cap, Math.max(base, want));
    ta.style.height = inH || h > 40 ? h + 'px' : ''; ta.style.overflowY = want > cap + 1 ? 'auto' : 'hidden';
    const w = ta.clientWidth - n('paddingLeft') - n('paddingRight'); if (w > 0 && w !== phW) { phW = w; cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; ta.placeholder = PH.find((p) => cv.measureText(p).width <= w) || PH[PH.length - 1]; } };
  ta.addEventListener('input', fitIn);
  $('form').prepend(makeSplit({ id: 'luInSplit', label: 'Message field height', orient: 'horizontal', sign: -1, now: () => ta.offsetHeight, range: () => ({ lo: 40, hi: Math.max(40, Math.round(el.clientHeight / 2)) }),
    set: (v) => { inH = v; }, reset: () => { inH = 0; }, apply: fitIn, commit: () => store(IK, String(inH)) })); new ResizeObserver(fitIn).observe(el);
  const api = (p, o = {}) => fetch(`${BR}/api/lucia/${pid}${p}`, o.body ? { ...o, headers: { 'content-type': 'application/json' } } : o).then(async (r) => { let j = null; try { j = await r.json(); } catch (e) {} if (!r.ok) throw Object.assign(new Error((j && j.error) || 'The helper answered ' + r.status + '.'), { status: r.status }); return j; });
  let model = 'sonnet', effort = 'medium', efforts = { sonnet: EFF, opus: EFF }, busy = false, started = false, cur = null, pending = null, es = null, lastSeq = -1, available = true;
  const seen = new Set(), cancelled = new Set(), groups = new Map(), parts = new Map(), bds = new Map();   // groups: the open undo group of a turn; parts: all of them (a hand edit during her answer splits it); bds: compact lines
  let opSeg = null;   // the group of the op being applied: notes she touches count only for it
  let applied = []; try { applied = JSON.parse(sessionStorage.getItem(AKEY) || '[]'); } catch (e) {}
  // ---- D29: one chip "Sonnet · medium"; the menu lists the models and the levels the chosen one takes; kept per project
  const setME = (m, e, keep = true) => { model = NAMES[m] ? m : 'sonnet'; const L = efforts[model] || EFF; effort = L.includes(e) ? e : L.includes('medium') ? 'medium' : L[0]; if (keep) store(MEKEY + pid, model + ' ' + effort);
    chip.firstChild.textContent = NAMES[model][0] + ' · ' + effort; if (!menu.hidden) fillMenu(); };
  const item = (k, v, on, t, s) => `<button type="button" role="menuitemradio" aria-checked="${on}" data-${k}="${v}" tabindex="-1">${t}${s ? `<small>${s}</small>` : ''}</button>`;
  const fillMenu = () => { menu.innerHTML = '<div class="lu-cap">Model</div>' + Object.keys(NAMES).map((m) => item('m', m, m === model, NAMES[m][0], NAMES[m][1])).join('') + '<div class="lu-cap">Effort</div>' + (efforts[model] || EFF).map((x) => item('e', x, x === effort, x)).join(''); };
  const items = () => [...menu.querySelectorAll('button')], focusIt = (b) => b && b.focus();
  const openMenu = () => { fillMenu(); menu.hidden = false; menu.classList.add('open'); chip.setAttribute('aria-expanded', 'true'); focusIt(menu.querySelector('[data-m][aria-checked=true]')); };
  const closeMenu = (back) => { if (menu.hidden) return; menu.hidden = true; menu.classList.remove('open'); chip.setAttribute('aria-expanded', 'false'); if (back) chip.focus(); };
  chip.onclick = () => (menu.hidden ? openMenu() : closeMenu(true));
  chip.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(); } };
  menu.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { setME(b.dataset.m, effort); focusIt(menu.querySelector(`[data-m="${b.dataset.m}"]`)); } else { setME(model, b.dataset.e); closeMenu(true); } };
  menu.onkeydown = (e) => { const L = items(), i = L.indexOf(document.activeElement), go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: L.length - 1 }[e.key];
    if (go != null) { e.preventDefault(); focusIt(L[(go + L.length) % L.length]); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); } else if (e.key === 'Tab') closeMenu(); };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('#luWin .lu-mw')) closeMenu(); }, true);
  // ---- D30: Compact, held 2 s (mouse, finger, Space or Enter held); "Context n %" from her last request
  const hold = createHold({ schedule: (fn, ms) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); }, onFire: () => send('/compact'), onChange: (h) => { cmpB.classList.toggle('holding', h); cmpB.lastChild.textContent = h ? 'Hold …' : 'Compact'; } });
  cmpB.onpointerdown = (e) => { if (cmpB.disabled || (e.pointerType === 'mouse' && e.button !== 0)) return; try { cmpB.setPointerCapture(e.pointerId); } catch (er) {} hold.down(); };
  cmpB.onpointerup = cmpB.onpointercancel = cmpB.onlostpointercapture = cmpB.onblur = () => hold.up(); cmpB.oncontextmenu = (e) => e.preventDefault();
  cmpB.onkeydown = (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat && !cmpB.disabled) hold.down(); };
  cmpB.onkeyup = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold.up(); } };
  const setCtx = (c) => { if (!c) return; const p = c.pct; ctxE.textContent = 'Context ' + (p == null ? '–' : p > 0 && p < 1 ? '<1' : Math.round(p)) + ' %'; ctxE.title = c.tokens.toLocaleString('en-US') + (c.window ? ' of ' + c.window.toLocaleString('en-US') : '') + ' tokens in her last request'; };
  const kT = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n);
  const bdLine = (id) => { clearEmpty(); if (id) { seen.add(id); } const d = add('<span>Compacting the conversation…</span>', 'lu-bd'); d.setAttribute('role', 'note'); if (id) bds.set(id, d); return d; };
  const endBd = (d, e) => { const c = e.compact || {}; d.firstChild.textContent = e.error ? 'Not compacted: ' + errText(e.error) : e.stopped ? 'Compact stopped.' : 'Conversation compacted' + (c.pre && c.post ? ` · ${kT(c.pre)} → ${kT(c.post)} tokens` : ''); };
  const setBusy = (on) => { busy = on; sendB.hidden = on; stopB.hidden = !on; stopB.disabled = false; sendB.disabled = !available; cmpB.disabled = on || !available; if (on) hold.up(); };
  const scroll = () => { log.scrollTop = log.scrollHeight; };
  const add = (html, cls) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; log.appendChild(d); scroll(); return d; };
  const clearEmpty = () => { for (const p of log.querySelectorAll(':scope > .st-msg')) p.remove(); };
  const empty = () => { log.innerHTML = stateHTML('empty', 'Ask Lucia about the camera, the cuts or the timing. She can change the scene for you; each answer is one undo step.'); };
  const userMsg = (text, id) => { clearEmpty(); if (id) seen.add(id); return add(`<div class="lu-b">${esc(text)}</div>`, 'lu-m lu-u'); };
  const luciaMsg = () => { clearEmpty(); const d = add(`<img class="lu-av" src="${AV}" srcset="${AV2} 2x" alt=""><div class="lu-b"><div class="lu-tx"></div><ul class="lu-acts"></ul></div>`, 'lu-m lu-l'); return { el: d, tx: d.querySelector('.lu-tx'), acts: d.querySelector('.lu-acts'), byId: new Map(), text: '' }; };
  const errText = (m) => (/not signed in/i.test(m) ? SIGNED_OUT : m);
  /** the end of an answer: its text, an error, and the change list with an Undo when the editor can still take it back as one step
   *  (one list per undo group: a hand edit during her answer splits it, and the changes after it get their own Undo) */
  function closeMsg(m, e, ps = []) { m.text = e.text || m.text; m.tx.innerHTML = fmt(m.text); const b = m.el.querySelector('.lu-b');
    if (e.error) b.insertAdjacentHTML('beforeend', stateHTML('error', errText(e.error))); else if (e.stopped) b.insertAdjacentHTML('beforeend', '<div class="lu-note">Stopped.</div>');
    const ch = e.changes || [], last = ps[ps.length - 1], of = (x) => ps.find((g) => g.ops.includes(x.id)) || last;
    const blocks = ps.length > 1 ? ps.map((g) => [g, ch.filter((x) => of(x) === g)]).filter(([, l]) => l.length) : ch.length ? [[last, ch]] : [];
    blocks.forEach(([g, l], i) => { const c = document.createElement('div'), n = l.length === 1 ? 'One change' : l.length + ' changes'; c.className = 'lu-ch';
      c.innerHTML = `<div class="r"><b>${i ? n + ' after your own edit' : n}</b><span class="sp"></span>${g && g.undoable ? `<button type="button" class="lu-undo" title="${blocks.length > 1 ? 'Undo these changes' : 'Undo all of this answer'} (one step, also Ctrl+Z)">Undo</button>` : ''}</div><ul>${l.map((x) => `<li>${esc(x.say)}</li>`).join('')}</ul>`;
      const u = c.querySelector('.lu-undo'); if (u) u.onclick = () => { if (ED.lu.undoGroup(g)) { c.classList.add('undone'); u.disabled = true; u.textContent = 'Undone'; } else ED.toast('Other changes came after Lucia\'s: use Undo in the header (Ctrl+Z) step by step.'); };
      b.appendChild(c); }); scroll(); }

  // ---- the stream: one EventSource while the editor is open, so her changes arrive even with the window closed
  function connect(after) { if (es) es.close(); lastSeq = after; let lost = false; es = new EventSource(`${BR}/api/lucia/${pid}/stream?after=${after}`); es.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch (er) { return; } if (e.seq <= lastSeq) return; lastSeq = e.seq; on(e); };
    es.onerror = () => { lost = true; }; es.onopen = () => { if (lost) { lost = false; resync(); } }; }
  // back after a break: a restarted helper counts its events from 1 again, so read them all; an answer it lost ends here
  async function resync() { let st; try { st = await api(''); } catch (e) { return; } if (st.seq >= lastSeq) return;
    endGroups();
    if (cur && !st.running) { closeMsg(cur, { error: 'The helper was restarted, so this answer stopped here.' }); cur = null; }
    setBusy(!!st.running); connect(0); }
  function on(e) {
    if (e.type === 'turn' || e.type === 'new') endGroups();   // a lost 'done' never keeps a group open
    if (e.type === 'turn') { if (pending) { seen.add(e.turn); if (e.compact) bds.set(e.turn, pending); pending = null; } else if (!seen.has(e.turn)) { if (e.compact) bdLine(e.turn); else userMsg(e.text, e.turn); }
      cur = e.compact ? { tx: document.createElement('i'), acts: document.createElement('ul'), byId: new Map(), text: '', bd: bds.get(e.turn) || bdLine(e.turn) } : luciaMsg(); cur.id = e.turn; setBusy(true); return; }
    if (e.type === 'new') { cur = null; pending = null; empty(); setBusy(false); return; }
    if (e.type === 'helper') { if (NT.follow) NT.follow(e.job); return; }
    if (e.type === 'op-cancel') { cancelled.add(e.id); return; }
    if (e.type === 'op') { applyOp(e.op); return; }
    if (!cur) return;
    if (e.type === 'text') { cur.text += e.delta; cur.tx.innerHTML = fmt(cur.text); scroll(); }
    else if (e.type === 'activity') { let li = e.id && cur.byId.get(e.id);
      if (!li) { if (!e.say) return; li = document.createElement('li'); cur.acts.appendChild(li); if (e.id) cur.byId.set(e.id, li); li.textContent = e.say; }
      else if (e.state === 'error' && e.say) li.textContent += ': ' + e.say; li.className = e.state; scroll(); }
    else if (e.type === 'done') { const ps = parts.get(e.group) || []; for (const g of ps) g.undoable = finish(g); groups.delete(e.group); parts.delete(e.group);
      if (cur.bd) endBd(cur.bd, e); else closeMsg(cur, e, ps); setCtx(e.context); cur = null; setBusy(false); } }

  // ---- her ops, made with the editor's functions; every write of one answer joins one undo group
  //      a hand edit (or Ctrl+Z) while she answers closes her group at her last state (editor calls g.onHand); her next write op opens a new group of the same turn with its own Undo
  const groupOf = (id) => { let g = groups.get(id); if (!g || g.closed) { g = { id, ops: [], mine: new Set(), nt0: clone(NT.list()), nt1: null, touched: new Set(), apply: (at) => patchNotes(g, at), onHand: () => seal(g) }; groups.set(id, g); parts.set(id, (parts.get(id) || []).concat(g)); } return g; };
  const seal = (g) => { g.closed = true; g.nt1 = clone(NT.list()); g.touched = new Set([...touchedIds(g.nt0, g.nt1)].filter((k) => g.mine.has(k))); };
  function finish(g) { if (g.closed) return !!g.pushed; seal(g); return ED.lu.group(null); }   // true when that part changed something: one undo step
  const endGroups = () => { for (const ps of parts.values()) for (const g of ps) finish(g); groups.clear(); parts.clear(); };
  const mine = (id) => { if (opSeg) opSeg.mine.add(id); };
  async function applyOp(op) {
    if (applied.includes(op.id) || cancelled.has(op.id) || Date.now() > op.deadline) return;
    applied = applied.concat(op.id).slice(-200); try { sessionStorage.setItem(AKEY, JSON.stringify(applied)); } catch (e) {}
    let res, g = null; try { if (op.write) { g = groupOf(op.group); g.ops.push(op.id); ED.lu.group(g); ED.lu.own(true); opSeg = g; } const f = OPS[op.kind]; if (!f) throw new Error('This editor cannot do "' + op.kind + '".'); res = { ok: true, result: (await f(op.args || {})) || {} }; }
    catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
    finally { if (g) { ED.lu.own(false); opSeg = null; } }
    try { await api('/ack', { method: 'POST', body: JSON.stringify({ id: op.id, ...res }) }); } catch (e) {} }
  const touchedIds = (a, b) => { const A = new Map(a.map((n) => [n.id, JSON.stringify(n)])), B = new Map(b.map((n) => [n.id, JSON.stringify(n)])), t = new Set(); for (const [k, v] of A) if (B.get(k) !== v) t.add(k); for (const k of B.keys()) if (!A.has(k)) t.add(k); return t; };
  // undo and redo of her group: only the notes she touched go back to how they were before ('pre') or after ('post') her answer
  function patchNotes(g, at) { if (!g.touched.size) return; const to = new Map((at === 'pre' ? g.nt0 : g.nt1 || []).map((n) => [n.id, n])), out = NT.list().filter((n) => !g.touched.has(n.id)); for (const id of g.touched) if (to.has(id)) out.push(clone(to.get(id))); NT.setList(out); }

  const OPS = makeOps({ ED, NT, mine });   // her tools, lucia-ops.js (moved in round 6, unchanged)

  // ---- what the user does
  async function init() { log.innerHTML = stateHTML('loading', 'Loading the conversation…'); let info, h, st;
    try { info = await (await fetch(`${BR}/api/lucia`)).json(); h = await api('/history?limit=60'); st = await api(''); }
    catch (e) { log.innerHTML = stateHTML('error', 'The helper is not reachable, so Lucia cannot answer. Start the editor with start-windows.cmd or npm start, then try again.'); const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Try again'; b.onclick = init; log.appendChild(b); started = false; return; }
    started = true; available = !!info.available; log.innerHTML = '';
    for (const m of h.messages) { const live = st.running && st.turn && m.turn === st.turn.id; if (m.role === 'user') { if (m.compact) bdLine(m.turn); else userMsg(m.text, m.turn); } else if (live) continue; else if (m.compact) { const d = bds.get(m.turn); if (d) endBd(d, m); } else closeMsg(luciaMsg(), m); }
    if (!log.children.length) empty();
    if (!available) log.insertAdjacentHTML('beforeend', stateHTML('error', 'Claude Code was not found on this computer. Install it, open a terminal, type claude, then /login.'));
    if (info.efforts) efforts = info.efforts; const me = String(load(MEKEY + pid, '')).split(' '); setME(me[0] || h.model, me[1] || h.effort, false); setCtx(h.context); setBusy(!!st.running); connect(st.running ? 0 : st.seq); }
  async function send(typed) { const text = (typed || ta.value).trim(), cmp = isCompact(text); if (!text || busy || !available) return; if (!typed) { ta.value = ''; fitIn(); } setBusy(true); pending = cmp ? bdLine() : userMsg(text);
    try { if (window.__putNow) await window.__putNow(); } catch (e) {}   // Lucia reads the project as it is on screen
    try { const r = await api('/turn', { method: 'POST', body: JSON.stringify({ text, model, effort }) }); seen.add(r.turn); }
    catch (e) { const p = pending; pending = null; if (p && cmp) endBd(p, { error: e.message }); else if (p) p.insertAdjacentHTML('afterend', stateHTML('error', errText(e.message))); setBusy(e.status === 409); if (!typed) { ta.value = ta.value || text; fitIn(); } } }
  el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); send(); });
  ta.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } else if (e.key === 'Escape') { e.preventDefault(); hide(); } });   // Esc in the field closes too; the text stays
  el.addEventListener('keydown', (e) => { if (e.target !== ta && (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) return; e.stopPropagation(); });   // her keys are hers; Ctrl+Z outside the text field still undoes
  stopB.onclick = async () => { stopB.disabled = true; try { await api('/stop', { method: 'POST' }); } catch (e) { stopB.disabled = false; } };
  $('.lu-new').onclick = async () => { try { await api('/new', { method: 'POST' }); cur = null; empty(); } catch (e) { add(stateHTML('error', e.status === 409 ? 'Lucia is still answering. Press Stop first.' : e.message), 'lu-m'); } };
  $('.lu-min').onclick = () => fw.minimise(); $('.lu-x').onclick = hide;
  $('.lu-side').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b && NT.assist) NT.assist(b.dataset.k); });
  // D28: her card, its module and clips loaded on this click only
  let cardP = null; avb.onclick = () => (cardP = cardP || import('./lucia-card.js?v=6')).then((m) => m.open({ origin: avb, ED, NT })).catch((e) => { cardP = null; ED.toast('Lucia\'s card could not load: ' + e.message); });
  { const me = String(load(MEKEY + pid, '')).split(' '); setME(me[0], me[1], false); } setBusy(false);
  const show = () => { el.style.display = 'flex'; if (el.classList.contains('fw-min')) fw.restore(); fw.front(); if (!started) { started = true; init(); } setTimeout(() => ta.focus(), 0); };
  return { el, fw, show, hide, toggle: () => (shown() && !el.classList.contains('fw-min') ? hide() : show()), state: () => ({ busy, model, effort, groups: groups.size }) };
}
