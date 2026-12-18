// fork (D128, D156): who makes 3DBE, shown in Settings, About. Loads only when Settings opens. Facts and contacts are Christian's
// (22.11.2026, 18.12.2026); change them here, in WHO, and nowhere else. The partner links, Ko-fi and the walkthrough video
// come from links.js. Order of the page = Christian's goals: work for clients, support, reach.
import { AFF, AFF_NOTE, SUPPORT, VIDEO, affLink } from './links.js';   // fork (D138, D156)
const WHO = {
  name: 'Chris Bedford', mail: 'violetta.lucia.marini.biz@gmail.com', subject: '3DBE: project request',
  // fork (D144): his Instagram picture; a click opens his Instagram page (no card)
  pic: new URL('./brand/chris-bedford-224.jpg', import.meta.url).href, ig: 'https://www.instagram.com/chrisbedford.sleep/',
  lead: 'I make films with AI and build the tools for it. 3DBE is one of them.',
  work: [
    ['clap', 'AI video and spots for clients', 'Ads, product films and short spots, made with AI from brief to final cut.'],
    ['cube', 'Previs with 3DBE', 'Camera and blocking planned shot by shot in this editor before a single credit is spent.'],
    ['note', 'Music videos', 'Story and performance videos for songs, like the ones for the virtual artist Vio Lucia.']],
  // D156: one work sample (picture from brand/, link to the video); null = no sample shown. Christian, 18.12.2026: the walkthrough
  sample: { title: 'Work sample: the 3DBE walkthrough', url: 'https://youtu.be/FXjqFfzw9Yo', pic: new URL('./brand/walkthrough-720.jpg', import.meta.url).href },
  links: [
    ['ig', 'Chris Bedford', '@chrisbedford.sleep', 'https://www.instagram.com/chrisbedford.sleep/'],
    ['ig', 'Vio Lucia', '@violetta.lucia.marini', 'https://www.instagram.com/violetta.lucia.marini/'],
    ['web', 'Vio Lucia', 'vio-lucia.de', 'https://vio-lucia.de/'],
    ['yt', 'YouTube', '@violuciamarini', 'https://www.youtube.com/@violuciamarini'],   // D156: Christian, 18.12.2026
    ['ig', 'lucia.labs', '@lucia.labs', 'https://www.instagram.com/lucia.labs/']],
  flow: ['Idea', 'Blockout', 'AI video', 'Finished film'], here: 1 };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const svg = (d, o = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${o}>${d}</svg>`;
const IC = {
  note: svg('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  clap: svg('<path d="M3 10h18v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 10l1.2-4.2 16.4-2.6.6 3.6z"/><path d="M8 5.2l2.6 4.3M13 4.4l2.6 4.3"/>'),
  tool: svg('<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L3 18l3 3 6.5-6.5a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
  cube: svg('<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><path d="M4 7.4l8 4.6 8-4.6M12 12v9.2"/>'),
  play: svg('<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>', ' width="16" height="16"'),
  yt: svg('<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.2l5 2.8-5 2.8z" fill="currentColor"/>', ' width="16" height="16"'),
  ig: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>', ' width="16" height="16"'),
  web: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 2.6 14.6 0 17M12 3.5c-2.6 2.4-2.6 14.6 0 17"/>', ' width="16" height="16"'),
  mail: svg('<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>', ' width="16" height="16"') };

const CSS = `
#tnSetPanel .ab { margin: 0 0 14px; padding: 16px; border: 1px solid var(--t-line, #38393f); border-radius: 10px; background: linear-gradient(135deg, color-mix(in srgb, var(--t-primary, #ff9a3c) 12%, transparent), transparent 55%), var(--t-well, #18191c); }
#tnSetPanel .ab-hero { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 14px; align-items: center; }
#tnSetPanel .ab a.ab-mark { display: block; width: 56px; height: 56px; min-height: 0; padding: 0; border-radius: 50%; border: 2px solid var(--t-primary, #ff9a3c); overflow: hidden; background: var(--t-well, #18191c); transition: transform .15s, box-shadow .15s; }
#tnSetPanel .ab a.ab-mark img { display: block; width: 100%; height: 100%; object-fit: cover; }
#tnSetPanel .ab a.ab-mark:hover { transform: scale(1.06); box-shadow: 0 0 0 3px color-mix(in srgb, var(--t-primary, #ff9a3c) 35%, transparent); }
#tnSetPanel .ab-k { margin: 0; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: var(--t-muted, #b4b6be); }
#tnSetPanel .ab h4.ab-n { margin: 1px 0 4px; padding: 0; border: 0; background: none; font: 700 21px/1.15 'Space Grotesk', system-ui, sans-serif; color: var(--t-ink, #ececee); text-transform: none; letter-spacing: 0; }
#tnSetPanel .ab-l { margin: 0; max-width: 62ch; line-height: 1.45; color: var(--t-ink-2, var(--t-ink, #ececee)); }
#tnSetPanel .ab-flow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 16px 0 12px; padding: 0; list-style: none; }
#tnSetPanel .ab-flow li { display: inline-flex; align-items: center; gap: 8px; color: var(--t-muted, #b4b6be); font-weight: 600; }
#tnSetPanel .ab-flow li + li::before { content: ''; width: 22px; height: 1px; background: var(--t-line-strong, #55565e); }
#tnSetPanel .ab-flow span { padding: 4px 10px; border: 1px solid var(--t-line, #38393f); border-radius: 999px; }
#tnSetPanel .ab-flow .here span { border-color: var(--t-primary, #ff9a3c); color: var(--t-ink, #ececee); }
#tnSetPanel .ab-flow .here small { font-weight: 500; font-size: 11px; color: var(--t-muted, #b4b6be); }
#tnSetPanel .ab-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
#tnSetPanel .ab-c { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 10px; padding: 10px 12px; border: 1px solid var(--t-line, #38393f); border-radius: 8px; background: var(--t-panel, #1f2024); }
#tnSetPanel .ab-c i { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; color: var(--t-primary, #ff9a3c); background: color-mix(in srgb, var(--t-primary, #ff9a3c) 14%, transparent); }
#tnSetPanel .ab-c b { display: block; font-weight: 600; color: var(--t-ink, #ececee); }
#tnSetPanel .ab-c p { margin: 2px 0 0; line-height: 1.4; color: var(--t-muted, #b4b6be); }
#tnSetPanel .ab-cta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 14px 0 10px; padding: 12px 0 0; border-top: 1px solid var(--t-line, #38393f); }
#tnSetPanel .ab-cta b { font: 600 15px 'Space Grotesk', system-ui, sans-serif; color: var(--t-ink, #ececee); margin-right: auto; }
#tnSetPanel .ab a { display: inline-flex; align-items: center; gap: 7px; min-height: 30px; padding: 0 11px; border: 1px solid var(--t-line-strong, #55565e); border-radius: 999px; color: var(--t-ink, #ececee); text-decoration: none; }
#tnSetPanel .ab a:hover { border-color: var(--t-primary, #ff9a3c); }
#tnSetPanel .ab a:focus-visible { outline: 2px solid var(--t-focus, #7aa2ff); outline-offset: 2px; }
#tnSetPanel .ab a.ab-mail { border-color: var(--t-primary, #ff9a3c); background: var(--t-primary, #ff9a3c); color: var(--t-primary-ink, #1a1206); font-weight: 600; }
#tnSetPanel .ab a small { color: var(--t-muted, #b4b6be); font-size: 12px; }
#tnSetPanel .ab-links { display: flex; flex-wrap: wrap; gap: 6px; }
#tnSetPanel .ab-ok { color: var(--t-muted, #b4b6be); min-width: 52px; }
#tnSetPanel .ab-hero { grid-template-columns: 56px minmax(0, 1fr) auto; }
#tnSetPanel .ab a.ab-hire { align-self: start; min-height: 36px; padding: 0 16px; font-size: 15px; }
#tnSetPanel .ab h5.ab-h { margin: 18px 0 8px; padding: 0; border: 0; background: none; font: 600 11px/1.3 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--t-muted, #b4b6be); }
#tnSetPanel .ab a.ab-sample { display: block; width: min(100%, 360px); min-height: 0; margin: 10px 0 0; padding: 0; border-radius: 8px; overflow: hidden; }
#tnSetPanel .ab a.ab-sample img { display: block; width: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
#tnSetPanel .ab a.ab-sample span { display: flex; align-items: center; gap: 6px; padding: 7px 10px; color: var(--t-ink, #ececee); font-weight: 600; }
#tnSetPanel .ab-aff p { margin: 10px 0 6px; color: var(--t-muted, #b4b6be); }
#tnSetPanel .ab-aff ul { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0; padding: 0; list-style: none; }
#tnSetPanel .ab-aff li { display: inline-flex; align-items: center; gap: 4px; }
#tnSetPanel .ab-aff li a { min-height: 26px; }
#tnSetPanel .ab-vid { margin: 10px 0 0; }`;

const ext = (u) => `href="${esc(u)}" target="_blank" rel="noopener noreferrer"`;
const hire = () => 'mailto:' + WHO.mail + '?subject=' + encodeURIComponent(WHO.subject);

export function html() {
  const s = WHO.sample, aff = Object.keys(AFF);
  return `<section class="ab" aria-label="About ${esc(WHO.name)}">
    <div class="ab-hero"><a class="ab-mark" ${ext(WHO.ig)} title="${esc(WHO.name)} on Instagram"><img src="${esc(WHO.pic)}" alt="${esc(WHO.name)}" draggable="false"></a><div><p class="ab-k">3DBE is made by</p><h4 class="ab-n">${esc(WHO.name)}</h4><p class="ab-l">${esc(WHO.lead)}</p></div><a class="ab-mail ab-hire" id="abHire" href="${esc(hire())}" title="Opens a mail to ${esc(WHO.mail)}">${IC.mail}Hire me</a></div>
    <ol class="ab-flow" aria-label="Where this editor sits on the way to a film">${WHO.flow.map((f, i) => `<li${i === WHO.here ? ' class="here"' : ''}><span>${esc(f)}</span>${i === WHO.here ? '<small>this editor</small>' : ''}</li>`).join('')}</ol>
    <h5 class="ab-h">Work with me</h5>
    <div class="ab-grid">${WHO.work.map(([ic, t, p]) => `<div class="ab-c"><i>${IC[ic]}</i><div><b>${esc(t)}</b><p>${esc(p)}</p></div></div>`).join('')}</div>
    ${s ? `<a class="ab-sample" id="abSample" ${ext(s.url)} title="Opens ${esc(s.url)} in a new tab"><img src="${esc(s.pic)}" alt="" draggable="false"><span>${IC.play}${esc(s.title)}</span></a>` : ''}
    <div class="ab-cta"><b>A project in mind? Write to me.</b><a class="ab-mail" id="abMail" href="${esc(hire())}">${IC.mail}${esc(WHO.mail)}</a><button type="button" id="abCopy">Copy address</button><span class="ab-ok" id="abOk" role="status"></span></div>
    <h5 class="ab-h">Support 3DBE</h5>
    ${SUPPORT.url ? `<div class="ab-cta" id="abSup"><b>3DBE is free. If it saves you time, you can support the work.</b><a class="ab-mail" ${ext(SUPPORT.url)}>Support on ${esc(SUPPORT.label)}</a></div>` : ''}
    ${aff.length ? `<div class="ab-aff" id="abAff"><p>Or sign up for a video platform through one of these links. ${esc(AFF_NOTE)}</p><ul>${aff.map((id) => `<li>${affLink(id, AFF[id].label)}</li>`).join('')}</ul></div>` : ''}
    ${VIDEO.url ? `<p class="ab-vid"><a id="abVid" ${ext(VIDEO.url)}>${IC.play}${esc(VIDEO.label)}</a></p>` : ''}
    <h5 class="ab-h">Follow</h5>
    <div class="ab-links">${WHO.links.map(([ic, t, h, u]) => `<a ${ext(u)} title="Opens ${esc(u)} in a new tab">${IC[ic]}${esc(t)} <small>${esc(h)}</small></a>`).join('')}</div>
  </section>`;
}

export function mount(el) {
  if (!document.getElementById('abCss')) { const s = document.createElement('style'); s.id = 'abCss'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = html();
  el.querySelector('#abCopy').onclick = async () => { const ok = el.querySelector('#abOk'); try { await navigator.clipboard.writeText(WHO.mail); ok.textContent = 'Copied'; } catch (e) { ok.textContent = 'Select and copy it'; } setTimeout(() => { ok.textContent = ''; }, 2500); };
}
export const about = WHO;
