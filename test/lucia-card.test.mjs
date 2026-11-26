// Lucia's card and chat foot, the pure parts (spec D28 to D30, AK38 to AK41): the springs, tilt and flip state machine of
// Faderline's holo.ts, the idle clip pick of idle.ts, the level and numbers of the front, the held Compact button of
// compact.ts, and the card's size budget and assets. No browser here; test/lucia-ui.test.mjs drives the real page.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import { springStep, atRest, pointerToTilt, settled, exitSide, FLIP_START, enter, turn, exit, frontTurns, opening, closing, swipeSide, tapped, flipFrom, IDLE, pickClip, STEPS, sceneValues, readScene, BACK_LINKS } from '../lucia-card.js';
import { createHold, isCompact, HOLD_MS } from '../lucia-ui.js';

const R = { left: 100, top: 50, width: 200, height: 280 };
/** a seeded generator, so the shares below are the same on every run */
const seeded = (s = 1) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);

describe('motion maths (holo.ts)', () => {
  test('a spring settles on its target, and a stalled tab cannot fling it', () => {
    let s = { value: 0, velocity: 0 }, n = 0; while (!atRest(s, 10) && n < 1000) { s = springStep(s, 10, 1 / 60); n++; }
    assert.ok(n < 120, 'rests within 2 s at 60 fps: ' + n); assert.ok(Math.abs(s.value - 10) < 0.01);
    assert.deepEqual(springStep({ value: 0, velocity: 0 }, 10, 5), springStep({ value: 0, velocity: 0 }, 10, 1 / 30), 'dt is capped at 1/30 s');
    let t = { value: 0, velocity: 0 }, peak = 0; for (let i = 0; i < 200; i++) { t = springStep(t, 180, 1 / 60, 120, 17); peak = Math.max(peak, t.value); } assert.ok(peak > 180 && peak < 200, 'the turn swings a little past: ' + peak.toFixed(1)); });
  test('tilt faces the pointer, clamped to the card', () => {
    assert.deepEqual(pointerToTilt(200, 190, R), { rx: 0, ry: 0, px: 50, py: 50 });
    assert.deepEqual(pointerToTilt(300, 50, R), { rx: 14, ry: 14, px: 100, py: 0 }, 'top right corner: max 14 degrees');
    assert.deepEqual(pointerToTilt(-500, 9999, R, 8), { rx: -8, ry: -8, px: 0, py: 100 }, 'outside: clamped');
    assert.ok(!settled(1000, 1399) && settled(1000, 1400), 'backdrop clicks count after 400 ms'); });
  test('a sideways exit turns, through a corner the larger overshoot decides', () => {
    assert.equal(exitSide(99, 100, R), 'left'); assert.equal(exitSide(301, 100, R), 'right'); assert.equal(exitSide(200, 20, R), null, 'over the top');
    assert.equal(exitSide(90, 0, R), null, 'corner, more up than left'); assert.equal(exitSide(40, 40, R), 'left', 'corner, more left than up'); });
  test('the flip: armed on enter, half a turn per exit or key, none while one runs, none during the fly-in', () => {
    let f = opening(0); assert.deepEqual(turn(f, 'right', 100), f, 'no turn before the card has landed (650 ms)');
    f = enter({ ...FLIP_START }); assert.equal(f.armed, true); assert.equal(enter(f), f);
    assert.equal(exit({ ...FLIP_START }, 'right', 0).back, false, 'not armed: a mouse that never came in does not turn it');
    f = exit(f, 'right', 1000); assert.deepEqual([f.back, f.turns, f.armed], [true, 1, false]);
    assert.equal(turn(f, 'left', 1500), f, 'a turn is running (700 ms)'); f = turn(f, 'left', 1700); assert.deepEqual([f.back, f.turns], [false, 0], 'left turns back the other way');
    f = turn(turn(f, 'left', 3000), 'left', 4000); f = turn(f, 'left', 5000); assert.equal(f.turns, -3); assert.equal(f.back, true);
    const c = closing(f); assert.deepEqual([c.back, c.turns, c.busyUntil], [false, -4, Infinity], 'closing from the back keeps turning the same way to the front');
    assert.equal(frontTurns(2), 2); assert.equal(frontTurns(1), 2); assert.equal(frontTurns(-1), -2); });
  test('touch: a swipe turns, a tap is a click; the fly-in starts at the avatar', () => {
    assert.equal(swipeSide(80, 10), 'right'); assert.equal(swipeSide(-80, 10), 'left'); assert.equal(swipeSide(50, 0), null); assert.equal(swipeSide(80, 90), null);
    assert.ok(tapped(3, 4) && tapped(8, 0) && !tapped(6, 7));
    assert.deepEqual(flipFrom({ left: 0, top: 0, width: 30, height: 30 }, { left: 100, top: 100, width: 300, height: 420 }), { dx: -235, dy: -295, scale: 0.1 }); });
});

describe('idle clips (idle.ts)', () => {
  test('all clips of both, each a full-size WebM on disk with its poster; no _256, no MP4', () => {
    assert.equal(IDLE['lucia-si'].clips.length, 14); assert.equal(IDLE.vio.clips.length, 12);
    for (const [who, set] of Object.entries(IDLE)) { assert.ok(fs.existsSync(path.join(ROOT, 'brand', 'idle', set.poster)), set.poster);
      for (const c of set.clips) { assert.ok(c.name.startsWith(who + '_'), c.name); assert.ok(fs.statSync(path.join(ROOT, 'brand', 'idle', c.name + '.webm')).size > 10000, c.name); } }
    const files = fs.readdirSync(path.join(ROOT, 'brand', 'idle')); assert.ok(!files.some((f) => /_256|\.mp4$/.test(f)), 'only what the card plays'); assert.equal(files.filter((f) => f.endsWith('.webm')).length, 26);
    for (const f of ['vio_wings_192.webp', 'vio_eye_gem.svg']) assert.ok(fs.existsSync(path.join(ROOT, 'brand', f)), f); });
  test('never the clip just played (only Lucia\'s glance may repeat); the shares hold', () => {
    for (const who of ['lucia-si', 'vio']) { const set = IDLE[who], rnd = seeded(7), count = {}; let last = null;
      for (let i = 0; i < 20000; i++) { const n = pickClip(set, last, rnd); if (n === last) assert.equal(n, 'lucia-si_break_glance', who + ' repeated ' + n); const g = set.clips.find((c) => c.name === n).group; count[g] = (count[g] || 0) + 1; last = n; }
      for (const [g, w] of Object.entries(set.mix)) assert.ok(Math.abs(count[g] / 20000 - w) < 0.015, `${who} ${g}: ${(count[g] / 20000).toFixed(3)} for ${w}`); } });
});

describe('the front: the open scene and the level (AK39)', () => {
  const s = { shots: 4, cuts: 3, notes: 5, len: 12.53, keys: 6, speed: 0, camNotes: 2, promptNotes: 3 };
  test('numbers and the level from the steps done', () => {
    assert.deepEqual(STEPS.map((x) => x[0]), ['Scene', 'Camera', 'Cuts', 'Notes', 'Prompt']);
    const v = sceneValues(s); assert.deepEqual(v.stats, [{ label: 'Shots', value: '4' }, { label: 'Cuts', value: '3' }, { label: 'Notes', value: '5' }, { label: 'Seconds', value: '12.5' }]);
    assert.deepEqual([v.level, v.done, v.next], [4, [true, true, true, true, false], 4]); assert.equal(v.note, 'Level 4 of 5 · next: a "What happens" line for every shot');
    assert.equal(sceneValues({ ...s, promptNotes: 4 }).note, 'Level 5 of 5 · ready for Generate');
    const e = sceneValues({ shots: 0, cuts: 0, notes: 0, len: 0, keys: 0, speed: 0, camNotes: 0, promptNotes: 0 }); assert.deepEqual([e.level, e.next], [0, 0]);
    assert.deepEqual(sceneValues({ ...s, keys: 1 }).done, [true, false, true, true, false], 'steps count each on its own, the level is how many are done'); });
  test('read from the editor; a part that fails counts as 0', () => {
    const ED = { P: { playOf: (t) => t }, lu: { LEN: () => 12, cutsShown: () => [{ t: 0 }, { t: 4 }, { t: 8 }, { t: 12 }], shots: () => [1, 2, 3] } };
    const NT = { list: () => [{ type: 'camera' }, { type: 'prompt' }, { type: 'cine' }] };
    globalThis.window = { camKeys: { list: () => [1, 2] }, speedKeys: { get: () => ({ blocks: [{ builtin: true }, {}] }) } };
    try { assert.deepEqual(readScene(ED, NT), { len: 12, cuts: 2, shots: 3, notes: 3, keys: 2, speed: 1, camNotes: 2, promptNotes: 1 }, 'cuts inside the take only; the built-in speed block does not count');
      assert.deepEqual(readScene({ lu: {} }, {}), { len: 0, cuts: 0, shots: 1, notes: 0, keys: 2, speed: 1, camNotes: 0, promptNotes: 0 }); }
    finally { delete globalThis.window; } });
});

describe('Compact, held 2 s (compact.ts, AK41)', () => {
  const clock = () => { let now = 0; const q = []; return { schedule: (fn, ms) => { const j = { at: now + ms, fn }; q.push(j); return () => q.splice(q.indexOf(j), 1); }, run(ms) { now += ms; for (const j of q.slice()) if (j.at <= now) { q.splice(q.indexOf(j), 1); j.fn(); } } }; };
  test('fires once after 2 s held; let go earlier and nothing happens', () => { const c = clock(), log = []; const h = createHold({ schedule: c.schedule, onFire: () => log.push('fire'), onChange: (x) => log.push(x) });
    assert.equal(HOLD_MS, 2000);
    h.down(); c.run(1999); h.up(); c.run(5000); assert.deepEqual(log, [true, false], 'released at 1.999 s: nothing');
    h.down(); h.down(); assert.equal(h.holding, true); c.run(2000); assert.deepEqual(log, [true, false, true, false, 'fire'], 'a second down while held changes nothing'); assert.equal(h.holding, false);
    h.up(); c.run(3000); assert.equal(log.filter((x) => x === 'fire').length, 1, 'a late release fires nothing more'); });
  test('/compact typed or sent by the button', () => { assert.ok(isCompact('/compact') && isCompact('  /compact keep the cuts')); assert.ok(!isCompact('/compacted') && !isCompact('do /compact') && !isCompact('')); });
});

test('Vio\'s links (D122): Spotify, Instagram, YouTube, TikTok and her site, each an https address on its own host, written into her face only', () => {
  assert.deepEqual(BACK_LINKS.map(([k, , u]) => [k, new URL(u).protocol, new URL(u).hostname]), [['Spotify', 'https:', 'open.spotify.com'], ['Instagram', 'https:', 'instagram.com'], ['YouTube', 'https:', 'www.youtube.com'], ['TikTok', 'https:', 'www.tiktok.com'], ['vio-lucia.de', 'https:', 'vio-lucia.de']]);
  const src = fs.readFileSync(path.join(ROOT, 'lucia-card.js'), 'utf8'), parts = src.split('${links(BACK_LINKS)}'); assert.equal(parts.length, 2, 'the links stand on one face');
  assert.ok(parts[0].endsWith('${knobs(BACK_STATS)}'), 'and that face is Vio\'s, beside her stat rail'); assert.match(src, /rel="noopener noreferrer"/); assert.match(src, /f\.inert = i !== \+b/, 'the hidden face is out of reach');
});

test('size budget (D28): the card module with its CSS within 40 KiB, loaded only by Lucia\'s window', () => {
  const n = fs.statSync(path.join(ROOT, 'lucia-card.js')).size; console.log(`lucia-card.js (JS and CSS): ${n} bytes (${(n / 1024).toFixed(1)} KiB)`); assert.ok(n <= 40 * 1024);
  const ui = fs.readFileSync(path.join(ROOT, 'lucia-ui.js'), 'utf8'), ed = fs.readFileSync(path.join(ROOT, 'editor.js'), 'utf8');
  assert.match(ui, /import\('\.\/lucia-card\.js\?v=/); assert.doesNotMatch(ui, /^import .*lucia-card/m); assert.doesNotMatch(ed, /lucia-card|brand\/idle/, 'the editor start never names the card or its clips');
  const css = fs.readFileSync(path.join(ROOT, 'lucia-card.js'), 'utf8').match(/const CSS = `([\s\S]*?)`;/)[1].replace(/\$\{D\}/g, '.holo-dialog');
  const sels = css.replace(/@media[^{]*\{/g, '').replace(/@keyframes[^{]*\{[^}]*\}\}?/g, '').split('}').map((r) => r.split('{')[0].trim()).filter(Boolean);
  for (const s of sels) for (const one of s.split(',')) assert.match(one.trim(), /^\.holo-dialog\b/, 'scoped to the card: ' + one);
});
