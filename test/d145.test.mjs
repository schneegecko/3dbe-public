// D145 (24.11.2026): the start screen picks model AND effort for "Build with Claude". Both are the 3DBE default of Settings > Claude
// (one place), Opus · high is preselected while nothing was set, and the build view names the model Claude Code reports at its start.
// "ultracode" is not an effort of the CLI (low, medium, high, xhigh, max) and is refused. A stand-in plays Claude (no model, no network).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startBridge, ROOT } from './helpers.mjs';
import { EFFORTS } from '../lucia/lucia.mjs';

const P = path.join(ROOT, 'projects'), FAKE = path.join(ROOT, 'test', 'fixtures', 'build-fake-claude.mjs'), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(120); } };
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('D145 the start screen: an effort picker beside the model, both the 3DBE default, Opus · high while unset, the model that runs is named', () => {
  const s = rd('start.js');
  assert.match(s, /<select id="stAgentModel"><option value="fable">Fable<\/option><option value="opus">Opus<\/option><option value="sonnet">Sonnet<\/option><option value="haiku">Haiku<\/option><option value="">Account default<\/option><\/select>/);
  const eff = [...(/<select id="stAgentEffort">(.*?)<\/select>/.exec(s) || [, ''])[1].matchAll(/<option value="([a-z]*)">/g)].map((m) => m[1]);
  assert.deepEqual(eff, [...EFFORTS, ''], 'the five levels of the CLI and its default, nothing else');
  assert.doesNotMatch(s, /ultracode/, 'not an effort');
  assert.match(s, /\$\('#stAgentModel'\)\.value = j\.set \? j\.model : 'opus'; \$\('#stAgentEffort'\)\.value = j\.set \? j\.effort : 'high';/);
  assert.match(s, /cdSave = \(\) => api\('\/api\/claude-default', 'POST', cdPick\(\)\)/); assert.match(s, /if \(what === 'start'\) await cdSave\(\);/, 'the build saves the choice first');
  assert.match(s, /what === 'start' \? cdPick\(\) : \{\}/); assert.doesNotMatch(s, /s3dbe-build-model/, 'no second store in the browser');
  assert.match(s, /'Claude is building with ' \+ runOf\(a\)/); assert.match(s, /const m = a\.actual \|\|/);
  const m = rd('tools/mcp/3dbe-mcp.mjs'); assert.match(m, /EFFORTS = \['low', 'medium', 'high', 'xhigh', 'max'\]/); assert.match(m, /effort: \{ type: 'string', enum: EFFORTS/);
});

test('D145 the helper: the effort reaches Claude Code, a wrong one is refused, the reported model is kept', { timeout: 120000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-d145-')), modeF = path.join(tmp, 'mode'), log = path.join(tmp, 'log'), cd = path.join(tmp, 'claude-default.json'), made = [];
  fs.writeFileSync(modeF, 'slow');
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_BUILD_MODE: modeF, FAKE_LOG: log, CLAUDE_DEFAULT_FILE: cd, TEIN_NETWORK: '0', BUILD_MAX_MS: '20000' });
  t.after(async () => { await b.stop(); for (const id of made) fs.rmSync(path.join(P, id), { recursive: true, force: true }); fs.rmSync(tmp, { recursive: true, force: true }); });
  assert.equal((await b.api('/api/claude-default')).json.set, false, 'never set: the page preselects Opus · high');
  const r = await b.api('/api/projects', 'POST', { idea: 'A kite over a harbour, test ' + process.pid, name: 'D145 ' + process.pid }); assert.equal(r.status, 200); const id = r.json.id; made.push(id);
  const go = (body) => b.api(`/api/projects/${id}/build/start`, 'POST', body), st = async () => (await b.api(`/api/projects/${id}/build`)).json.agent;
  for (const bad of ['ultracode', 'extreme', 'HIGH']) { const x = await go({ model: 'opus', effort: bad }); assert.equal(x.status, 400, bad); assert.match(x.json.error, /No such effort/); }
  assert.equal((await b.api('/api/claude-default', 'POST', { model: 'haiku', effort: 'low' })).status, 200); assert.equal((await b.api('/api/claude-default')).json.set, true);
  const x = await go({ model: 'haiku', effort: 'low' }); assert.equal(x.status, 200); assert.equal(x.json.agent.effort, 'low');
  const a = await until(async () => { const v = await st(); return v.actual ? v : null; }); assert.equal(a.actual, 'claude-fake', 'the model Claude Code named at its start'); assert.equal(a.model, 'haiku');
  const argv = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').at(-1)).argv, at = (f) => argv[argv.indexOf(f) + 1];
  assert.equal(at('--model'), 'haiku'); assert.equal(at('--effort'), 'low');
  const lines = fs.readFileSync(path.join(P, id, 'build-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].text, 'model: haiku · effort: low'); assert.match(lines.find((l) => l.kind === 'init').text, /claude-fake · effort low/);
  assert.equal((await b.api(`/api/projects/${id}/build/stop`, 'POST', {})).status, 200);
  const e = await until(async () => { const v = await st(); return !v.running && v.ended ? v : null; }); assert.equal(e.actual, 'claude-fake', 'kept after the end'); assert.equal(e.effort, 'low');
});
