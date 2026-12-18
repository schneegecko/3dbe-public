// Two editions from one core (D148, ADR 0021): the helper with 3DBE dev from plugins/dev/. The core's repo tests the
// helper without any plugin (test/editions.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startBridge, makeDraft } from '../../../test/helpers.mjs';


test('with 3DBE dev: the helper names the plugin\'s browser module, and the local provider names itself for the draft page', async (t) => {
  const b = await startBridge({ S3DBE_NO_PLUGINS: '' }); t.after(() => b.stop());
  assert.deepEqual((await b.api('/api/info')).json.pluginUi, ['/plugins/dev/platforms-ui.js?v=' + JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'plugin.json'), 'utf8')).version]);
  const L = (await b.api('/api/providers')).json, c = L.providers.find((p) => p.id === 'comfyui');
  assert.equal(c.mode, 'local'); assert.equal(c.ui.name, 'ComfyUI'); assert.deepEqual(c.ui.grid, { fps: 24, step: 17, off: 5, min: 124, max: 362 });
});

test('AK3 with 3DBE dev: the order of v0.16.1, the export package last, the first is the default', async (t) => {
  const b = await startBridge({ S3DBE_NO_PLUGINS: '' }); t.after(() => b.stop());
  const L = (await b.api('/api/providers')).json;
  assert.deepEqual(L.providers.map((p) => p.id), ['higgsfield', 'topview', 'tein', 'comfyui', 'magnific', 'openart', 'export']);
  assert.equal(L.default, 'higgsfield');
});
