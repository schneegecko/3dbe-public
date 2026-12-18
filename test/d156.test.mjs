// D156 (Masterprompt 4, Teil 2): the About page puts Christian's goals in order: work for clients, support, reach.
// "Hire me" sits at the top, every partner link of links.js is listed and marked, the walkthrough is linked, lucia.labs is
// a link and no longer a card. Nothing is loaded from the net. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './helpers.mjs';
import { AFF, AFF_NOTE, VIDEO } from '../links.js';

test('D156 About: Hire me first, then the work, support with every partner link, then the links to follow', async () => {
  const m = await import(pathToFileURL(path.join(ROOT, 'about-ui.js')).href), h = m.html();
  const at = (re) => { const x = h.search(re); assert.ok(x >= 0, String(re)); return x; };
  const hire = at(/<a class="ab-mail ab-hire" id="abHire" href="mailto:[^"?]+\?subject=3DBE%3A%20project%20request"/);
  const work = at(/>Work with me</), sup = at(/>Support 3DBE</), follow = at(/>Follow</);
  assert.ok(hire < work && work < sup && sup < follow, 'the order of Christian\'s goals');
  assert.deepEqual(m.about.work.map((w) => w[1]), ['AI video and spots for clients', 'Previs with 3DBE', 'Music videos']);
  const box = h.slice(at(/id="abAff"/), follow);
  for (const [id, a] of Object.entries(AFF)) { assert.ok(box.includes(`href="${a.url}"`), id + ' is listed'); assert.match(box, new RegExp(`data-aff="${id}"[^>]*>${a.label}</a> <span class="aff-k">Affiliate link</span>`)); }
  assert.equal((box.match(/rel="noopener sponsored"/g) || []).length, Object.keys(AFF).length); assert.ok(box.includes(AFF_NOTE) && /at no extra cost to you/.test(AFF_NOTE));
  assert.ok(h.includes(`href="${VIDEO.url}"`) && /^https:\/\/youtu\.be\//.test(VIDEO.url), 'the walkthrough on YouTube');
  assert.ok(!m.about.work.some((w) => /lucia\.labs/.test(w[1])) && h.includes('https://www.instagram.com/lucia.labs/'), 'lucia.labs only as a link');
  assert.match(h, /<a class="ab-sample" id="abSample" href="https:\/\/youtu\.be\/FXjqFfzw9Yo"[^>]*><img src="[^"]*brand\/walkthrough-720\.jpg"/, 'the work sample: a local picture, a link to the video');
  assert.ok(h.slice(follow).includes('href="https://www.youtube.com/@violuciamarini"'), 'the YouTube channel under Follow');
});

test('D156 the partner links of Masterprompt 4 are all in links.js, OpenArt only once its link exists', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(AFF).map(([k, a]) => [k, a.url])), {
    tein: 'https://tein.ai/r/ukmp9bwe', higgsfield: 'https://higgsfield.ai/?fpr=christian-d53bf8',
    topview: 'https://www.topview.ai/refer/d69318d69097', magnific: 'https://referral.magnific.com/mzZHm8G' });
});
