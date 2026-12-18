// D135: revise a prompt with Lucia. She proposes, the user decides: the helper answers with a proposal and writes nothing.
// The pure functions (revise-core.js) and the route POST /api/drafts/<id>/revise against the helper with the stand-in Claude Code
// (test/fixtures/lucia-fake-claude.mjs). No model, no network, nothing is sent, nothing is paid. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, startBridge, makeDraft } from '../../../test/helpers.mjs';
import * as R from '../../../revise-core.js';

const FAKE = path.join(ROOT, 'test', 'fixtures', 'lucia-fake-claude.mjs');
const EXAMPLE = fs.readFileSync(path.join(ROOT, 'seedance', 'prompt.txt'), 'utf8').trim();
const REVISED = EXAMPLE.replace('GoPro Hero 12', 'small action camera').replace('iPhone 15 Pro', 'phone');
assert.notEqual(REVISED, EXAMPLE, 'the example prompt names the two products this test replaces');



test('D135 route: a proposal comes back, nothing is written, and what must stay is checked', { timeout: 120000 }, async (t) => {
  const log = path.join(os.tmpdir(), 's3dbe-d135-' + process.pid + '.log');
  const b = await startBridge({ BRIDGE_CLAUDE: FAKE, FAKE_HELPER_RESULT: REVISED + '\n=====\nI replaced two product names.', FAKE_LOG: log });
  t.after(async () => { await b.stop(); fs.rmSync(log, { force: true }); });
  const { id, state } = await makeDraft(b, { approve: {}, ref: false }), dir = path.join(b.drafts, id), promptFile = path.join(dir, 'prompt.txt'), before = fs.readFileSync(promptFile, 'utf8'), ap = fs.readFileSync(path.join(dir, 'approved.json'), 'utf8');
  assert.ok(state.approved, 'the draft is approved');
  const go = (body, headers) => b.api(`/api/drafts/${id}/revise`, 'POST', body, headers);
  // nothing asked, an unknown button, a foreign page
  assert.equal((await go({})).status, 400); assert.equal((await go({ presets: ['nope'] })).status, 400); assert.equal((await go({ ask: '   ' })).status, 400);
  assert.equal((await go({ presets: ['copyright'] }, { origin: '' })).status, 403, 'only the editor page asks Lucia');
  assert.ok(!fs.existsSync(log), 'none of these started a run');
  // a quick button and the user's own words, on the saved prompt
  let r = await go({ presets: ['copyright'], ask: 'no drone brand either' }); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.text, REVISED); assert.equal(r.json.note, 'I replaced two product names.'); assert.deepEqual(r.json.problems, []); assert.equal(r.json.same, false);
  const run = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').pop()), msg = run.argv[run.argv.indexOf('-p') + 1];
  assert.match(msg, /1\. Remove everything a video model can refuse for copyright/); assert.match(msg, /2\. no drone brand either/); assert.ok(msg.includes('<prompt>\n' + EXAMPLE + '\n</prompt>'), 'the saved prompt is what she revises');
  assert.equal(run.argv[run.argv.indexOf('--tools') + 1], 'Read'); assert.ok(run.argv.includes('--strict-mcp-config')); assert.equal(run.argv[run.argv.indexOf('--setting-sources') + 1], '');
  assert.ok(!run.env.some((k) => /^TEIN_|^TOPVIEW_|^ANTHROPIC_API_KEY$/.test(k)), 'no key in her environment');
  // nothing was written: the prompt and the approval are as they were
  assert.equal(fs.readFileSync(promptFile, 'utf8'), before); assert.equal(fs.readFileSync(path.join(dir, 'approved.json'), 'utf8'), ap); assert.ok((await b.api(`/api/drafts/${id}`)).json.approved);
  // the text of the page (not saved yet) is revised when it is sent along; a tag she dropped is named
  r = await go({ presets: ['safe'], prompt: EXAMPLE + '\n@image7 is the hat.' }); assert.equal(r.status, 200); assert.match(r.json.problems.join(' '), /dropped the reference @image7/);
  // a second round revises her proposal, and is still checked against the user's text
  r = await go({ ask: 'shorter', prompt: REVISED, keep: EXAMPLE + '\n@image7 is the hat.' }); assert.match(r.json.problems.join(' '), /@image7/);
  r = await go({ ask: 'again', prompt: REVISED }); assert.equal(r.json.same, true, 'she changed nothing'); assert.deepEqual(r.json.problems, []);
  // shorten names the limit of the provider
  r = await go({ presets: ['shorten'], provider: 'topview' }); assert.equal(r.status, 200);
  assert.match(JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n').pop()).argv.join(' '), new RegExp('at most 5000 characters \\(it has ' + EXAMPLE.length + ' now\\)'));
  // accepting is the page's own save: it ends the approval like every typed change
  r = await b.api(`/api/drafts/${id}/prompt`, 'PUT', REVISED); assert.equal(r.status, 200); assert.equal(r.json.approved, null); assert.equal(r.json.prompt, REVISED);
});

