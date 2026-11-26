// Floating windows and splits (ADR 0012, spec AK28 to AK30): the pure rules of windows-ui.js, without a browser.
// Faderline's numbers (lucia/luciaWindow.ts): the head and 60 px of a window stay on screen, a stored place survives a
// smaller viewport. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WIN, readWin, clampSize, placeWin, dragWin, sizeWin, outOfView, fitHeight, clampSplit, dragSplit, keySplit, readLayout, LANES, LANE_SIZES, laneSize, dimSpot } from '../windows-ui.js';

test('window place: inside the viewport it stays; the head and 60 px are always on screen', () => {
  assert.deepEqual(placeWin(100, 80, 400, 1600, 900), { x: 100, y: 80 });
  assert.deepEqual(placeWin(-1000, -50, 400, 1600, 900), { x: WIN.keep - 400, y: 0 }, 'left: 60 px of it stay, the head is never above the top');
  assert.deepEqual(placeWin(5000, 5000, 400, 1600, 900), { x: 1600 - WIN.keep, y: 900 - WIN.keep }, 'right and bottom: 60 px stay');
  assert.deepEqual(placeWin(10.6, 20.4, 300, 800, 600), { x: 11, y: 20 }, 'whole pixels');
});

test('window place: a stored place survives a smaller viewport and is found again when it grows back', () => {
  const stored = { x: 1400, y: 700 };
  const small = placeWin(stored.x, stored.y, 380, 1000, 600);
  assert.deepEqual(small, { x: 940, y: 540 }, 'held inside the small viewport');
  assert.deepEqual(stored, { x: 1400, y: 700 }, 'the stored place itself does not change');
  assert.deepEqual(placeWin(stored.x, stored.y, 380, 1920, 1080), { x: 1400, y: 700 }, 'back at its own place');
  assert.equal(outOfView({ x: 1400, y: 700, w: 380 }, 1000, 600), true);
  assert.equal(outOfView({ x: 100, y: 100, w: 380 }, 1000, 600), false);
});

test('window drag: from where it showed, by the pointer delta, held in view', () => {
  assert.deepEqual(dragWin({ x: 200, y: 100 }, 50, -30, 400, 1600, 900), { x: 250, y: 70 });
  assert.deepEqual(dragWin({ x: 200, y: 100 }, 0, -500, 400, 1600, 900), { x: 200, y: 0 }, 'the head never leaves the top');
  assert.deepEqual(dragWin({ x: 200, y: 100 }, 3000, 0, 400, 1600, 900), { x: 1540, y: 100 });
});

test('window size: at least the minimum, at most the viewport minus 24 px; a tiny viewport keeps the minimum', () => {
  assert.deepEqual(clampSize(500, 400, 1600, 900), { w: 500, h: 400 });
  assert.deepEqual(clampSize(10, 10, 1600, 900), { w: WIN.minW, h: WIN.minH });
  assert.deepEqual(clampSize(5000, 5000, 1600, 900), { w: 1600 - WIN.margin, h: 900 - WIN.margin });
  assert.deepEqual(clampSize(5000, 5000, 200, 150, { w: 300, h: 340 }), { w: 300, h: 340 }, 'own minimum wins over a tiny viewport');
  assert.deepEqual(sizeWin({ w: 400, h: 500 }, 40, -60, 1600, 900, { w: 300, h: 340 }), { w: 440, h: 440 });
});

test('window store: a broken or empty entry gives an unmoved window', () => {
  const none = { x: null, y: null, w: null, h: null, min: false };
  for (const raw of [null, '', '{', 'null', '42', '"x"']) assert.deepEqual(readWin(raw), none, String(raw));
  assert.deepEqual(readWin('{"x":12,"y":"7","w":null,"h":300,"min":true}'), { x: 12, y: null, w: null, h: 300, min: true });
});

test('fit: a window ends 12 px above the bottom, but never shorter than 160 px', () => {
  assert.equal(fitHeight(100, 900), 900 - 100 - 12);
  assert.equal(fitHeight(100, 900, 34), 900 - 100 - 12 - 34);
  assert.equal(fitHeight(850, 900), 160);
});

test('split: drag and keys stay between the bounds, so no pane collapses by accident', () => {
  assert.equal(clampSplit(300, 200, 500), 300);
  assert.equal(clampSplit(100, 200, 500), 200);
  assert.equal(clampSplit(900, 200, 500), 500);
  assert.equal(clampSplit(900, 200, 150), 200, 'too little room: the minimum wins');
  assert.equal(dragSplit(320, 40, 1, 160, 480), 360, 'scene panel: dragged right gets wider');
  assert.equal(dragSplit(320, 40, -1, 240, 560), 280, 'inspector: dragged right gets narrower');
  assert.equal(dragSplit(320, -500, -1, 240, 560), 560);
});

test('split keys: arrows along the handle, Shift for a bigger step, Home and End; other keys are not ours', () => {
  const r = { lo: 160, hi: 480 };
  assert.equal(keySplit(300, 'ArrowRight', false, { ...r, sign: 1 }), 300 + WIN.step);
  assert.equal(keySplit(300, 'ArrowLeft', true, { ...r, sign: 1 }), 300 - WIN.bigStep);
  assert.equal(keySplit(300, 'ArrowLeft', false, { ...r, sign: -1 }), 300 + WIN.step, 'a pane on the right grows to the left');
  assert.equal(keySplit(300, 'ArrowUp', false, { ...r, sign: 1 }), null, 'a column divider ignores up and down');
  assert.equal(keySplit(300, 'ArrowUp', false, { ...r, sign: -1, orient: 'horizontal' }), 300 + WIN.step, 'timeline: up makes it taller');
  assert.equal(keySplit(300, 'Home', false, r), 160);
  assert.equal(keySplit(300, 'End', false, r), 480);
  assert.equal(keySplit(470, 'ArrowRight', true, { ...r, sign: 1 }), 480, 'clamped');
  assert.equal(keySplit(300, 'a', false, r), null);
});

test('layout store: px for the scene panel and timeline, a share per preset for the columns; broken values drop', () => {
  const empty = { lib: null, tl: null, side: { editor: null, focus: null, sbs: null }, slot: { editor: null, focus: null, sbs: null }, lanes: {} };
  for (const raw of [null, '', '[', '"x"']) assert.deepEqual(readLayout(raw), empty, String(raw));
  const got = readLayout(JSON.stringify({ lib: 260.4, tl: -5, side: { editor: 0.4, focus: 1.2, player: 0.5 }, slot: { sbs: 0.333333 }, junk: 1 }));
  assert.deepEqual(got, { lib: 260, tl: null, side: { editor: 0.4, focus: null, sbs: null }, slot: { editor: null, focus: null, sbs: 0.3333 }, lanes: {} });
});

// ---- UX round 4 (D31, D32; AK42, AK44)
test('lane heights: every lane has a default inside its bounds; the key lanes never go below 24 px (AK9)', () => {
  assert.deepEqual(Object.keys(LANES).sort(), ['btrk', 'ctrk', 'gtrk', 'ktrk', 'ntrk', 'ptrk', 'qtrk', 'strk', 'ttrk', 'vtrk']);
  for (const [id, [def, lo, hi]] of Object.entries(LANES)) assert.ok(lo <= def && def <= hi, id);
  assert.equal(LANES.ktrk[1], 24); assert.equal(LANES.btrk[1], 24);
  assert.equal(laneSize('ktrk', LANE_SIZES.small), 24, 'small never shrinks a key lane below its hit target');
  assert.equal(laneSize('gtrk', LANE_SIZES.small), 113); assert.equal(laneSize('gtrk', LANE_SIZES.medium), 150); assert.equal(laneSize('gtrk', LANE_SIZES.large), 263);
  assert.equal(laneSize('ktrk', 99), 96, 'clamped to the maximum');
});

test('layout store: lane heights are kept per lane, held in their bounds; unknown lanes and broken values drop', () => {
  const got = readLayout(JSON.stringify({ lanes: { ktrk: 40.6, gtrk: 9999, ntrk: 1, strk: 'x', nope: 50, btrk: -3 } }));
  assert.deepEqual(got.lanes, { ktrk: 41, gtrk: 400, ntrk: 22 });
  assert.deepEqual(readLayout(JSON.stringify({ lanes: [1, 2] })).lanes, {});
});

test('dim layer: under the lowest open window, one step below it; minimised windows do not count; none open, no layer', () => {
  assert.equal(dimSpot([]), null);
  assert.equal(dimSpot([{ z: 76, min: true }]), null, 'a window minimised to its bubble does not dim the page');
  assert.deepEqual(dimSpot([{ z: 80, min: false }, { z: 50, min: false }]), { i: 0, z: 79 }, 'a window nested in the editor (listed first) takes the layer');
  assert.deepEqual(dimSpot([{ z: 76, min: true }, { z: 50, min: false }]), { i: 1, z: 49 });
  assert.deepEqual(dimSpot([{ z: 0, min: false }]), { i: 0, z: 0 }, 'never below zero; the layer goes in front of the window in the page order');
});
