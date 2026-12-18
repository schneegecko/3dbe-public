// Partner links of this fork in one place (fork file, D138). Settings, the welcome screen and the docs read them here; README.md
// carries the same addresses by hand. An affiliate link is always shown with the word "Affiliate link" next to it (affHTML):
// who signs up through it supports the work on 3DBE and pays nothing extra. Links the editor needs to work (key pages, sign-in
// pages, the credit in the page foot) are not affiliate links and stay as they are.
// A provider without an entry in AFF gets no line. SUPPORT.url empty = the "Support 3DBE" card in About is not shown.
// D156 (Masterprompt 4): the public edition carries every provider again, so all partner links live here, in one list.
// OpenArt gets a line once Christian has its link. addAff() stays for a plugin that brings providers of its own.
export const AFF = {
  tein: { label: 'Tein', url: 'https://tein.ai/r/ukmp9bwe' },
  higgsfield: { label: 'Higgsfield', url: 'https://higgsfield.ai/?fpr=christian-d53bf8' },
  topview: { label: 'Topview', url: 'https://www.topview.ai/refer/d69318d69097' },
  magnific: { label: 'Magnific', url: 'https://referral.magnific.com/mzZHm8G' },
};
export const AFF_NOTE = 'Signing up through it supports the work on 3DBE, at no extra cost to you.';
/** a plugin's partner links: { id: { label, url } }, https only; an id the core already has stays the core's */
export function addAff(map) { for (const [id, a] of Object.entries(map || {})) if (/^[a-z][a-z0-9-]{1,30}$/.test(id) && !AFF[id] && a && /^https:\/\//.test(String(a.url))) AFF[id] = { label: String(a.label || id), url: String(a.url) }; }
export const SUPPORT = { label: 'Ko-fi', url: 'https://ko-fi.com/schneegecko' };
// D156: the walkthrough on YouTube (README links the same video by hand)
export const VIDEO = { label: 'Watch the 3DBE walkthrough on YouTube', url: 'https://youtu.be/FXjqFfzw9Yo' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CSS = '.aff-k{display:inline-block;margin:0 2px;padding:0 6px;border:1px solid var(--t-line-strong,#8b8d96);border-radius:3px;color:var(--t-muted,#b4b6be);font:600 10.5px/1.5 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;vertical-align:1px}';
const css = () => { if (typeof document === 'undefined' || document.getElementById('affCss')) return; const s = document.createElement('style'); s.id = 'affCss'; s.textContent = CSS; document.head.appendChild(s); };
/** the marked link alone: <a>text</a> + the tag "Affiliate link"; '' for a provider without one */
export function affLink(id, text) { const a = AFF[id]; if (!a) return ''; css();
  return `<a href="${esc(a.url)}" target="_blank" rel="noopener sponsored" data-aff="${esc(id)}" title="Affiliate link. ${esc(AFF_NOTE)}">${esc(text || 'Sign up for ' + a.label)}</a> <span class="aff-k">Affiliate link</span>`; }
/** one paragraph for a provider's box: the question, the marked link, the note; '' for a provider without one */
export function affHTML(id) { const a = AFF[id]; return a ? `<p class="aff" data-aff-line="${esc(id)}">No ${esc(a.label)} account yet? ${affLink(id)} ${esc(AFF_NOTE)}</p>` : ''; }
export { esc };
