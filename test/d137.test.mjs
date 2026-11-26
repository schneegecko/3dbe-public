// D137 (docs/specs/spec-assets.md): the asset library with three sorts (character, location, prop), places in the Cast window and as
// references of a draft, the picture of a scene tile without thumb.png, and the docs page (Markdown, changelog, list, search).
// The pure rules first, then through the helper. Media are made here with ffmpeg. Nothing is sent to a provider. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, ORIGIN, startBridge } from './helpers.mjs';
import * as C from '../cast-core.js';
import { render, parseChangelog, mark, href, inline } from '../docs-core.js';
import { docs } from '../docs.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d137-')), ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests: ' + String(r.stderr).slice(0, 200)); };
const media = (name, args) => { const f = path.join(TMP, name); if (!fs.existsSync(f)) ff(...args, f); return fs.readFileSync(f); };
const jpg = (colour) => media(`p-${colour}.jpg`, ['-f', 'lavfi', '-i', `color=c=${colour}:s=640x360`, '-frames:v', '1']);
const mp3 = () => media('v.mp3', ['-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '3']);
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const up = async (b, slug, name, buf) => { const r = await fetch(`${b.base}/api/characters/${slug}/media?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, json: await r.json() }; };

test('D137 the Cast window saves places when it shows them, and only then', () => {
  const file = [{ name: 'Vio', kind: 'person', look: 'x', clothing: 'white top' }, { name: 'Yard', kind: 'place', look: 'a farmyard at dusk', source: 'claude' }, { name: 'Harbour', kind: 'place', look: 'a quay' }];
  assert.throws(() => C.saveCast(file, [{ name: 'Yard', kind: 'place', was: 'Yard' }]), /not places/, 'a caller from before D137 is refused as before');
  assert.deepEqual(C.saveCast(file, [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'x', clothing: 'white top' }]).map((c) => c.name), ['Vio', 'Yard', 'Harbour'], 'without the flag the places stay as they are');
  const out = C.saveCast(file, [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'x', clothing: 'white top' }, { was: 'Yard', name: 'Yard', kind: 'place', look: 'a farmyard at dusk, red barn', cue: 'in the middle', clothing: 'none', pill: 'red', picture: 'cast-pictures/yard-0a1b2c3d.jpg', extras: ['cast-pictures/yard-extra-11112222.jpg'], voice: 'cast-media/yard-voice-0a1b2c3d.mp3', voiceSecs: 3, library: { slug: 'yard', rev: '0123456789abcdef' } }], { places: true });
  assert.deepEqual(out.map((c) => c.name), ['Vio', 'Yard'], 'with the flag a place the window no longer has is gone');
  const yard = out[1]; assert.equal(yard.kind, 'place'); assert.equal(yard.look, 'a farmyard at dusk, red barn'); assert.equal(yard.picture, 'cast-pictures/yard-0a1b2c3d.jpg'); assert.deepEqual(yard.extras, ['cast-pictures/yard-extra-11112222.jpg']); assert.equal(yard.source, 'claude', 'fields the window does not know stay');
  for (const k of ['cue', 'clothing', 'pill', 'pillHex', 'voice', 'voiceSecs', 'videos', 'pose']) assert.ok(!(k in yard), 'a place has no ' + k);
  assert.equal(C.castBlock(out), C.castBlock([out[0]]), 'a place writes no line of the cast block'); assert.deepEqual(C.warningsOf(yard, out), []);
});

test('D137 Markdown of the docs: headings with anchors, tables, lists, code, and no link the page should not open', () => {
  const r = render('---\ntitle: x\n---\n# Send and prices\n\nText with **bold**, `a<b>` and a [link](#/scenes) and [bad](javascript:alert(1)) and [file](../adr/0018-send-attempts.md).\n\n## The way\n\n1. one\n2. two\n   more\n   - inner\n\n| A | B |\n|---|---|\n| x | `y` |\n\n```js\nif (a < b) {}\n```\n\n> **Achtung:** careful\n\n## The way\n', { page: 'send', resolve: (p) => (p === '../adr/0018-send-attempts.md' ? '#/adr-0018-send-attempts' : '') });
  assert.equal(r.title, 'Send and prices'); assert.deepEqual(r.toc.map((t) => t.id), ['the-way', 'the-way-2'], 'two headings of one name get two anchors');
  assert.match(r.html, /<h1 id="send-and-prices">/); assert.match(r.html, /<strong>bold<\/strong>/); assert.match(r.html, /<code>a&lt;b&gt;<\/code>/); assert.match(r.html, /<a href="#\/scenes">link<\/a>/);
  assert.ok(!/javascript:/.test(r.html), 'a script link is plain text'); assert.match(r.html, /<a href="#\/adr-0018-send-attempts">file<\/a>/);
  assert.match(r.html, /<ol><li>one<\/li><li>two more<ul><li>inner<\/li><\/ul><\/li><\/ol>/); assert.match(r.html, /<th>A<\/th><th>B<\/th>/); assert.match(r.html, /<td>x<\/td><td><code>y<\/code><\/td>/);
  assert.match(r.html, /<pre data-lang="js"><code>if \(a &lt; b\) \{\}<\/code><\/pre>/); assert.match(r.html, /<blockquote class="dk-warn">/); assert.ok(!/title: x/.test(r.html), 'the front matter is not shown');
  assert.equal(href('https://tein.ai/x'), 'https://tein.ai/x'); assert.equal(href('#top', { page: 'scenes' }), '#/scenes#top'); assert.equal(href('data:text/html,x'), ''); assert.equal(href('//evil.example/x'), '');
  assert.equal(inline('<img src=x onerror=1>'), '&lt;img src=x onerror=1&gt;'); assert.equal(mark('<p>Paid sending is <b>paid</b></p>', ['paid']), '<p><mark>Paid</mark> sending is <b><mark>paid</mark></b></p>'); assert.equal(mark('<a href="paid">x</a>', ['paid']), '<a href="paid">x</a>', 'only text is marked, never a tag');
});

test('D137 the changelog of this repository reads as releases, and the docs list every wiki page, the changelog and the decisions', () => {
  const log = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), rels = parseChangelog(log), v = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  if (!log.includes('Earlier versions are in the history of the private repository.')) {   // D152: the public edition keeps no history
  assert.ok(rels.length > 15, rels.length + ' releases'); const cur = rels.find((r) => r.version === v); assert.ok(cur, 'the version of package.json has an entry'); assert.match(cur.date, /^\d{4}-\d{2}-\d{2}$/); assert.ok(cur.groups.some((g) => ['Added', 'Changed', 'Fixed'].includes(g.title) && g.items.length), 'a patch release has Changed or Fixed, no Added');
  const r011 = rels.find((r) => r.version === '0.11.0'); assert.ok(r011.groups.find((g) => g.title === 'Added').items[0].startsWith('Reference videos of a cast figure (D136'), 'an item is one bullet with its continuation lines'); assert.ok(!r011.groups.some((g) => g.items.some((it) => /\n/.test(it))));
  }
  assert.equal(new Set(rels.map((r) => r.id)).size, rels.length, 'every release has its own anchor');
  const D = docs({ root: ROOT }), ch = D.chapters(), ids = ch.flatMap((c) => c.pages.map((p) => p.id)); assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ch.map((c) => c.id), ['use', 'reference', 'german', 'dev']); const wiki = fs.readdirSync(path.join(ROOT, 'docs', 'wiki')).filter((n) => n.endsWith('.md')); assert.equal(ch[0].pages.length, wiki.length, 'every file of docs/wiki is a page'); assert.ok(wiki.length >= 8);
  const papers = fs.existsSync(path.join(ROOT, 'docs', 'adr'));   // D152: the public edition has no decision records and no specs
  for (const need of ['getting-started', 'assets-and-cast', 'send-and-prices', 'connections', 'changelog', ...(papers ? ['adr-0018-send-attempts', 'adr-0020-reference-videos', 'spec-character-library'] : [])]) assert.ok(ids.includes(need), need);
  if (papers) assert.equal(ch[3].pages.find((p) => p.id === 'adr-0020-reference-videos').status, 'accepted'); assert.equal(ch[2].pages[0].lang, 'de'); assert.equal(ch[0].pages[0].lang, 'en');
  assert.equal(D.page('nope'), null); assert.equal(D.page('../package'), null); assert.match(D.page('changelog').markdown, /^# Changelog/); assert.equal(D.page('connections').markdown, '');
  // every link between wiki pages points at a page that exists
  for (const p of ch[0].pages) for (const m of D.page(p.id).markdown.matchAll(/\]\(#\/([a-z0-9-]+)\)/g)) assert.ok(ids.includes(m[1]), p.id + ' links to ' + m[1]);
  const s = D.search('paid sending'); assert.ok(s.hits.length > 2); assert.equal(s.hits[0].chapter, 'Using 3DBE', 'the wiki comes before the changelog'); assert.ok(s.hits.some((h) => h.id === 'send-and-prices')); assert.ok(s.hits.every((h) => /paid|sending/i.test(h.snippet + h.title + (h.heading || ''))));
  assert.deepEqual(D.search('x').hits, []); assert.deepEqual(D.search('zzqqxx notaword').hits, []); if (!log.includes('Earlier versions are in the history of the private repository.')) { const h = D.search('D136').hits.find((x) => x.id === 'changelog'); assert.ok(h, 'a change is found'); assert.match(h.heading, /^0\.11\.0 - 2026-11-23 · Added$/); assert.equal(h.anchor, 'v0-11-0', 'with the anchor of its release'); assert.equal(rels.find((r) => r.version === '0.11.0').id, h.anchor, 'the page and the search make the same anchor'); }
  { const h = D.search('voicesheet motion').hits.find((x) => x.id === 'assets-and-cast'); assert.equal(h.anchor, 'make-an-asset'); assert.ok(render(D.page('assets-and-cast').markdown).toc.some((t) => t.id === h.anchor)); }
});

test('D137 through the helper: a location and a prop of the library, a place in the cast, its picture as a reference of the draft, the tile picture, the docs', { timeout: 300000 }, async (t) => {
  const chars = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-chars-')), pid = 'zz-d137-' + process.pid, pd = path.join(ROOT, 'projects', pid); fs.rmSync(pd, { recursive: true, force: true }); fs.mkdirSync(path.join(pd, 'stills'), { recursive: true });
  fs.writeFileSync(path.join(pd, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Assets test', scene: 'own', built: true, created: new Date().toISOString() }));
  fs.writeFileSync(path.join(pd, 'cast.json'), JSON.stringify([{ name: 'Vio', kind: 'person', look: 'young woman', clothing: 'white top' }, { name: 'Old place', kind: 'place', look: 'gone soon' }], null, 1));
  for (const n of ['t000.00.png', 't004.00.png', 't009.50.png']) fs.writeFileSync(path.join(pd, 'stills', n), 'png'); fs.writeFileSync(path.join(pd, 'stills', 'notes.txt'), 'x');
  const b = await startBridge({ S3DBE_CHARACTERS: chars }); t.after(async () => { await b.stop(); fs.rmSync(pd, { recursive: true, force: true }); fs.rmSync(chars, { recursive: true, force: true }); });

  // the library: three sorts in one list
  let r = await b.api('/api/characters', 'POST', { name: 'Farmyard', kind: 'place', look: 'packed earth, a red barn, dusk', clothing: 'none' }); assert.equal(r.status, 200, JSON.stringify(r.json)); const yard = r.json; assert.equal(yard.kind, 'place'); assert.equal(yard.sort, 'location'); assert.equal(yard.clothing, '', 'a location has no clothing');
  r = await b.api('/api/characters', 'POST', { name: 'Scooter', kind: 'object', look: 'red scooter' }); assert.equal(r.json.sort, 'prop'); const prop = r.json;
  r = await b.api('/api/characters', 'POST', { name: 'Vio' }); assert.equal(r.json.sort, 'character'); const vio = r.json;
  r = await b.api('/api/characters', 'POST', { name: 'farmyard', kind: 'object' }); assert.equal(r.status, 400); assert.match(r.json.error, /^A location called "farmyard" is in the library already\.$/);
  assert.equal((await up(b, yard.slug, 'yard-wide.jpg', jpg('brown'))).status, 200); assert.equal((await up(b, yard.slug, 'yard-barn.jpg', jpg('red'))).status, 200);
  r = await up(b, yard.slug, 'ambience.mp3', mp3()); assert.equal(r.status, 400); assert.match(r.json.error, /^A location takes pictures only/); r = await up(b, prop.slug, 'engine.mp3', mp3()); assert.match(r.json.error, /^A prop takes pictures only/);
  assert.equal((await up(b, vio.slug, 'voice.mp3', mp3())).status, 200, 'a character still takes a voice');
  const y2 = (await b.api('/api/characters/' + yard.slug)).json; assert.deepEqual(y2.media.map((m) => m.role), ['sheet', 'extra']); assert.ok(!fs.readdirSync(path.join(chars, yard.slug, 'media')).some((n) => n.startsWith('.up-')), 'a refused upload leaves no file');
  r = await b.api(`/api/characters/${yard.slug}/media/${y2.media[1].file}/meta`, 'POST', { role: 'face' }); assert.equal(r.status, 400); assert.match(r.json.error, /can be: sheet, extra/);
  r = await b.api('/api/characters/' + vio.slug, 'POST', { kind: 'place' }); assert.equal(r.status, 400); assert.match(r.json.error, /holds pictures only/);
  const L = (await b.api('/api/characters')).json.characters; assert.deepEqual(L.map((c) => [c.name, c.sort]).sort(), [['Farmyard', 'location'], ['Scooter', 'prop'], ['Vio', 'character']]);

  // into the cast of a scene: the place is saved by the window, the old place the window no longer shows is gone
  r = await b.api(`/api/projects/${pid}/cast-library`, 'POST', { slug: yard.slug }); assert.equal(r.status, 200, JSON.stringify(r.json)); const got = r.json; assert.equal(got.kind, 'place'); assert.match(got.picture, /^cast-pictures\/farmyard-[0-9a-f]{8}\.jpg$/); assert.equal(got.extras.length, 1); assert.equal(got.voice, ''); assert.deepEqual(got.videos, []);
  const cast = [{ was: 'Vio', name: 'Vio', kind: 'person', look: 'young woman', clothing: 'white top' }, { was: '', name: 'Farmyard', kind: 'place', look: got.look, picture: got.picture, extras: got.extras, library: got.library }];
  r = await b.api(`/api/projects/${pid}/cast.json`, 'PUT', cast); assert.equal(r.status, 400, 'without the flag a place is refused, as before'); r = await b.api(`/api/projects/${pid}/cast.json?places=1`, 'PUT', cast); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.deepEqual(r.json.cast.map((c) => [c.name, c.kind]), [['Vio', 'person'], ['Farmyard', 'place']]); assert.equal(r.json.cast[1].library.slug, yard.slug);

  // a draft takes the place's pictures as references of the place
  r = await b.api('/api/drafts', 'POST', { page: `projects/${pid}/index.html`, projectId: pid, look: 'neutral', chars: 'pill', take: { seconds: 6, fps: 24 }, directions: { general: '', scenes: [] }, project: {} }); const id = r.json.id; b.made.push(id);
  let st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json; const pl = st.refs.filter((x) => x.role === 'place');
  assert.equal(pl.length, 2, JSON.stringify(st.refs.map((x) => [x.role, x.place, x.character]))); for (const x of pl) { assert.equal(x.kind, 'image'); assert.equal(x.place, 'Farmyard'); assert.equal(x.cast, 'Farmyard'); assert.equal(x.character, ''); assert.ok(fs.existsSync(path.join(b.drafts, id, x.file))); }
  const prompt = fs.readFileSync(path.join(b.drafts, id, 'prompt.txt'), 'utf8'); assert.match(prompt, new RegExp(pl[0].tag + ' the farmyard'), 'the prompt says what the picture is: ' + prompt.slice(0, 400)); assert.ok(!/capsule[^.]*Farmyard/.test(prompt), 'a place is no capsule');
  const q = (await b.api(`/api/drafts/${id}/quote?provider=tein`)).json; assert.deepEqual(q.problems, [], 'the draft can be priced');
  // the place leaves the cast: its pictures leave the draft with the next prompt
  r = await b.api(`/api/projects/${pid}/cast.json?places=1`, 'PUT', [cast[0]]); assert.equal(r.status, 200); st = (await b.api(`/api/drafts/${id}/prompt`, 'POST', {})).json; assert.equal(st.refs.filter((x) => x.role === 'place').length, 0);

  // the tile of a scene without thumb.png shows the middle one of its stills; with thumb.png it shows that
  let me = (await b.api('/api/projects')).json.find((p) => p.id === pid); assert.equal(me.thumb, false); assert.equal(me.still, 'stills/t004.00.png');
  fs.writeFileSync(path.join(pd, 'thumb.png'), 'png'); me = (await b.api('/api/projects')).json.find((p) => p.id === pid); assert.equal(me.thumb, true); assert.equal(me.still, null);

  // the docs through the helper: read only, a page by id only
  r = await b.api('/api/docs'); assert.equal(r.status, 200); assert.ok(r.json.chapters[0].pages.some((p) => p.id === 'getting-started'));
  r = await b.api('/api/docs/page/assets-and-cast'); assert.equal(r.status, 200); assert.match(r.json.markdown, /^# Assets and cast/); assert.equal(r.json.path, 'docs/wiki/30-assets-and-cast.md');
  for (const bad of ['/api/docs/page/..%2Fpackage', '/api/docs/page/nope', '/api/docs/page/docs%2Fwiki%2F10-getting-started.md']) assert.equal((await b.api(bad)).status, 404, bad);
  assert.equal((await b.api('/api/docs/page/changelog', 'POST', {})).status, 405); r = await b.api('/api/docs/search?q=' + encodeURIComponent('From library')); assert.ok(r.json.hits.some((h) => h.id === 'assets-and-cast'));
});
