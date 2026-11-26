// D126: sorting and managing scenes through the local helper: star, colour, collection, archive, rename, duplicate, delete to the trash, restore.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startBridge, ROOT } from './helpers.mjs';

const P = path.join(ROOT, 'projects');

test('D126 helper: a scene can be sorted, renamed, copied, deleted to the trash and restored', async (t) => {
  const b = await startBridge({ TEIN_NETWORK: '0' }), made = [], trashed = [];
  t.after(async () => { await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); for (const n of trashed) fs.rmSync(path.join(P, '_trash', n), { recursive: true, force: true }); try { fs.rmdirSync(path.join(P, '_trash')); } catch (e) {} /* only when empty */ });
  const post = (p, body = {}) => b.api(p, 'POST', body), list = async () => (await b.api('/api/projects')).json;
  const c = await post('/api/projects', { name: 'D126 probe ' + process.pid }); assert.equal(c.status, 200); const id = c.json.id; made.push(id);

  await t.test('a new scene starts unsorted, and the list carries the four fields', async () => {
    const p = (await list()).find((x) => x.id === id); assert.deepEqual([p.star, p.color, p.collection, p.archived], [false, '', '', false]); });

  await t.test('star, colour, collection and archive are kept in project.json and do not count as an edit', async () => {
    const before = (await list()).find((x) => x.id === id).modified;
    const r = await post(`/api/projects/${id}/meta`, { star: true, color: 'green', collection: '  Strato   Caster ', archived: true }); assert.equal(r.status, 200);
    assert.deepEqual([r.json.star, r.json.color, r.json.collection, r.json.archived], [true, 'green', 'Strato Caster', true]);
    const j = JSON.parse(fs.readFileSync(path.join(P, id, 'project.json'), 'utf8')); assert.deepEqual([j.star, j.color, j.collection, j.archived, j.id], [true, 'green', 'Strato Caster', true, id]);
    assert.ok(Math.abs(Date.parse((await list()).find((x) => x.id === id).modified) - Date.parse(before)) < 50, 'sorting is not an edit (file time kept, Windows rounds by a millisecond)'); });

  await t.test('rename changes the name and keeps the folder; an empty name and an unknown colour are refused', async () => {
    const r = await post(`/api/projects/${id}/meta`, { name: '  Dogfight   take 2 ' }); assert.equal(r.json.name, 'Dogfight take 2'); assert.equal(r.json.id, id); assert.ok(fs.existsSync(path.join(P, id)));
    for (const bad of [{ name: '   ' }, { color: 'pink' }]) { const x = await post(`/api/projects/${id}/meta`, bad); assert.equal(x.status, 400, JSON.stringify(bad)); }
    assert.equal((await post('/api/projects/no-such-scene-here/meta', { star: true })).status, 400); });

  let copy = null;
  await t.test('duplicate makes a second folder with the camera work, named "… copy", without star and archive', async () => {
    fs.writeFileSync(path.join(P, id, 'editor-project.json'), JSON.stringify({ camera: [{ t: 0 }], marker: 'd126' }));
    const r = await post(`/api/projects/${id}/duplicate`); assert.equal(r.status, 200); copy = r.json.id; made.push(copy);
    assert.notEqual(copy, id); assert.equal(r.json.name, 'Dogfight take 2 copy'); assert.deepEqual([r.json.star, r.json.archived, r.json.collection, r.json.color], [false, false, 'Strato Caster', 'green']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(P, copy, 'editor-project.json'), 'utf8')).marker, 'd126');
    assert.equal(JSON.parse(fs.readFileSync(path.join(P, copy, 'project.json'), 'utf8')).copyOf, id);
    const again = await post(`/api/projects/${id}/duplicate`); made.push(again.json.id); assert.notEqual(again.json.id, copy, 'a second copy gets its own folder'); });

  await t.test('delete moves the folder to projects/_trash, the list forgets it, restore brings it back whole', async () => {
    const r = await post(`/api/projects/${copy}/trash`); assert.equal(r.status, 200); trashed.push(r.json.trash); assert.match(r.json.trash, new RegExp('^' + copy + '--\\d{13}$'));
    assert.ok(!fs.existsSync(path.join(P, copy)), 'folder left projects/'); assert.ok(fs.existsSync(path.join(P, '_trash', r.json.trash, 'editor-project.json')), 'and is whole in the trash');
    assert.ok(!(await list()).some((x) => x.id === copy || x.id === '_trash'));
    const back = await post('/api/projects/restore', { trash: r.json.trash }); assert.equal(back.status, 200); assert.equal(back.json.id, copy); assert.equal(back.json.name, 'Dogfight take 2 copy');
    assert.equal(JSON.parse(fs.readFileSync(path.join(P, copy, 'editor-project.json'), 'utf8')).marker, 'd126'); });

  await t.test('the built-in Street POV cannot be deleted, and restore takes only a real trash name', async () => {
    const r = await post('/api/projects/street-pov/trash'); assert.equal(r.status, 400); assert.match(r.json.error, /stays/); assert.ok(fs.existsSync(path.join(P, 'street-pov', 'project.json')));
    for (const bad of ['../street-pov', 'street-pov', '..--1234567890123', '']) assert.equal((await post('/api/projects/restore', { trash: bad })).status, 400, bad); });
});
