// D136, delivery 2 of the character library (ADR 0020, docs/specs/spec-character-library.md AK9 to AK12): reference videos of a figure go out
// next to the blockout. The pure rules first, then the whole way through the helper against a stand-in for Tein: library, project,
// draft, prompt, limits, price, manifest, snapshot, request. Media are made here with ffmpeg. Nothing is sent to a real provider,
// nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, ORIGIN, startBridge, standIn } from './helpers.mjs';
import * as C from '../cast-core.js';
import { providerOf, checkLimits, translateTags } from '../providers/index.mjs';
import { genBodies, billedSeconds } from '../providers/tein.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d136-')), ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status !== 0) throw new Error('ffmpeg is needed for the tests: ' + String(r.stderr).slice(0, 200)); };
const media = (name, args) => { const f = path.join(TMP, name); if (!fs.existsSync(f)) ff(...args, f); return fs.readFileSync(f); };
const jpg = (colour) => media(`p-${colour}.jpg`, ['-f', 'lavfi', '-i', `color=c=${colour}:s=640x360`, '-frames:v', '1']);
const video = (name, secs, { sound = true, src = 'testsrc=size=640x360:rate=24' } = {}) => media(name, ['-f', 'lavfi', '-i', src, ...(sound ? ['-f', 'lavfi', '-i', 'sine=frequency=440'] : []), '-t', String(secs), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', ...(sound ? ['-c:a', 'aac'] : [])]);
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function until(fn, ms = 60000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(100); } }
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// ---------------------------------------------------------------- the pure rules
test('D136 the cast file keeps a figure\'s videos (file, role, seconds) and leaves them out when there are none', () => {
  assert.ok(!('videos' in C.normFigure({ name: 'Vio', kind: 'person', look: 'x' })), 'a figure without videos is what it was');
  const f = { name: 'Vio', kind: 'person', look: 'x', videos: [{ file: 'cast-media/vio-motion-0a1b2c3d.mp4', role: 'motion', seconds: 10.123 }, { file: 'cast-media/vio-voicesheet-ffff0000.mov', role: 'voicesheet', seconds: 14.04 }, { file: '../../x.mp4', role: 'motion', seconds: 3 }, { file: 'cast-media/vio-motion-0a1b2c3d.mp4', role: 'motion', seconds: 10.1 }, { file: 'cast-media/vio-x-11112222.mp4', role: 'style', seconds: 5 }, { file: 'cast-media/vio-y-11112222.mp4', role: 'motion', seconds: 31 }] };
  assert.deepEqual(C.normFigure(f).videos, [{ file: 'cast-media/vio-motion-0a1b2c3d.mp4', role: 'motion', seconds: 10.12 }, { file: 'cast-media/vio-voicesheet-ffff0000.mov', role: 'voicesheet', seconds: 14.04 }], 'only videos of this project, once each, a known role, 0 to 30 s');
  const saved = C.saveCast([{ ...f, source: 'claude' }], [{ ...f, was: 'Vio' }])[0]; assert.equal(saved.videos.length, 2); assert.equal(saved.source, 'claude');
  assert.ok(!C.saveCast([f], [{ name: 'Vio', kind: 'person', look: 'x', was: 'Vio' }])[0].videos, 'the window can take them away');
});

test('D136 the line of a reference video: whose it is, what to take, and that camera, place and timing come only from @Video1', () => {
  const m = C.videoLine('@Video2', 'Vio', 'motion'), v = C.videoLine('@Video3', 'Vio', 'voicesheet');
  assert.match(m, /^@Video2 is a motion reference of Vio: /); assert.match(v, /^@Video3 is a speaking reference of Vio: /);
  for (const l of [m, v]) { assert.match(l, /only from @Video1/); assert.match(l, /camera/i); assert.ok(!/\n/.test(l)); }
  const base = '@Video1 is a coarse-blockout generation reference.\n@image1 the look.\n\nVio: young woman.\n\n0 to 4 s: she walks.';
  const withM = C.withVideoLines(base, [{ tag: '@Video2', line: m }]); assert.equal(withM, '@Video1 is a coarse-blockout generation reference.\n@image1 the look.\n' + m + '\n\nVio: young woman.\n\n0 to 4 s: she walks.', 'the line joins the first paragraph');
  assert.equal(C.withVideoLines(withM, [{ tag: '@Video2', line: m }]), withM, 'a tag the prompt names already gets no second line');
  assert.equal(C.withVideoLines('one paragraph only', [{ tag: '@Video2', line: m }]), 'one paragraph only\n' + m);
  assert.equal(C.dropVideoLine(withM, m), base, 'removing the line gives the prompt back byte for byte'); assert.equal(C.dropVideoLine(base, m), base);
});


const job = (over = {}) => ({ secs: 15, seconds: 15, blockSecs: 15, refSecs: 15, frames: false, prompt: 'x', video: { label: 'blockout.mp4' }, images: [], audios: [], refVideos: [], audioSecs: 0, ...over });
const rv = (secs, role = 'motion') => ({ label: 'refs/vio-' + role + '.mp4', seconds: secs, role, tag: '@Video2' });

test('D136 Tein: the blockout is the first video, roles go out only with a reference video, a voicesheet gets none', () => {
  const none = genBodies('@Video1 is a coarse-blockout generation reference.', 12, 'k', 'd1', 'u-block', [], [], false);
  assert.deepEqual(none.rest.reference_video, ['u-block']); assert.equal(none.rest.reference_roles, undefined); assert.ok(!('reference_roles' in JSON.parse(JSON.stringify(none.rest))), 'no role field without a reference video: the request of 14 Nov 2026 stays');
  const b = genBodies('@Video1 is a coarse-blockout generation reference.\n@Video2 is a motion reference of Vio.', 12, 'k', 'd1', 'u-block', [], [], false, [{ url: 'u-motion', role: 'motion', tag: '@Video2' }, { url: 'u-voice', role: 'voicesheet', tag: '@Video3' }]);
  assert.deepEqual(b.rest.reference_video, ['u-block', 'u-motion', 'u-voice']); assert.deepEqual(b.mcp.videos, ['u-block', 'u-motion', 'u-voice']);
  assert.deepEqual(b.rest.reference_roles, { '@Video1': 'blockout_coarse', '@Video2': 'motion' }); assert.deepEqual(b.mcp.reference_roles, b.rest.reference_roles);
  assert.equal(genBodies('@Video1 is a fine-blockout generation reference.', 12, 'k', 'd1', 'u-block', [], [], false, [{ url: 'u', role: 'motion', tag: '@Video2' }]).rest.reference_roles['@Video1'], 'blockout_fine');
});

// ---------------------------------------------------------------- through the helper
const up = async (b, slug, name, buf) => { const r = await fetch(`${b.base}/api/characters/${slug}/media?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, json: await r.json() }; };
function project(tag, cast) { const pid = 'zz-vid-' + tag + '-' + process.pid, dir = path.join(ROOT, 'projects', pid); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ v: 1, id: pid, name: 'Reference video test', scene: 'street-pov', created: new Date().toISOString() })); fs.writeFileSync(path.join(dir, 'cast.json'), JSON.stringify(cast, null, 1));
  return { pid, dir, cast: () => JSON.parse(fs.readFileSync(path.join(dir, 'cast.json'), 'utf8')), remove: () => fs.rmSync(dir, { recursive: true, force: true }) }; }


