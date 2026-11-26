#!/usr/bin/env node
// fork (D142): 3DBE headless for Claude Code. An MCP server over stdio (newline-delimited JSON-RPC 2.0), written by hand:
// no SDK, no new dependency. It talks to the local helper (bridge.mjs) over HTTP and calls only the routes in allow.mjs.
// Rights: build, never money. It lists and reads projects, makes a "Build my video" project, starts, follows and stops the
// shut-in "Build with Claude" run (the user's Claude plan), reads stills and the camera project, renders the blockout video,
// prepares a draft and reads its price. Paid sending, the paid switch, keys, sign-ins and deleting stay in the editor.
// Install: claude mcp add --transport stdio 3dbe -- node <3dbe folder>/tools/mcp/3dbe-mcp.mjs   (docs/guides/HEADLESS.md)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { allowed, ID, STILL } from './allow.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VERSION = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '0.0.0'; } catch (e) { return '0.0.0'; } })();
const BRIDGE = String(process.env.BRIDGE_URL || 'http://127.0.0.1:5812').replace(/\/+$/, '');
const log = (...a) => process.stderr.write('[3dbe-mcp] ' + a.join(' ') + '\n');   // fork (D142): stdout carries MCP messages only

// fork (D142): initialize answers with the client's version when it is one of these, else the newest initialize version.
// 2026-07-28 has no initialize; its clients ask server/discover, which lists all of them.
const VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], INIT_LATEST = '2025-11-25';
const LENS = [10, 15, 20, 30], LOOKS = ['neutral', 'sketch', 'depth', 'normal'], MODELS = ['', 'fable', 'opus', 'sonnet', 'haiku'], EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];   // fork (D145): effort as in Settings > Claude
const DOWN = `3DBE is not running (no answer from its helper at ${BRIDGE}). Start 3DBE first: "node serve.mjs" in the 3DBE folder, or double-click "Start 3DBE.cmd" in the portable folder. Then try again.`;

class ToolError extends Error {}
const fail = (m) => { throw new ToolError(m); };

// ---- the helper, through the allowlist only
async function bridge(method, pathname, { body, query, raw } = {}) {
  if (!allowed(method, pathname, query || {})) fail(`Refused: ${method} ${pathname} is not part of the headless API. Nothing was sent or charged.`);
  const qs = query && Object.keys(query).length ? '?' + new URLSearchParams(query) : '';
  let r; try {
    // fork (D142): no Origin header (this is not the editor page); x-3dbe-agent names the caller for the helper
    r = await fetch(BRIDGE + pathname + qs, { method, headers: { 'x-3dbe-agent': '1', ...(body != null ? { 'content-type': 'application/json' } : {}) }, body: body == null ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  } catch (e) { const c = e && (e.cause && e.cause.code || e.code); if (c === 'ECONNREFUSED' || c === 'ECONNRESET' || c === 'ENOTFOUND' || c === 'UND_ERR_CONNECT_TIMEOUT' || /fetch failed/.test(String(e && e.message))) fail(DOWN); if (e && e.name === 'TimeoutError') fail('The 3DBE helper did not answer within 60 s. It may be busy; try again.'); throw e; }
  if (raw && r.ok) return { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' };
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) { const msg = (j && j.error) || t.slice(0, 300) || 'HTTP ' + r.status;
    if (r.status === 403 && /only available from the editor page/.test(msg)) fail('The 3DBE helper lets only the editor page do this in this version of 3DBE. Open the scene in 3DBE and use the button there. Nothing was started, sent or charged.');
    fail(msg + ` (HTTP ${r.status})`); }
  return j;
}
const pid = (a, k = 'project_id') => { const v = String((a || {})[k] ?? ''); if (!ID.test(v)) fail(`${k} must be a project id like "my-scene" (lowercase letters, digits, dashes). Use list_projects to see them.`); return v; };
const did = (a) => { const v = String((a || {}).draft_id ?? ''); if (!ID.test(v)) fail('draft_id must be a draft id like "d20261123-142233". Use list_drafts to see them.'); return v; };
const text = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] });
const lean = (s) => { if (!s || typeof s !== 'object') return s; const o = { ...s }; if (o.request && typeof o.request === 'object') { o.request = { ...o.request }; delete o.request.project; } delete o.files; return o; };   // the camera project is read with get_camera_project

// ---- the tools. Each description says what it costs; none mentions or reaches a paid route.
const S = (props = {}, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const P_ID = { type: 'string', description: 'Project id, from list_projects.' }, D_ID = { type: 'string', description: 'Draft id, from list_drafts or prepare_draft.' };
const RO = { readOnlyHint: true, openWorldHint: false }, RW = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
export const TOOLS = [
  { name: 'status', description: 'Checks that 3DBE runs and returns its version, whether the network is on and which prompt writer is set. Reads only. No money.', annotations: RO, inputSchema: S(),
    run: async () => { const i = await bridge('GET', '/api/info'); return text({ running: true, version: i.version, commit: i.commit, root: i.root, network: i.network, promptWriter: i.promptWriter, defaultProvider: i.defaultProvider, editor: 'http://localhost:5811/' }); } },
  { name: 'list_projects', description: 'Lists the scenes (projects) of 3DBE with name, built state and whether they have a camera project. Reads only. No money.', annotations: RO, inputSchema: S(),
    run: async () => text(await bridge('GET', '/api/projects')) },
  { name: 'create_video_project', description: 'Makes a new "Build my video" project from an idea and a take length of 10, 15, 20 or 30 s (default 15). Writes only the new project folder. No money.', annotations: RW,
    inputSchema: S({ idea: { type: 'string', description: 'What happens in the video, in plain words (up to 4000 characters).' }, seconds: { type: 'integer', enum: LENS, default: 15, description: 'Take length in seconds.' }, name: { type: 'string', description: 'Optional project name (up to 60 characters). Default: the first words of the idea.' }, styles: { type: 'array', items: { type: 'string' }, description: 'Optional style words (up to 12), like the chips on the start screen.' } }, ['idea']),
    run: async (a) => { const idea = String(a.idea || '').trim(); if (!idea) fail('idea is empty. Say what happens in the video.'); const seconds = a.seconds == null ? 15 : +a.seconds; if (!LENS.includes(seconds)) fail('seconds must be 10, 15, 20 or 30.');
      const chips = Array.isArray(a.styles) ? a.styles.map(String).slice(0, 12) : [];
      const r = await bridge('POST', '/api/projects', { body: { idea: idea.slice(0, 4000), chips, seconds, ...(a.name ? { name: String(a.name).slice(0, 60) } : {}) } });
      return text({ ...r, seconds, next: 'start_build with this project_id, then get_build until agent.ended and project.built.' }); } },
  { name: 'get_build', description: 'Reads the build state of a project: take length, progress, beats, stills so far and the Claude run (running, last step, error). Reads only. No money.', annotations: RO, inputSchema: S({ project_id: P_ID }, ['project_id']),
    run: async (a) => text(await bridge('GET', `/api/projects/${pid(a)}/build`)) },
  { name: 'start_build', description: 'Starts "Build with Claude" for a "Build my video" project: one shut-in Claude Code run that changes only this project folder. Uses your Claude plan. No money.', annotations: RW,
    inputSchema: S({ project_id: P_ID, model: { type: 'string', enum: MODELS, default: '', description: 'Model for the run; "" is the 3DBE default from Settings > Claude.' }, effort: { type: 'string', enum: EFFORTS, description: 'Effort for the run; left out, the 3DBE default from Settings > Claude.' } }, ['project_id']),
    run: async (a) => { const m = a.model == null ? '' : String(a.model); if (!MODELS.includes(m)) fail('model must be "", "fable", "opus", "sonnet" or "haiku".'); if (a.effort != null && !EFFORTS.includes(String(a.effort))) fail('effort must be low, medium, high, xhigh or max.');
      return text(await bridge('POST', `/api/projects/${pid(a)}/build/start`, { body: { model: m, ...(a.effort != null ? { effort: String(a.effort) } : {}) } })); } },
  { name: 'stop_build', description: 'Stops the running "Build with Claude" run of a project. What it made so far is kept. No money.', annotations: RW, inputSchema: S({ project_id: P_ID }, ['project_id']),
    run: async (a) => text(await bridge('POST', `/api/projects/${pid(a)}/build/stop`, { body: {} })) },
  { name: 'get_still', description: 'Returns one still picture of a project (a name from get_build stills, like "t003.20.png"). Reads only. No money.', annotations: RO,
    inputSchema: S({ project_id: P_ID, name: { type: 'string', description: 'Still file name from get_build, e.g. t003.20.png.' } }, ['project_id', 'name']),
    run: async (a) => { const id = pid(a), n = String(a.name || ''); if (!STILL.test(n)) fail('name must be a still name from get_build, like "t003.20.png".');
      const r = await bridge('GET', `/api/projects/${id}/stills/${n}`, { raw: true }); return { content: [{ type: 'image', data: r.buf.toString('base64'), mimeType: /png/i.test(n) ? 'image/png' : 'image/jpeg' }, { type: 'text', text: `${id}/stills/${n}, ${r.buf.length} bytes` }] }; } },
  { name: 'get_camera_project', description: 'Reads the camera project of a scene (editor-project.json: shots, camera moves, take). Reads only. No money.', annotations: RO, inputSchema: S({ project_id: P_ID }, ['project_id']),
    run: async (a) => text(await bridge('GET', `/api/projects/${pid(a)}/editor-project.json`)) },
  { name: 'get_beats', description: 'Reads the beats of a scene: what the film shows when. Reads only. No money.', annotations: RO, inputSchema: S({ project_id: P_ID }, ['project_id']),
    run: async (a) => text(await bridge('GET', `/api/projects/${pid(a)}/beats`)) },
  { name: 'start_export', description: 'Renders the blockout video of a scene on this computer (looks: neutral, sketch, depth, normal), optionally one take window. Local render only. No money.', annotations: RW,
    inputSchema: S({ project_id: P_ID, look: { type: 'string', enum: LOOKS, default: 'neutral' }, window: { type: 'object', properties: { start: { type: 'number', minimum: 0 }, len: { type: 'number', minimum: 1 } }, required: ['start', 'len'], additionalProperties: false, description: 'Optional cut in seconds; leave out for the whole take.' } }, ['project_id']),
    run: async (a) => { const look = a.look == null ? 'neutral' : String(a.look); if (!LOOKS.includes(look)) fail('look must be neutral, sketch, depth or normal.'); let w = null;
      if (a.window != null) { const s = +a.window.start, l = +a.window.len; if (!isFinite(s) || !isFinite(l) || s < 0 || l < 1) fail('window is { start: seconds >= 0, len: seconds >= 1 }.'); w = { start: s, len: l }; }
      return text(await bridge('POST', `/api/projects/${pid(a)}/job/export`, { body: { look, ...(w ? { window: w } : {}) } })); } },
  { name: 'get_export', description: 'Reads the state of the blockout render of a scene and, when it is done, where the video file is. Reads only. No money.', annotations: RO, inputSchema: S({ project_id: P_ID }, ['project_id']),
    run: async (a) => { const id = pid(a), j = await bridge('GET', `/api/projects/${id}/job/export`); if (j && j.finished && !j.error && j.look) { let root = null; try { root = (await bridge('GET', '/api/info')).root; } catch (e) {}
      j.file = root ? path.join(root, 'projects', id, 'exports', j.look + '.mp4') : `projects/${id}/exports/${j.look}.mp4`; j.url = `${BRIDGE}/api/projects/${id}/export/${j.look}.mp4`; } return text(j); } },
  { name: 'list_drafts', description: 'Lists the drafts (video generation drafts) with step, look, length and result state. Reads only. No money.', annotations: RO, inputSchema: S(),
    run: async () => text(await bridge('GET', '/api/drafts')) },
  { name: 'prepare_draft', description: 'Prepares a draft for a scene: the request from its camera project and a line about the video, then the prompt (written locally or by your Claude plan). No money.', annotations: RW,
    inputSchema: S({ project_id: P_ID, general: { type: 'string', description: 'One or two lines about the video (what it is, the mood).' }, look: { type: 'string', enum: LOOKS, default: 'sketch', description: 'The blockout look the reference uses.' }, seconds: { type: 'number', minimum: 4, maximum: 30, description: 'Take length; default: the project\'s length.' }, write_prompt: { type: 'boolean', default: true, description: 'Also write the prompt now.' } }, ['project_id', 'general']),
    run: async (a) => { const id = pid(a), general = String(a.general || '').trim(); if (!general) fail('general is empty. Write a line about the video.'); const look = a.look == null ? 'sketch' : String(a.look); if (!LOOKS.includes(look)) fail('look must be neutral, sketch, depth or normal.');
      const b = await bridge('GET', `/api/projects/${id}/build`); if (!b || !b.project) fail(`There is no project "${id}". Use list_projects.`);
      let secs = a.seconds == null ? +b.seconds || 30 : +a.seconds; if (!isFinite(secs) || secs < 4 || secs > 30) fail('seconds must be 4 to 30.');
      let project = {}; try { project = await bridge('GET', `/api/projects/${id}/editor-project.json`) || {}; } catch (e) { if (e instanceof ToolError && /not there|HTTP 404/.test(e.message)) project = {}; else throw e; }
      const req = { v: 1, kind: 'seedance-draft-request', look, take: { seconds: +secs.toFixed(3), fps: 24, draftResolution: '480p' }, window: null, directions: { general, scenes: [] }, answer: 'write prompt.txt into this folder (see DRAFT-FLOW.md)', characters: [], script: 'script.json', references: 'refs.json', projectId: id, page: id === 'street-pov' ? 'index.html' : `projects/${id}/index.html`, project, madeBy: 'headless (D142)' };
      let st = await bridge('POST', '/api/drafts', { body: req }); if (a.write_prompt !== false) st = await bridge('POST', `/api/drafts/${st.id}/prompt`, { body: {} });
      return text({ ...lean(st), next: 'get_draft until the prompt is there, then get_quote. The paid step stays with you in the editor.' }); } },
  { name: 'get_draft', description: 'Reads a draft: its step, prompt, references, the prompt writer and, after a run in the editor, its result. Reads only. No money.', annotations: RO, inputSchema: S({ draft_id: D_ID }, ['draft_id']),
    run: async (a) => text(lean(await bridge('GET', `/api/drafts/${did(a)}`))) },
  { name: 'get_quote', description: 'Reads the price a video generation of this draft would cost at a provider, and what blocks it. Reads a price only, charges nothing. No money.', annotations: RO,
    inputSchema: S({ draft_id: D_ID, provider: { type: 'string', description: 'Provider id (default: the one the draft is set for, else tein).' } }, ['draft_id']),
    run: async (a) => { const q = a.provider ? { provider: String(a.provider) } : {}; if (q.provider && !/^[a-z0-9-]{1,30}$/.test(q.provider)) fail('provider must be a provider id like "tein".');
      return text({ ...(await bridge('GET', `/api/drafts/${did(a)}/quote`, { query: q })), note: 'This is a price, nothing was charged. Generating stays with you in the 3DBE editor: approve, switch on, look at this price, confirm.' }); } },
];

// ---- JSON-RPC 2.0 over stdio, one message per line
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const reply = (id, result) => out({ jsonrpc: '2.0', id, result });
const error = (id, code, message) => out({ jsonrpc: '2.0', id, error: { code, message } });
const listed = () => TOOLS.map(({ run, ...t }) => t);

async function handle(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') { if (m && m.id != null) error(m.id, -32600, 'Invalid Request'); else if (Array.isArray(m)) error(null, -32600, 'Batches are not supported'); return; }
  const isReq = m.id !== undefined && m.id !== null, p = m.params || {};
  if (!isReq) return;   // notifications (initialized, cancelled, ...) need no answer
  switch (m.method) {
    case 'initialize': { const v = VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : INIT_LATEST;
      return reply(m.id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: '3dbe', title: '3DBE blockout editor', version: VERSION }, instructions: 'Builds blockout scenes in the local 3DBE app. Every tool is free of money; paid video generation stays with the user in the 3DBE editor.' }); }
    case 'server/discover': return reply(m.id, { resultType: 'complete', supportedVersions: VERSIONS, capabilities: { tools: { listChanged: false } }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: '3dbe', version: VERSION } } });
    case 'ping': return reply(m.id, { resultType: 'complete' });
    case 'tools/list': return reply(m.id, { resultType: 'complete', tools: listed() });
    case 'tools/call': { const t = TOOLS.find((x) => x.name === p.name); if (!t) return error(m.id, -32602, 'Unknown tool: ' + String(p.name).slice(0, 60));
      try { const r = await t.run(p.arguments && typeof p.arguments === 'object' ? p.arguments : {}); return reply(m.id, { resultType: 'complete', ...r, isError: false }); }
      catch (e) { if (!(e instanceof ToolError)) log(t.name + ':', String(e && e.stack || e)); return reply(m.id, { resultType: 'complete', content: [{ type: 'text', text: e instanceof ToolError ? e.message : 'Internal error: ' + String(e && e.message || e) }], isError: true }); } }
    default: return error(m.id, -32601, 'Method not found: ' + m.method.slice(0, 60));
  }
}

const same = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (same(path.resolve(process.argv[1] || ''), fileURLToPath(import.meta.url))) {   // fork (D142): a test may import TOOLS without starting the loop
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; let m; try { m = JSON.parse(line); } catch (e) { error(null, -32700, 'Parse error'); continue; } handle(m).catch((e) => log('handler:', String(e && e.stack || e))); } });
  process.stdin.on('end', () => process.exit(0));
  log(`3DBE MCP ${VERSION} on stdio, helper ${BRIDGE}`);
}
