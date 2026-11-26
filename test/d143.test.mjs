// D143: the default Claude model and effort (Settings > Claude) for the runs 3DBE starts itself: Build with Claude and the
// helpers' checks. '' = the account's own default. The shut-in check accepts a known effort and refuses an unknown one.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startBridge } from './helpers.mjs';
import { sceneBuildArgs, sceneBuildProblems, helperArgs, helperFiles, EFFORTS, BUILD_MODELS } from '../lucia/lucia.mjs';

test('D143 the command lines carry the model and the effort, and the check refuses an unknown effort', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d143-')), o = helperFiles(tmp), at = (a, f) => a[a.indexOf(f) + 1];
  const a = sceneBuildArgs('my-scene', 'hi', { ...o, model: 'opus', effort: 'high' });
  assert.equal(at(a, '--model'), 'opus'); assert.equal(at(a, '--effort'), 'high'); assert.deepEqual(sceneBuildProblems(a, 'my-scene'), []);
  assert.equal(sceneBuildArgs('my-scene', 'hi', { ...o, model: '' }).includes('--effort'), false, 'no effort named: the CLI default');
  assert.notDeepEqual(sceneBuildProblems(a.map((x) => (x === 'high' ? 'ultra' : x)), 'my-scene'), [], 'an unknown effort');
  assert.notDeepEqual(sceneBuildProblems([...a, '--effort', 'low'], 'my-scene'), [], 'the effort given twice');
  const h = helperArgs('json', 'x', { ...o, model: 'opus', effort: 'max' }); assert.equal(at(h, '--model'), 'opus'); assert.equal(at(h, '--effort'), 'max');
  const h0 = helperArgs('json', 'x', o); assert.equal(at(h0, '--model'), 'sonnet', 'no default set: the helpers keep Sonnet'); assert.equal(h0.includes('--effort'), false);
  assert.equal(at(helperArgs('json', 'x', { ...o, model: 'gpt', effort: 'ultra' }), '--model'), 'sonnet', 'an unknown model falls back');
  assert.deepEqual(BUILD_MODELS, ['', 'fable', 'opus', 'sonnet', 'haiku']); assert.deepEqual(EFFORTS, ['low', 'medium', 'high', 'xhigh', 'max']);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('D143 the helper keeps the default in a file outside the project and sets it only from the page', { timeout: 30000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d143b-')), f = path.join(tmp, 'claude-default.json');
  const b = await startBridge({ TEIN_NETWORK: '0', CLAUDE_DEFAULT_FILE: f }); t.after(async () => { await b.stop(); fs.rmSync(tmp, { recursive: true, force: true }); });
  let r = await b.api('/api/claude-default'); assert.equal(r.status, 200); assert.equal(r.json.model, ''); assert.equal(r.json.effort, ''); assert.deepEqual(r.json.models, BUILD_MODELS);
  r = await b.api('/api/claude-default', 'POST', { model: 'opus', effort: 'high' }); assert.equal(r.status, 200); assert.equal(r.json.model, 'opus');
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).effort, 'high'); assert.equal((await b.api('/api/claude-default')).json.effort, 'high');
  for (const bad of [{ model: 'gpt' }, { model: 'opus', effort: 'ultra' }]) assert.equal((await b.api('/api/claude-default', 'POST', bad)).status, 400);
  const foreign = await b.api('/api/claude-default', 'POST', { model: 'haiku' }, { origin: 'https://example.com' });
  assert.equal(foreign.status, 403, 'a foreign page cannot set it'); assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).model, 'opus');
});
