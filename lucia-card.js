// Lucia's collector card (fork file; spec D28, AK38, AK39): Faderline's card (ui/src/lucia/CardDialog.tsx, holo.ts, idle.ts,
// IdlePortrait.tsx, lucia.css, docs/06-lucia-card.md) ported to plain JS, look and motion unchanged: it flies out of her
// avatar, tilts with springs, glares and sparkles with the pointer, turns to Vio Lucia on a click, a swipe or the arrow keys,
// and flies back on Esc, a backdrop click or Close. Both faces play random idle clips, never the one just played. With
// reduced motion: no flight, no tilt, no video, only the poster. The front shows the open scene (3DBE content), the back is
// Vio's side as in Faderline (band lore, no server). Loaded by lucia-ui.js on the avatar click; its CSS and the clips load
// then, never at the editor start. The pure parts (springs, tilt, flip, idle pick, scene values) are exported and tested.

// ---------------------------------------------------------------- motion maths (holo.ts)
/** one semi-implicit Euler step towards target; dt in s, capped at 1/30 so a stalled tab cannot fling the card */
export function springStep(s, target, dt, stiffness = 170, damping = 26) { const h = Math.min(dt, 1 / 30), velocity = s.velocity + (-stiffness * (s.value - target) - damping * s.velocity) * h; return { value: s.value + velocity * h, velocity }; }
export const atRest = (s, target, eps = 0.01) => Math.abs(s.value - target) < eps && Math.abs(s.velocity) < eps;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** the card faces the pointer (the edge under it goes back); px, py in percent of the card, clamped */
export function pointerToTilt(x, y, r, maxDeg = 14) { const px = clamp(((x - r.left) / r.width) * 100, 0, 100), py = clamp(((y - r.top) / r.height) * 100, 0, 100); return { rx: ((50 - py) / 50) * maxDeg, ry: ((px - 50) / 50) * maxDeg, px, py }; }
/** backdrop clicks count only once the card has settled, so the second click of a double click does not close it */
export const settled = (openedAt, now, ms = 400) => now - openedAt >= ms;
/** where the mouse left the card: only a sideways exit counts; through a corner the larger overshoot decides */
export function exitSide(x, y, r) { const right = r.left + r.width, bottom = r.top + r.height, outLeft = x <= r.left; if (!outLeft && x < right) return null;
  const dx = outLeft ? r.left - x : x - right, dy = y < r.top ? r.top - y : y > bottom ? y - bottom : 0; return dy > dx ? null : outLeft ? 'left' : 'right'; }
/** turns counts half turns: right adds one, left takes one away, so the card always turns the way the mouse went */
export const FLIP_START = { back: false, turns: 0, armed: false, busyUntil: 0 };
export const enter = (f) => (f.armed ? f : { ...f, armed: true });
/** half a turn, unless one is still running; keys call this directly */
export const turn = (f, side, now, ms = 700) => (now < f.busyUntil ? f : { back: !f.back, turns: f.turns + (side === 'right' ? 1 : -1), armed: false, busyUntil: now + ms });
export const exit = (f, side, now) => (f.armed && side ? turn(f, side, now) : f);
/** closing from the back: keep turning the same way until the front shows */
export const frontTurns = (turns) => (turns % 2 === 0 ? turns : turns + Math.sign(turns));
/** just opened: no turn until the fly-in has landed, so the back is never seen on the way out of the avatar */
export const opening = (now, ms = 650) => ({ ...FLIP_START, busyUntil: now + ms });
/** closing: the card lands on the front, and no turn starts while it flies back */
export const closing = (f) => ({ back: false, turns: frontTurns(f.turns), armed: false, busyUntil: Infinity });
/** touch: a horizontal swipe of more than min px */
export const swipeSide = (dx, dy, min = 60) => (Math.abs(dx) > min && Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : null);
/** a press that barely moved is a click: it turns the card */
export const tapped = (dx, dy, max = 8) => Math.hypot(dx, dy) <= max;
/** start transform of the fly-in: from the avatar's centre and width to the card's (FLIP) */
export const flipFrom = (from, to) => ({ dx: from.left + from.width / 2 - (to.left + to.width / 2), dy: from.top + from.height / 2 - (to.top + to.height / 2), scale: from.width / to.width });

// ---------------------------------------------------------------- idle clips (idle.ts): the group by its share, then a clip of it, never the one just played (Lucia's glance may repeat)
const grp = (g, names) => names.map((name) => ({ name, group: g }));
export const IDLE = {
  'lucia-si': { poster: 'lucia-si_idle_poster.jpg', mix: { wild: 0.75, glance: 0.15, calm: 0.1 }, clips: [...grp('wild', ['lucia-si_wild_glitch', 'lucia-si_wild_glass', 'lucia-si_wild_laugh', 'lucia-si_wild_snap', 'lucia-si_wild_holo']), { name: 'lucia-si_break_glance', group: 'glance', repeats: true },
    ...grp('calm', ['lucia-si_idle_01', 'lucia-si_idle_02', 'lucia-si_idle_03', 'lucia-si_idle_04', 'lucia-si_idle_05', 'lucia-si_idle_06', 'lucia-si_break_wink', 'lucia-si_break_wink2'])] },
  vio: { poster: 'vio_idle_poster.jpg', mix: { wild: 0.9, calm: 0.1 }, clips: [...grp('wild', ['vio_wild_headbang', 'vio_wild_airguitar', 'vio_wild_eyes', 'vio_wild_bubble', 'vio_wild_wings']), ...grp('calm', ['vio_idle_01', 'vio_idle_02', 'vio_idle_03', 'vio_idle_04', 'vio_break_brow', 'vio_break_mierda', 'vio_break_wink'])] },
};
export function pickClip(set, last, rnd = Math.random) {
  const groups = Object.entries(set.mix).filter(([g, w]) => w > 0 && set.clips.some((c) => c.group === g)), total = groups.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total, group = groups[groups.length - 1][0]; for (const [g, w] of groups) { r -= w; if (r < 0) { group = g; break; } }
  const all = set.clips.filter((c) => c.group === group), pool = all.length > 1 ? all.filter((c) => c.name !== last || c.repeats) : all;
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].name; }
// D98: from the editor root (this module's folder), not from the page: a project's own page lives in projects/<id>/
const ROOT = new URL('./', import.meta.url).href;
export const IDLE_DIR = ROOT + 'brand/idle/';

// ---------------------------------------------------------------- 3DBE content of the front (AK39)
/** the level: one step each, all read from the open editor (no helper call), in the usual order through a blockout. Christian's
 * example chain ended in "prompt previewed" and "draft made"; neither is recorded where the page can read it (drafts carry
 * no project), so the last step is the prompt's own content: a "What happens" line for every shot. */
export const STEPS = [
  ['Scene', 'The scene is built: the take has shots', (s) => s.shots >= 1 && s.len > 0],
  ['Camera', 'Your own camera move: at least two camera keys', (s) => s.keys >= 2],
  ['Cuts', 'At least one cut in the take', (s) => s.cuts >= 1],
  ['Notes', 'At least one camera note', (s) => s.camNotes >= 1],
  ['Prompt', 'A "What happens" line for every shot', (s) => s.promptNotes >= Math.max(1, s.shots)],
];
/** s: { shots, cuts, notes, len, keys, speed, camNotes, promptNotes } -> what the front shows */
export function sceneValues(s) { const done = STEPS.map(([, , f]) => !!f(s)), level = done.filter(Boolean).length, next = done.indexOf(false);
  return { level, done, next, stats: [['Shots', s.shots], ['Cuts', s.cuts], ['Notes', s.notes], ['Seconds', Math.round(s.len * 10) / 10]].map(([label, v]) => ({ label, value: String(v) })),
    note: `Level ${level} of ${STEPS.length} · ` + (next < 0 ? 'ready for Generate' : 'next: ' + STEPS[next][1].replace(/^./, (c) => c.toLowerCase())) }; }
/** the numbers of the scene on screen; each read on its own, so one that fails counts as 0 */
export function readScene(ED, NT) { const t = (f) => { try { return f(); } catch (e) { return 0; } }, notes = t(() => NT.list()) || [];
  const len = t(() => ED.lu.LEN()), cuts = t(() => ED.lu.cutsShown().map((c) => ED.P.playOf(c.t)).filter((x) => x > 0.01 && x < len - 0.01).length);
  return { len, cuts, shots: t(() => ED.lu.shots().length) || cuts + 1, notes: notes.length, keys: t(() => window.camKeys.list().length), speed: t(() => window.speedKeys.get().blocks.filter((b) => !b.builtin).length),
    camNotes: notes.filter((n) => n.type !== 'prompt').length, promptNotes: notes.filter((n) => n.type === 'prompt').length }; }

// ---------------------------------------------------------------- the faces
const IC = { x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>', timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  feather: '<path d="M14.086 18.412A2 2 0 0112.67 19H5v-7.672a2 2 0 01.586-1.414L11.75 3.75a6 6 0 118.49 8.49z"/><path d="M16 8 2 22"/><path d="M17.488 15H9"/>', mic: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  flame: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>', shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  waves: '<circle cx="12" cy="12" r="10"/><path d="M7 9.5c3.5-1 7-.6 10 1"/><path d="M7.8 12.7c2.8-.7 5.4-.4 7.8.9"/><path d="M8.6 15.7c2-.4 3.8-.2 5.4.7"/>', lens: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  play: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>', note: '<path d="M14 3v11.5a4 4 0 1 1-4-4"/><path d="M14 3c.4 2.6 2 4.2 5 4.5"/>', globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>' };
const svg = (k, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ABILITIES = [['Camera', 'camera', 'Moves, aims and keys the camera for you; each answer is one undo step.'], ['Cuts', 'scissors', 'Adds, moves and removes cuts, always on a frame.'], ['Timing', 'timer', 'Slow motion and speed ramps, eased in and out.'], ['Prompt', 'feather', 'Reads the scene and checks what goes into the Seedance prompt.']];
/** the back: Vio Lucia from the band lore (Faderline, UX package 1, 27.10.2026), not metrics; no server, so the song bar stays empty */
const BACK_STATS = [['Volume', 11, 'Turned up to eleven. Tell her she\'s finished and it goes to twelve.'], ['Crew', 6, 'Six people the world had written off. One hangar.'], ['Curses', 1, 'One quiet Mierda under pressure. Then the wall goes back up.'], ['Chill', 0, 'Keep your composure or get louder. She never keeps it.']];
const BACK_ABILITIES = [['Diva over the Machine', 'mic', 'Her voice stays in front of the mix, whatever wall of sound rolls in behind her.'], ['Smart Ink', 'flame', 'Her tattoos ignite when the stage gets hot. The body says what the voice holds back.'], ['Dragon Jacket', 'shirt', 'Wears her father\'s jacket before she fits it. Grows into it on stage.'], ['World Tour Pending', 'plane', 'Dreams of stadiums on five continents. Fears the flight there. Books it anyway.']];
/** fork (D122): where Vio lives outside the card; on her face only, so they show once the card is turned. A click on one opens it in a new tab and does not turn the card */
export const BACK_LINKS = [['Spotify', 'waves', 'https://open.spotify.com/artist/3Stnr0hGK5Oj2JuLXsGaU0'], ['Instagram', 'lens', 'https://instagram.com/violetta.lucia.marini'], ['YouTube', 'play', 'https://www.youtube.com/@violuciamarini'], ['TikTok', 'note', 'https://www.tiktok.com/@violetta.lucia.marini'], ['vio-lucia.de', 'globe', 'https://vio-lucia.de']];
const links = (l) => `<nav class="hc-links" aria-label="Vio Lucia elsewhere">${l.map(([k, ic, u]) => `<a class="hc-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(k)}" aria-label="Vio Lucia · ${esc(k)}">${svg(ic)}</a>`).join('')}</nav>`;
const mana = (id, stops, stroke, so, inner) => `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops.map(([o, c]) => `<stop offset="${o}%" stop-color="${c}"/>`).join('')}</linearGradient></defs><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="url(#${id})" stroke="${stroke}" stroke-opacity="${so}" stroke-width="3"/><polygon points="50,14 83,33 83,67 50,86 17,67 17,33" fill="none" stroke="#fff" stroke-opacity="${inner}" stroke-width="2"/></svg>`;
const knobs = (l) => `<div class="hc-rail">${l.map(([k, v, tip]) => `<div class="hc-knob" title="${esc(tip ? `${k} ${v}: ${tip}` : `${k}: ${v}`)}"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>`;
const gems = (l) => `<div class="hc-abilities">${l.map(([k, ic, tip]) => `<div class="hc-ability" title="${esc(k + ': ' + tip)}"><span class="hc-gem">${svg(ic)}</span><span class="hc-ability-name">${esc(k)}</span></div>`).join('')}</div>`;
const light = '<div class="holo-shine" aria-hidden="true"></div><div class="holo-sparkle" aria-hidden="true"></div><div class="holo-glare" aria-hidden="true"></div>';
const art = (who, label) => `<div class="hc-art" role="img" aria-label="${label}"><video class="idle-portrait" poster="${IDLE_DIR}${IDLE[who].poster}" preload="none" muted playsinline disablepictureinpicture aria-hidden="true" data-who="${who}"></video><div class="hc-art-shine" aria-hidden="true"></div></div>`;
function front(v) {
  return `<div class="holo-face front">${art('lucia-si', 'Lucia SI')}<span class="hc-edition hex" title="3DBE">${svg('box', 14)}</span>
<div class="hc-mana" title="Level ${v.level} of ${STEPS.length}">${mana('hc-mana-glass', [[0, '#7ff5e3'], [55, '#14b8a6'], [100, '#0b3b44']], '#d9fffa', 0.7, 0.25)}<b>${v.level}</b></div>
${knobs(v.stats.map((s) => [s.label, s.value]))}<div class="hc-name"><h2>Lucia SI</h2><span>AI Assistant · Camera and blockout</span></div>
<div class="hc-level" aria-label="Level ${v.level} of ${STEPS.length}">${STEPS.map(([n, d], i) => `<span class="${v.done[i] ? 'on' : i === v.next ? 'next' : ''}" title="${i + 1} · ${esc(n)}: ${esc(d)}${v.done[i] ? ' (done)' : ''}">${i + 1}</span>`).join('')}</div>
<p class="hc-note">${esc(v.note)}</p>${gems(ABILITIES)}<p class="hc-quote">I keep the camera moving. You call the cut.</p><div class="hc-set"><span class="hc-rarity" aria-hidden="true"></span>3DBE · No. 001 · Legendary</div>${light}</div>`; }
const back = () => `<div class="holo-face back">${art('vio', 'Vio Lucia')}<img class="hc-edition gem" src="${ROOT}brand/vio_eye_gem.svg" alt="" title="Amber left, ice right. Never swapped." draggable="false">
<div class="hc-mana wings" title="Oculina · the band's wings">${mana('hc-mana-chrome', [[0, '#ffffff'], [45, '#c7ccd6'], [75, '#ff4fa3'], [100, '#3a0b26']], '#ffe3f1', 0.75, 0.3)}<span class="hc-wings" style="-webkit-mask-image:url(${ROOT}brand/vio_wings_192.webp);mask-image:url(${ROOT}brand/vio_wings_192.webp)"></span></div>
${knobs(BACK_STATS)}${links(BACK_LINKS)}<div class="hc-name"><h2>Vio Lucia</h2><span>Lead Vocals · Frontwoman</span></div><div class="hc-poles"><span>Garage</span><i aria-hidden="true"></i><span>Stadium</span></div>
<p class="hc-note">Phase 2 · Darkwave &amp; Dark-Synth-Pop</p>${gems(BACK_ABILITIES)}<p class="hc-quote">Mierda. Again. Louder.</p><div class="hc-set"><span class="hc-rarity" aria-hidden="true"></span>Oculina · No. 001/006 · Legendary · Black Foil</div>${light}</div>`;

// ---------------------------------------------------------------- the card's own CSS (Faderline's lucia.css card rules), every rule under .holo-dialog
const D = '.holo-dialog';
const CSS = `${D}{width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:hidden;color:#eaf0f8;font:14px/1.4 system-ui,sans-serif}
${D}::backdrop{background:radial-gradient(900px 600px at 50% 45%,rgba(20,40,70,.55),rgba(3,6,12,.86));backdrop-filter:blur(7px)}
${D}[open]{animation:holo-fade .25s ease both}@keyframes holo-fade{from{opacity:0}}
${D} *{box-sizing:border-box}${D} .holo-wrap{--card-w:min(clamp(280px,28vw,380px),calc((100dvh - 150px)*63/88));height:100%;display:grid;place-content:center;justify-items:center;gap:18px}
${D} .holo-close{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;font:600 13px system-ui,sans-serif;border-radius:8px;cursor:pointer;background:#111c33;border:2px solid rgba(234,240,248,.72);color:#eaf0f8}
${D} .holo-close:hover{background:#1b2a4a}${D} .holo-close:focus-visible{outline:2px solid #fff;outline-offset:2px;box-shadow:0 0 0 6px #0a1222}
${D} .holo-fly{will-change:transform}${D} .holo-stage{width:var(--card-w);aspect-ratio:63/88;perspective:1100px;touch-action:none;container-type:inline-size}
${D} .holo-card{--rx:0;--ry:0;--px:50;--py:50;--hyp:0;--glare:0;--turn:0;--teal:#2dd4bf;--orange:#ff7a1a;--magenta:#e64bd3;--ink:#eaf0f8;--mute:#9fb0cc;position:relative;width:100%;height:100%;transform-style:preserve-3d;will-change:transform;transform:rotateX(calc(var(--rx)*1deg)) rotateY(calc((var(--ry) + var(--turn))*1deg))}
${D} .holo-face{position:absolute;inset:0;isolation:isolate;overflow:hidden;border-radius:4.8cqw;display:flex;flex-direction:column;padding:5cqw 5cqw 3.4cqw;gap:2.4cqw;background:radial-gradient(120% 70% at 50% 0%,rgba(45,212,191,.1),transparent 60%),repeating-linear-gradient(90deg,rgba(255,255,255,.018) 0 1px,transparent 1px 3px),linear-gradient(165deg,#1b2a4a 0%,#0f1a31 38%,#0a1222 70%,#070d1a 100%);box-shadow:calc(var(--ry)*-.9px) calc(var(--rx)*.9px + 26px) 60px -14px rgba(0,0,0,.7),inset 0 0 0 1px rgba(234,240,248,.1),inset 0 1px 0 rgba(255,255,255,.12);backface-visibility:hidden}
${D} .holo-face::before{content:"";position:absolute;inset:1.7cqw;z-index:3;border-radius:3.6cqw;padding:.5cqw;pointer-events:none;background:conic-gradient(from calc(var(--ry)*9deg + var(--rx)*5deg + 210deg),var(--teal),var(--orange),var(--magenta),#6ea8ff,var(--teal));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;opacity:.8}
${D} .hc-art{position:relative;z-index:2;flex:none;aspect-ratio:1/.86;border-radius:3.4cqw;overflow:hidden;background:#0b1426;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12),0 2px 10px rgba(0,0,0,.45)}
${D} .hc-art::after{content:"";position:absolute;inset:0;background:linear-gradient(to bottom,transparent 62%,rgba(7,13,26,.75));box-shadow:inset 0 0 22px rgba(0,0,0,.55)}
${D} .hc-art img,${D} .hc-art video{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 32%;user-select:none;pointer-events:none}
${D} .hc-edition{position:absolute;top:2.2cqw;left:50%;z-index:4;width:5.4cqw;height:5.4cqw;transform:translateX(-50%);border-radius:1.4cqw;box-shadow:0 0 0 .5cqw #0f1a31,0 0 3cqw rgba(255,122,26,.45)}
${D} .hc-edition.hex{display:grid;place-items:center;color:#15151c;background:linear-gradient(135deg,#ffd29a,var(--orange) 55%,#a84300)}${D} .hc-edition.hex svg{width:3.6cqw;height:3.6cqw}
${D} .hc-mana{position:absolute;top:2.6cqw;left:2.6cqw;z-index:4;width:15cqw;height:15cqw;display:grid;place-items:center;filter:drop-shadow(0 1cqw 1.6cqw rgba(0,0,0,.55))}${D} .hc-mana svg{position:absolute;inset:0;width:100%;height:100%}
${D} .hc-mana b{position:relative;font:700 7.6cqw/1 "Space Grotesk",system-ui,sans-serif;color:#04211f;text-shadow:0 1px 0 rgba(255,255,255,.45)}
${D} .hc-rail{position:absolute;left:3.6cqw;top:21cqw;z-index:4;display:flex;flex-direction:column;gap:3.1cqw;padding:.8cqw 0}
${D} .hc-rail::before{content:"";position:absolute;left:50%;top:-2cqw;bottom:-2cqw;width:.6cqw;transform:translateX(-50%);border-radius:1cqw;background:linear-gradient(to bottom,transparent,rgba(234,240,248,.35) 12%,rgba(234,240,248,.35) 88%,transparent)}
${D} .hc-knob{position:relative;width:13.4cqw;padding:1.1cqw 0 .9cqw;border-radius:1.8cqw;text-align:center;background:linear-gradient(180deg,#24365c 0%,#111c33 55%,#0a1222 100%);box-shadow:0 .8cqw 1.6cqw rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(234,240,248,.14)}
${D} .hc-knob::after{content:"";position:absolute;left:50%;top:.6cqw;width:4cqw;height:.45cqw;transform:translateX(-50%);border-radius:1cqw;background:rgba(255,122,26,.85)}
${D} .hc-knob b{display:block;margin-top:.7cqw;font:700 4.3cqw/1.05 "Space Grotesk",system-ui,sans-serif;color:var(--ink)}${D} .hc-knob span{display:block;font-size:1.95cqw;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
${D} .hc-name{position:relative;z-index:4;margin-top:-9cqw;margin-left:15.5cqw;padding:1.5cqw 3cqw 1.6cqw;border-left:1cqw solid var(--orange);border-radius:0 2cqw 2cqw 0;background:linear-gradient(90deg,rgba(7,13,26,.92),rgba(17,28,51,.78));backdrop-filter:blur(3px)}
${D} .hc-name h2{margin:0;font:700 6.6cqw/1.05 "Space Grotesk",system-ui,sans-serif;letter-spacing:-.01em;color:var(--ink)}${D} .hc-name span{display:block;margin-top:.4cqw;font-size:2.75cqw;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--teal)}
${D} .front .hc-name span{font-size:2.4cqw;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${D} .hc-level{position:relative;z-index:4;display:grid;grid-template-columns:repeat(5,1fr);gap:1.2cqw}
${D} .hc-level span{height:4.8cqw;display:grid;place-items:center;border-radius:1.2cqw;font:700 2.8cqw "Space Grotesk",system-ui,sans-serif;color:var(--mute);background:rgba(234,240,248,.06);box-shadow:inset 0 0 0 1px rgba(234,240,248,.12)}
${D} .hc-level span.on{color:#071a1a;background:linear-gradient(90deg,var(--teal),#ffb057 160%);box-shadow:0 0 2.4cqw rgba(45,212,191,.35)}${D} .hc-level span.next{background:transparent;box-shadow:inset 0 0 0 1px rgba(234,240,248,.28);outline:1px dashed rgba(234,240,248,.28);outline-offset:-1px}
${D} .hc-note{position:relative;z-index:4;margin:-1cqw 0 0;font-size:2.5cqw;font-weight:700;letter-spacing:.04em;text-align:center;color:var(--mute)}${D} .back .hc-note{color:var(--silver)}
${D} .hc-abilities{position:relative;z-index:4;display:grid;grid-template-columns:repeat(4,1fr);gap:1.6cqw;margin-top:.6cqw}${D} .hc-ability{display:flex;flex-direction:column;align-items:center;gap:1cqw}
${D} .hc-gem{position:relative;width:11cqw;height:11cqw;display:grid;place-items:center;border-radius:50%;color:#7ff5e3;background:radial-gradient(circle at 35% 30%,#2a3f68,#0c1528 70%);box-shadow:0 .8cqw 1.8cqw rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.22)}
${D} .hc-gem::before{content:"";position:absolute;inset:-.5cqw;border-radius:50%;padding:.45cqw;background:conic-gradient(from calc(var(--ry)*12deg),var(--teal),var(--orange),var(--magenta),var(--teal));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}
${D} .hc-gem svg{width:5.2cqw;height:5.2cqw;filter:drop-shadow(0 0 1.2cqw rgba(45,212,191,.55))}${D} .hc-ability-name{font-size:2.15cqw;font-weight:700;letter-spacing:.06em;text-transform:uppercase;text-align:center;line-height:1.15;color:var(--ink)}
${D} .hc-quote{position:relative;z-index:4;margin:auto 0 0;padding-top:1.6cqw;border-top:1px solid rgba(234,240,248,.1);font-size:2.95cqw;font-style:italic;line-height:1.35;text-align:center;color:var(--mute)}
${D} .hc-set{position:relative;z-index:4;display:flex;align-items:center;justify-content:center;gap:1.4cqw;font-size:2.1cqw;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:rgba(234,240,248,.55)}
${D} .hc-rarity{width:2.2cqw;height:2.2cqw;transform:rotate(45deg);border-radius:.4cqw;background:linear-gradient(135deg,#ffd29a,var(--orange) 55%,#a84300);box-shadow:0 0 1.6cqw rgba(255,122,26,.7)}
${D} .holo-shine,${D} .holo-sparkle,${D} .holo-glare{position:absolute;inset:0;z-index:5;border-radius:inherit;pointer-events:none}
${D} .holo-shine{z-index:1;background-image:repeating-linear-gradient(-24deg,transparent 0%,rgba(45,212,191,.55) 2.4%,rgba(255,176,87,.5) 4.6%,rgba(230,75,211,.5) 6.8%,rgba(110,168,255,.55) 9%,transparent 11.4%),repeating-linear-gradient(112deg,transparent 0 2.6%,rgba(255,255,255,.16) 3.4%,transparent 4.2%);background-size:210% 210%,160% 160%;background-position:calc(var(--px)*1%) calc(var(--py)*1%),calc(100% - var(--px)*1%) calc(var(--py)*.6%);mix-blend-mode:screen;opacity:calc(.1 + var(--hyp)*.4)}
${D} .hc-art-shine{position:absolute;inset:0;pointer-events:none;background-image:repeating-linear-gradient(-24deg,transparent 0%,rgba(45,212,191,.45) 2.4%,rgba(255,176,87,.4) 4.6%,rgba(230,75,211,.4) 6.8%,rgba(110,168,255,.45) 9%,transparent 11.4%);background-size:260% 260%;background-position:calc(var(--px)*1%) calc(var(--py)*1%);mix-blend-mode:color-dodge;opacity:calc(.05 + var(--hyp)*.3);-webkit-mask-image:radial-gradient(ellipse 34% 40% at 50% 42%,transparent 35%,#000 100%);mask-image:radial-gradient(ellipse 34% 40% at 50% 42%,transparent 35%,#000 100%)}
${D} .holo-sparkle{background-image:radial-gradient(circle,rgba(255,255,255,.95) 0 .6px,transparent 1.2px),radial-gradient(circle,rgba(255,226,190,.85) 0 .5px,transparent 1px),radial-gradient(circle,rgba(190,255,246,.85) 0 .45px,transparent .95px);background-size:31px 43px,53px 37px,71px 61px;background-position:calc(var(--px)*.3px + 7px) calc(var(--py)*.3px),calc(var(--px)*-.2px + 19px) calc(var(--py)*.25px + 11px),calc(var(--px)*.12px + 3px) calc(var(--py)*-.18px + 29px);mix-blend-mode:color-dodge;opacity:calc(var(--glare)*(.15 + var(--hyp)*.45));-webkit-mask-image:radial-gradient(farthest-corner circle at calc(var(--px)*1%) calc(var(--py)*1%),#000 0%,transparent 48%);mask-image:radial-gradient(farthest-corner circle at calc(var(--px)*1%) calc(var(--py)*1%),#000 0%,transparent 48%)}
${D} .holo-glare{background:radial-gradient(farthest-corner circle at calc(var(--px)*1%) calc(var(--py)*1%),rgba(255,255,255,.6) 0%,rgba(255,255,255,.14) 26%,rgba(0,0,0,.3) 90%);mix-blend-mode:overlay;opacity:calc(var(--glare)*.55)}
${D} .holo-face.back{--pink:#ff4fa3;--cyan:#5ee7ff;--silver:#d7dde6;transform:rotateY(180deg);background:radial-gradient(120% 70% at 50% 0%,rgba(255,79,163,.13),transparent 60%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='17.32' height='30' viewBox='0 0 17.32 30'%3E%3Cpath d='M8.66 0L17.32 5V15L8.66 20L0 15V5Z' fill='none' stroke='%23ffffff' stroke-opacity='0.055' stroke-width='0.6'/%3E%3C/svg%3E") 0 0/17.32px 30px,url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='17.32' height='30' viewBox='0 0 17.32 30'%3E%3Cpath d='M8.66 0L17.32 5V15L8.66 20L0 15V5Z' fill='none' stroke='%23ffffff' stroke-opacity='0.055' stroke-width='0.6'/%3E%3C/svg%3E") 8.66px 15px/17.32px 30px,repeating-linear-gradient(90deg,rgba(255,255,255,.022) 0 1px,transparent 1px 3px),linear-gradient(165deg,#22222c 0%,#131319 40%,#0b0b10 75%,#050507 100%)}
${D} .holo-face.back::before{background:conic-gradient(from calc(var(--ry)*9deg + var(--rx)*5deg + 30deg),var(--silver),var(--pink),var(--cyan),#fff,var(--silver))}
${D} .back .hc-mana b{color:#2a0a1c}${D} .back .hc-knob{background:linear-gradient(180deg,#2e2e3a 0%,#17171e 55%,#0b0b10 100%)}${D} .back .hc-knob::after{background:rgba(255,79,163,.9)}
${D} .back .hc-name{border-left-color:var(--pink);background:linear-gradient(90deg,rgba(5,5,7,.92),rgba(26,24,34,.8))}${D} .back .hc-name span{color:var(--pink)}
${D} .hc-poles{position:relative;z-index:4;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:1.8cqw;font:700 2.5cqw "Space Grotesk",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--silver)}
${D} .hc-poles i{position:relative;overflow:hidden;height:1.7cqw;border-radius:1cqw;background:rgba(199,204,214,.18);box-shadow:0 0 2.6cqw rgba(255,79,163,.5)}
${D} .back .hc-gem{color:#ffd1e8;background:radial-gradient(circle at 35% 30%,#3a3446,#0e0d14 70%)}${D} .back .hc-gem::before{background:conic-gradient(from calc(var(--ry)*12deg),var(--silver),var(--pink),var(--cyan),var(--silver))}
${D} .back .hc-gem svg{filter:drop-shadow(0 0 1.2cqw rgba(255,79,163,.6))}${D} .back .hc-rarity{background:linear-gradient(135deg,#fff,#c7ccd6 55%,#6b7280);box-shadow:0 0 1.6cqw rgba(255,79,163,.7)}
${D} .back .holo-shine{background-image:repeating-linear-gradient(-24deg,transparent 0%,rgba(215,221,230,.5) 2.4%,rgba(255,79,163,.5) 4.6%,rgba(94,231,255,.5) 6.8%,rgba(255,255,255,.4) 9%,transparent 11.4%),repeating-linear-gradient(112deg,transparent 0 2.6%,rgba(255,255,255,.16) 3.4%,transparent 4.2%)}
${D} .back .hc-art-shine{background-image:repeating-linear-gradient(-24deg,transparent 0%,rgba(215,221,230,.45) 2.4%,rgba(255,79,163,.42) 4.6%,rgba(94,231,255,.42) 6.8%,rgba(255,255,255,.35) 9%,transparent 11.4%)}
${D} .back .holo-sparkle{background-image:radial-gradient(circle,rgba(255,255,255,.95) 0 .6px,transparent 1.2px),radial-gradient(circle,rgba(255,140,200,.85) 0 .5px,transparent 1px),radial-gradient(circle,rgba(170,240,255,.85) 0 .45px,transparent .95px)}
${D} .back .hc-mana.wings{filter:drop-shadow(0 1cqw 1.6cqw rgba(0,0,0,.6)) drop-shadow(0 0 1.2cqw rgba(255,79,163,.35))}
${D} .hc-wings{position:absolute;inset:24% 18%;background:linear-gradient(180deg,#2a0a1c,#5a1440);filter:drop-shadow(0 1px 0 rgba(255,255,255,.55));-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;-webkit-mask-size:contain;mask-size:contain}
${D} .back .hc-edition.gem{width:8cqw;height:5cqw;border-radius:0;box-shadow:none;filter:drop-shadow(0 0 1.6cqw rgba(127,245,227,.35)) drop-shadow(0 0 1.2cqw rgba(255,176,32,.3))}
${D} .hc-links{position:absolute;right:6.6cqw;top:21cqw;z-index:4;display:flex;flex-direction:column;gap:2.3cqw}
${D} .hc-link{width:7.6cqw;height:7.6cqw;display:grid;place-items:center;border-radius:50%;color:#ffd1e8;background:radial-gradient(circle at 35% 30%,#3a3446,#0e0d14 70%);box-shadow:inset 0 0 0 1px rgba(215,221,230,.5),0 .6cqw 1.4cqw rgba(0,0,0,.5);transition:transform .15s,box-shadow .15s,color .15s}
${D} .hc-link svg{width:4cqw;height:4cqw}${D} .hc-link:hover,${D} .hc-link:focus-visible{transform:translateX(-.5cqw) scale(1.14);color:#fff;box-shadow:inset 0 0 0 1px var(--pink),0 0 2.6cqw rgba(255,79,163,.75);outline:0}
${D} .holo-card[data-still]{transform:none}${D} .holo-card[data-still] .holo-face.back{transform:none}${D} .holo-card[data-still][data-side=front] .holo-face.back,${D} .holo-card[data-still][data-side=back] .holo-face.front{visibility:hidden}
@media (max-width:599.98px){${D} .holo-wrap{--card-w:min(80vw,calc((100dvh - 140px)*63/88))}}@media (prefers-reduced-motion:reduce){${D}[open]{animation:none}}`;

// ---------------------------------------------------------------- the dialog (CardDialog.tsx)
const FLY_MS = 650, EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)', KEYS = ['rx', 'ry', 'px', 'py', 'glare', 'turn'], REST = { rx: 0, ry: 0, px: 50, py: 50, glare: 0 };
const SPRING = { rx: [170, 26], ry: [170, 26], px: [170, 26], py: [170, 26], glare: [170, 26], turn: [120, 17] };   // the turn swings a little past and settles
const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
let openNow = null;

/** a portrait that plays clip after clip while its side shows (IdlePortrait, variant card); with reduced motion it stays the poster */
export function portrait(v, still) { const set = IDLE[v.dataset.who]; let on = false, last = null, fails = 0;
  const play = () => v.play().catch(() => { if (!v.error) stop(); });   // a load error is handled by onerror below
  // D98: a clip that cannot load (server restarted, GPU memory full, broken file) leaves an empty frame, not the poster;
  // so take another clip, and after three failures in a row go back to the poster
  v.onerror = () => { if (!on) return; if (++fails >= 3) return stop(); let n = last; for (let i = 0; i < 8 && n === last; i++) n = pickClip(set, last); if (n === last) return stop(); last = n; v.src = IDLE_DIR + n + '.webm'; play(); };
  v.onplaying = () => { fails = 0; };
  const next = () => { const n = pickClip(set, last); if (n === last) { v.currentTime = 0; } else { last = n; v.src = IDLE_DIR + n + '.webm'; } play(); };
  const stop = () => { on = false; if (v.getAttribute('src')) { v.pause(); v.removeAttribute('src'); v.load(); last = null; } };   // round 12 review F9: no clip left, so the next start sets one again
  v.onended = () => { if (on) next(); };
  return { set(a) { if (a && !on && !still && document.visibilityState !== 'hidden') { on = true; next(); } else if (!a && on) stop(); }, stop, get on() { return on; }, get clip() { return last; } }; }

/** opens the card; ctx: { origin (her avatar button), ED, NT }. Returns the dialog (for tests).
 * fork (D144): ctx.one = { label, html, css } opens a card with one face (Sirio's): same flight, tilt and light, it never turns. */
export function open({ origin, ED, NT, one }) {
  if (openNow) return openNow;
  if (!document.getElementById('holoCss')) { const st = document.createElement('style'); st.id = 'holoCss'; st.textContent = CSS; document.head.appendChild(st); }
  if (one && one.css && !document.getElementById(one.css.id)) { const st = document.createElement('style'); st.id = one.css.id; st.textContent = one.css.text; document.head.appendChild(st); }
  const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), v = one ? null : sceneValues(readScene(ED, NT));
  const dlg = document.createElement('dialog'); dlg.className = 'holo-dialog'; dlg.setAttribute('aria-label', one ? one.label : 'Lucia SI collector card'); dlg.dataset.escOwn = '';   // Esc is the dialog's (windows-ui.js leaves it alone)
  dlg.innerHTML = `<div class="holo-wrap"><div class="holo-fly"><div class="holo-stage"><div class="holo-card" data-side="front"${still ? ' data-still=""' : ''}>${one ? one.html : front(v) + back()}</div></div></div><button type="button" class="holo-close">${svg('x', 14)}Close</button></div>`;
  document.body.appendChild(dlg); openNow = dlg;
  const q = (s) => dlg.querySelector(s), wrap = q('.holo-wrap'), fly = q('.holo-fly'), stage = q('.holo-stage'), card = q('.holo-card'), closeB = q('.holo-close'), faces = [q('.front'), q('.back')].filter(Boolean);
  const pics = [...dlg.querySelectorAll('video')].map((x) => portrait(x, still)), openedAt = performance.now();
  // springs for tilt, pointer, glare and the turn: CSS variables each frame, the loop stops when every spring rests
  const sp = Object.fromEntries(KEYS.map((k) => [k, { value: k === 'px' || k === 'py' ? 50 : 0, velocity: 0 }])), target = { ...REST, turn: 0 }; let frame = 0, lastT = 0;
  const tick = (now) => { const dt = (now - lastT) / 1000; lastT = now; let resting = true;
    for (const k of KEYS) { sp[k] = springStep(sp[k], target[k], dt, ...SPRING[k]); if (!atRest(sp[k], target[k])) resting = false; }
    const set = (k, x) => card.style.setProperty('--' + k, x); set('rx', sp.rx.value.toFixed(3)); set('ry', sp.ry.value.toFixed(3)); set('px', sp.px.value.toFixed(2)); set('py', sp.py.value.toFixed(2));
    set('hyp', Math.min(1, Math.hypot(sp.px.value - 50, sp.py.value - 50) / 50).toFixed(3)); set('glare', Math.max(0, sp.glare.value).toFixed(3)); set('turn', sp.turn.value.toFixed(2));
    frame = resting ? 0 : requestAnimationFrame(tick); };
  const aim = (n) => { Object.assign(target, n); if (!frame) { lastT = performance.now(); frame = requestAnimationFrame(tick); } };
  let flip = opening(performance.now(), still ? 0 : FLY_MS), swipe = null, anim = null, done = false, closing_ = false, downOnBackdrop = false;
  const showSide = () => { const b = flip.back; card.dataset.side = b ? 'back' : 'front'; if (faces[+!b] && faces[+!b].contains(document.activeElement)) closeB.focus(); faces.forEach((f, i) => { f.inert = i !== +b; /* fork (D122): Vio's links only on her side; focus never stays on the hidden one */ if (i === +b) f.removeAttribute('aria-hidden'); else f.setAttribute('aria-hidden', 'true'); }); pics.forEach((p, i) => p.set(i === +b && !closing_)); };
  const apply = (nx) => { if (nx === flip) return; if (nx.turns !== flip.turns && !still) aim({ turn: nx.turns * 180 }); flip = nx; showSide(); };
  const turnTo = (side) => { if (!one) apply(turn(flip, side, performance.now())); };   // D144: a one-face card never turns
  const frames = () => { const f = flipFrom(rectOf(origin), rectOf(fly)); return [{ transform: `translate(${f.dx}px, ${f.dy}px) scale(${f.scale}) rotateY(90deg)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }]; };
  const finish = () => { if (done) return; done = true; cancelAnimationFrame(frame); pics.forEach((p) => p.stop()); document.removeEventListener('visibilitychange', onVis); if (dlg.open) dlg.close(); dlg.remove(); openNow = null; try { origin.focus(); } catch (e) {} };
  // Esc, backdrop and Close fly the card back into the avatar; Esc during the fly-in reverses it from where it is
  const close = () => { if (done || closing_) return; closing_ = true; if (still || !origin.isConnected) return finish();
    const fromBack = flip.back; apply(closing(flip)); pics.forEach((p) => p.set(false));
    let a = anim; if (a && a.playState === 'running') a.reverse(); else { a = fly.animate(frames().reverse(), { duration: fromBack ? 620 : 480, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'both' }); anim = a; }
    a.onfinish = finish; };
  const onVis = () => { if (document.visibilityState === 'hidden') pics.forEach((p) => p.stop()); else showSide(); };
  document.addEventListener('visibilitychange', onVis);
  const tilt = (e) => { if (still) return; const t = pointerToTilt(e.clientX, e.clientY, rectOf(stage)); aim({ ...t, glare: 1 }); };
  const rest = () => aim({ ...REST });
  stage.onpointerenter = () => apply(enter(flip)); stage.onpointermove = tilt;
  stage.onpointerdown = (e) => { tilt(e); swipe = e.target.closest && e.target.closest('.hc-link') ? null /* fork (D122): a link opens, the card stays */ : { x: e.clientX, y: e.clientY }; };
  // a click turns the card to Vio and back; touch and pen also turn on a sideways swipe; the mouse leaving sideways turns it too
  stage.onpointerup = (e) => { const s = swipe; swipe = null; if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (tapped(dx, dy)) return turnTo('right'); if (e.pointerType === 'mouse') return; rest(); const side = swipeSide(dx, dy); if (side) turnTo(side); };
  stage.onpointerleave = (e) => { rest(); if (e.pointerType === 'mouse' && !one) apply(exit(flip, exitSide(e.clientX, e.clientY, rectOf(stage)), performance.now())); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.addEventListener('close', () => { if (!dlg.open) finish(); });
  dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg || e.target === wrap; });
  dlg.addEventListener('click', (e) => { if (downOnBackdrop && (e.target === dlg || e.target === wrap) && settled(openedAt, performance.now())) close(); });
  dlg.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turnTo(e.key === 'ArrowRight' ? 'right' : 'left'); } });   // the editor's shortcuts stay out
  closeB.onclick = close;
  dlg.showModal(); closeB.focus(); showSide();
  if (!still) anim = fly.animate(frames(), { duration: FLY_MS, easing: EASE_OUT, fill: 'both' });
  dlg.holo = { close, values: v, state: () => ({ back: flip.back, turns: flip.turns, still, clips: pics.map((p) => p.clip), playing: pics.map((p) => p.on) }) };
  return dlg; }
