// D146 (24.11.2026): Fable joins the model choice of "Build with Claude", Settings > Claude and the MCP tool start_build.
// The value is the Claude Code alias "fable" (CLI 2.1.329: latest_per_family fable = claude-fable-5-2), like opus, sonnet, haiku.
// A stand-in plays Claude (no model, no network).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startBridge, ROOT } from './helpers.mjs';
import { BUILD_MODELS, sceneBuildArgs, sceneBuildProblems, helperArgs, helperFiles } from '../lucia/lucia.mjs';

const P = path.join(ROOT, 'projects'), FAKE = path.join(ROOT, 'test', 'fixtures', 'build-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(120); } };
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('D146 Fable is offered on every page that picks the model', () => {
  assert.ok(BUILD_MODELS.includes('fable'));
  assert.match(rd('start.js'), /<option value="fable">Fable<\/option><option value="opus">Opus<\/option>/);
  assert.match(rd('start.js'), /fable: 'Fable'/, 'the build view names it while Claude Code has not reported yet');
  assert.match(rd('tein-ui.js'), /\['fable', 'Fable'\], \['opus', 'Opus'\]/);
  assert.match(rd('tools/mcp/3dbe-mcp.mjs'), /MODELS = \['', 'fable', 'opus', 'sonnet', 'haiku'\]/);
});

test('D146 a Fable run stays shut in, and the helper takes Fable as its default too', () => {
  const f = helperFiles(path.join(os.tmpdir(), 's3dbe-d146-helper')), args = sceneBuildArgs('a-kite-test', 'build it', { ...f, model: 'fable', effort: 'high' });
  assert.equal(args[args.indexOf('--model') + 1], 'fable'); assert.deepEqual(sceneBuildProblems(args, 'a-kite-test'), []);
  const h = helperArgs('json', 'x', { ...f, model: 'fable' }); assert.equal(h[h.indexOf('--model') + 1], 'fable');
  const bad = sceneBuildArgs('a-kite-test', 'build it', { ...f, model: 'claude-fable-5-2' }); assert.ok(sceneBuildProblems(bad, 'a-kite-test').some((x) => /^model /.test(x)), 'only the aliases, no free model ids');
});

test('D146 the bridge: Fable as the 3DBE default reaches Claude Code', { timeout: 120000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d146-')), modeF = path.join(tmp, 'mode'), log = path.join(tmp, 'log'), cd = path.join(tmp, 'claude-default.json'), made = [];
  fs.writeFileSync(modeF, 'slow');
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_BUILD_MODE: modeF, FAKE_LOG: log, CLAUDE_DEFAULT_FILE: cd, TEIN_NETWORK: '0', BUILD_MAX_MS: '20000' });
  t.after(async () => { await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); fs.rmSync(tmp, { recursive: true, force: true }); });
  assert.ok((await b.api('/api/claude-default')).json.models.includes('fable'));
  assert.equal((await b.api('/api/claude-default', 'POST', { model: 'fable', effort: 'high' })).status, 200); assert.equal((await b.api('/api/claude-default')).json.model, 'fable');
  const r = await b.api('/api/projects', 'POST', { idea: 'A kite over a harbour, test ' + process.pid, name: 'D146 ' + process.pid }); assert.equal(r.status, 200); const id = r.json.id; made.push(id);
  const x = await b.api(`/api/projects/${id}/build/start`, 'POST', {}); assert.equal(x.status, 200); assert.equal(x.json.agent.model, 'fable');
  await until(async () => (await b.api(`/api/projects/${id}/build`)).json.agent.actual);
  const argv = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').at(-1)).argv; assert.equal(argv[argv.indexOf('--model') + 1], 'fable');
  assert.equal(fs.readFileSync(path.join(P, id, 'build-log.jsonl'), 'utf8').split('\n')[0] && JSON.parse(fs.readFileSync(path.join(P, id, 'build-log.jsonl'), 'utf8').split('\n')[0]).text, 'model: fable · effort: high');
  assert.equal((await b.api(`/api/projects/${id}/build/stop`, 'POST', {})).status, 200);
  await until(async () => { const v = (await b.api(`/api/projects/${id}/build`)).json.agent; return !v.running && v.ended; });
});
