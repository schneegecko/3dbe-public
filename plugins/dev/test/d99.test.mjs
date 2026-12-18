// D99: no start folder saved for this computer means its default start folder (Christian, 21.11.2026: "Vorgabe je Rechner").
// Before, the default was only grey placeholder text: Generate with ComfyUI after a Settings save without a folder had nothing
// to start from and stopped with "not set up" (a dead end on high-angle-2, 21.11. 22:00).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), '3dbe-d99-'));
process.env.STREET_POV_CONFIG_DIR = dir;
const C = await import('../providers/comfyui.mjs');
const put = (j) => fs.writeFileSync(path.join(dir, 'local-platforms.json'), JSON.stringify(j));
const layout = (name) => { const r = fs.mkdtempSync(path.join(os.tmpdir(), name)); fs.mkdirSync(path.join(r, 'ComfyUI', 'venv', 'Scripts'), { recursive: true });
  fs.writeFileSync(path.join(r, 'ComfyUI', 'venv', 'Scripts', 'python.exe'), ''); fs.writeFileSync(path.join(r, 'ComfyUI', 'main.py'), ''); return fs.realpathSync(r); };
const dflt = layout('3dbe-d99-default-'), mine = layout('3dbe-d99-saved-');
C.ROOT_DEFAULTS['d99-pc'] = dflt;

test('D99: the start folder falls back to the default of this computer; a saved one wins; an unknown computer has none', () => {
  put({ comfyui: { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 ULTRA V3', roots: {}, reserveVram: 5 } });
  let c = C.readConfig([], 'd99-pc'); assert.equal(c.root, dflt); assert.equal(c.rootFrom, 'default');
  assert.equal(C.localAuth([], 'd99-pc').set, true, 'ready: Generate can start ComfyUI');
  put({ comfyui: { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 ULTRA V3', roots: { 'd99-pc': mine } } });
  c = C.readConfig([], 'd99-pc'); assert.equal(c.root, mine); assert.equal(c.rootFrom, 'saved');
  c = C.readConfig([], 'someone-elses-pc'); assert.equal(c.root, null); assert.equal(C.localAuth([], 'someone-elses-pc').set, false, 'no folder known: not set up');
});

test('D99: nothing saved yet still starts from the defaults (address 127.0.0.1:8190, ULTRA V3, this computer\'s folder)', () => {
  fs.rmSync(path.join(dir, 'local-platforms.json'), { force: true });
  const c = C.readConfig([], 'd99-pc'); assert.equal(c.address, 'http://127.0.0.1:8190'); assert.equal(c.root, dflt); assert.equal(c.saved, false);
  assert.equal(C.localAuth([], 'd99-pc').set, true);
});

test('D99 (review F8): a saved folder that is gone does not fall back to the default; the reason is shown', () => {
  const gone = path.join(os.tmpdir(), '3dbe-d99-saved-gone-' + process.pid);
  put({ comfyui: { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 ULTRA V3', roots: { 'd99-pc': gone } } });
  const c = C.readConfig([], 'd99-pc'); assert.equal(c.root, null, 'not the default'); assert.equal(c.rootFrom, 'saved'); assert.ok(c.rootError, 'the reason is there');
  assert.equal(C.localAuth([], 'd99-pc').set, false, 'not set up: Generate starts nothing');
});

test('D99: a default folder that is not there on this computer is not offered (no false "ready")', () => {
  C.ROOT_DEFAULTS['d99-gone'] = path.join(os.tmpdir(), '3dbe-d99-not-there-' + process.pid);
  assert.equal(C.readConfig([], 'd99-gone').root, null); assert.equal(C.localAuth([], 'd99-gone').set, false);
});
