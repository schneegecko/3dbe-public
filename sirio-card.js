// fork (D144): Sirio's collector card. 3DBE is based on his Seedance 3D Blockout Editor (Apache-2.0); the card opens from his
// picture in Settings, Video platforms, Tein box. One face only: it flies out, tilts and glares like Lucia's card
// (lucia-card.js, open({ one })), but never turns. His socials sit on the face, where Vio's sit on her side.
// Stats: public profiles, read on 23.11.2026 (YouTube about page, skool.com/publicai, github.com/sirioberati, Forbes event
// page). Change them here and in STATS_AS_OF, nowhere else.
import { open as openCard } from './lucia-card.js?v=6';
const ROOT = new URL('./', import.meta.url).href;
export const STATS_AS_OF = '23 Nov 2026';
export const SIRIO = {
  name: 'Sirio Berati', role: 'AI creator · Founder of Enhancor AI', img: ROOT + 'brand/sirio-512.jpg',
  note: 'Original author of the Seedance 3D Blockout Editor',
  stats: [['YouTube', '156K', 'subscribers on @SirioBerati'], ['Views', '4.5M', 'YouTube views in total'], ['Skool', '8.5K', 'members in his free community PublicAI'], ['GitHub', '1.7K', 'stars on his Genjutsu workflow']],
  abilities: [['Blockout', 'box', 'wrote the Seedance 3D Blockout Editor, the base of 3DBE'], ['Genjutsu', 'spark', 'Genjutsu workflow, 1.7K stars on GitHub'], ['137 moves', 'camera', 'Seedance 2.5 camera control: 137 filmmaking camera moves'], ['Forbes U30', 'star', 'speaker at the Forbes Under 30 Summit 2025']],
  quote: ['Dear Higgsfield, I reverse engineered you in 12 hours', '795K views, his biggest video'],
  links: [['Instagram', 'lens', 'https://www.instagram.com/heysirio/'], ['YouTube', 'play', 'https://www.youtube.com/@SirioBerati'], ['Skool', 'people', 'https://www.skool.com/publicai'],
    ['GitHub', 'code', 'https://github.com/sirioberati'], ['Enhancor AI', 'bolt', 'https://enhancor.ai/'], ['sirioberati.com', 'globe', 'https://sirioberati.com/']],
};
const IC = { x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  camera: '<path d="M14 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m16 10 5-3v10l-5-3"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  lens: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>', play: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  people: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14.5 20a4.5 4.5 0 0 1 7-3.6"/>', code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 2.6 2.8 15.4 0 18M12 3c-2.8 2.6-2.8 15.4 0 18"/>' };
const svg = (k, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="hc-mana-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff6c8"/><stop offset="50%" stop-color="#f5c518"/><stop offset="100%" stop-color="#7a5a00"/></linearGradient></defs><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" fill="url(#hc-mana-gold)" stroke="#fff3b0" stroke-opacity=".75" stroke-width="3"/><polygon points="50,14 83,33 83,67 50,86 17,67 17,33" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></svg>`;

/** the face; pure, so the test reads it without a page */
export function face(s = SIRIO) {
  return `<div class="holo-face front sirio"><div class="hc-art" role="img" aria-label="${esc(s.name)}"><img src="${esc(s.img)}" alt="" draggable="false"><div class="hc-art-shine" aria-hidden="true"></div></div>
<img class="hc-edition orb" src="${ROOT}brand/3dbe-orb.svg" alt="" title="3DBE is built on his editor" draggable="false">
<div class="hc-mana" title="The original: 3DBE is based on his editor">${hex}<b>OG</b></div>
<div class="hc-rail">${s.stats.map(([k, v, tip]) => `<div class="hc-knob" title="${esc(`${k} ${v}: ${tip}`)}"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>
<nav class="hc-links" aria-label="${esc(s.name)} elsewhere">${s.links.map(([k, ic, u]) => `<a class="hc-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(k)}" aria-label="${esc(s.name)} · ${esc(k)}">${svg(ic)}</a>`).join('')}</nav>
<div class="hc-name"><h2>${esc(s.name)}</h2><span>${esc(s.role)}</span></div>
<p class="hc-note">${esc(s.note)}</p>
<div class="hc-abilities">${s.abilities.map(([k, ic, tip]) => `<div class="hc-ability" title="${esc(k + ': ' + tip)}"><span class="hc-gem">${svg(ic)}</span><span class="hc-ability-name">${esc(k)}</span></div>`).join('')}</div>
<p class="hc-quote">“${esc(s.quote[0])}”<small>${esc(s.quote[1])}</small></p>
<div class="hc-set"><span class="hc-rarity" aria-hidden="true"></span>Origin · No. 000 · Founder's Edition · stats ${esc(STATS_AS_OF)}</div>
<div class="holo-shine" aria-hidden="true"></div><div class="holo-sparkle" aria-hidden="true"></div><div class="holo-glare" aria-hidden="true"></div></div>`;
}
// his colour is the yellow of his portrait; everything else is Lucia's card
const D = '.holo-dialog .sirio';
export const CSS = `${D}{--teal:#f5c518;--orange:#ff9f1a;--magenta:#ffe680;background:radial-gradient(120% 70% at 50% 0%,rgba(245,197,24,.14),transparent 60%),repeating-linear-gradient(90deg,rgba(255,255,255,.02) 0 1px,transparent 1px 3px),linear-gradient(165deg,#25231a 0%,#16150f 40%,#0d0c08 75%,#060604 100%)}
${D} .hc-art{background:#f5c518}${D} .hc-mana b{color:#2a1f00}${D} .hc-knob{background:linear-gradient(180deg,#3a3420 0%,#1c1a10 55%,#0d0c08 100%)}${D} .hc-knob::after{background:rgba(245,197,24,.9)}
${D} .hc-name{border-left-color:#f5c518;background:linear-gradient(90deg,rgba(6,6,4,.92),rgba(34,31,20,.8))}${D} .hc-name span{color:#f5c518;font-size:2.4cqw;letter-spacing:.05em}
${D} .hc-edition.orb{width:7cqw;height:7cqw;border-radius:50%;box-shadow:0 0 0 .5cqw #16150f,0 0 3cqw rgba(245,197,24,.45)}
${D} .hc-gem{color:#ffe680;background:radial-gradient(circle at 35% 30%,#4a4128,#100e08 70%)}${D} .hc-gem svg{filter:drop-shadow(0 0 1.2cqw rgba(245,197,24,.55))}
${D} .hc-link{color:#ffe680;background:radial-gradient(circle at 35% 30%,#4a4128,#100e08 70%);box-shadow:inset 0 0 0 1px rgba(255,230,128,.5),0 .6cqw 1.4cqw rgba(0,0,0,.5)}
${D} .hc-link:hover,${D} .hc-link:focus-visible{color:#fff;box-shadow:inset 0 0 0 1px #f5c518,0 0 2.6cqw rgba(245,197,24,.75)}
${D} .hc-links{gap:1.6cqw}${D} .hc-quote small{display:block;margin-top:.6cqw;font-size:2.2cqw;font-style:normal;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,230,128,.7)}
${D} .hc-rarity{background:linear-gradient(135deg,#fff6c8,#f5c518 55%,#7a5a00);box-shadow:0 0 1.6cqw rgba(245,197,24,.7)}`;

/** opens the card out of the picture that was clicked; returns the dialog */
export function open(origin) { return openCard({ origin, one: { label: 'Sirio collector card', html: face(), css: { id: 'sirioCss', text: CSS } } }); }
