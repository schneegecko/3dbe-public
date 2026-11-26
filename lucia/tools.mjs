// Lucia-SI's scene tools (ADR 0013): the one list both ends use. lucia-mcp.mjs offers exactly these to Claude Code,
// and the helper (lucia/lucia.mjs) checks every call against it. Nothing here can start Generate, a draft, a send,
// a price quote or any other paid path: that is a rule in code (AK35), proven by test/lucia.test.mjs.
//
// kind  read    answered by the helper (or asked of the open editor without changing it)
//       write   applied by the open editor page; all writes of one answer are one undo step there
//       helper  starts one of the free Assist helpers (local render or the user's own Claude Code)
// Times are PLAYBACK seconds, as shown on the editor's timeline.

const SEC = { type: 'number', minimum: 0, maximum: 600 };
const sec = (description) => ({ ...SEC, description });
// the camera change vocabulary of tools/camfix.mjs (the editor's own camera code applies it)
const CAM = {
  lookAt: { type: 'string', maxLength: 60, description: 'aim the camera at this subject (names from get_scene)' },
  closer: { type: 'number', minimum: -3, maximum: 0.9, description: 'move this share of the way toward the subject (0.3 = 30 %, negative = further away)' },
  dolly: { type: 'number', minimum: -50, maximum: 50, description: 'metres forward along the view (negative = back)' },
  truck: { type: 'number', minimum: -50, maximum: 50, description: 'metres to the camera\'s right (negative = left)' },
  rise: { type: 'number', minimum: -50, maximum: 50, description: 'metres up (negative = down; never below 0.15 m)' },
  pan: { type: 'number', minimum: -180, maximum: 180, description: 'degrees to the right (negative = left)' },
  tilt: { type: 'number', minimum: -85, maximum: 85, description: 'degrees up (negative = down)' },
  roll: { type: 'number', minimum: -90, maximum: 90, description: 'degrees of roll added (a Dutch angle)' },
  fov: { type: 'number', minimum: 8, maximum: 140, description: 'the lens as vertical field of view in degrees (smaller = longer lens, tighter)' },
  zoom: { type: 'number', minimum: 0.2, maximum: 8, description: 'tighter by this factor (2 = twice as tight), the camera stays where it is' },
};
const CAM_KEYS = Object.keys(CAM);
export const LANES = { camera: 'Camera fixes', prompt: 'What happens', cine: 'Camera description' };
export const HELPERS = { review: 'Review my shots', write: 'Write what happens', frames: 'Make the frames sheet', prompt_check: 'Check the prompt' };

const f1 = (v) => (Math.round(+v * 10) / 10).toString();
const range = (a) => `${f1(a.a)}–${f1(a.b)} s`;
const camWords = (a) => { const w = [];
  if (a.lookAt) w.push('aim at ' + a.lookAt); if (a.closer) w.push(a.closer > 0 ? 'closer' : 'further away'); if (a.dolly) w.push('dolly ' + (a.dolly > 0 ? 'in ' : 'out ') + f1(Math.abs(a.dolly)) + ' m');
  if (a.truck) w.push('truck ' + (a.truck > 0 ? 'right ' : 'left ') + f1(Math.abs(a.truck)) + ' m'); if (a.rise) w.push((a.rise > 0 ? 'up ' : 'down ') + f1(Math.abs(a.rise)) + ' m');
  if (a.pan) w.push('pan ' + (a.pan > 0 ? 'right ' : 'left ') + f1(Math.abs(a.pan)) + '°'); if (a.tilt) w.push('tilt ' + (a.tilt > 0 ? 'up ' : 'down ') + f1(Math.abs(a.tilt)) + '°');
  if (a.roll) w.push('roll ' + f1(a.roll) + '°'); if (a.fov) w.push('lens ' + f1(a.fov) + '°'); if (a.zoom) w.push('zoom ×' + f1(a.zoom)); return w.join(', '); };

export const TOOLS = Object.freeze([
  { name: 'get_scene', kind: 'read', say: () => 'Lucia reads the scene',
    description: 'Read the open project: length, shots and cuts, camera keys, slow-motion blocks, subjects with the seconds they are on stage, and the notes in the three lanes (camera fixes, what happens, camera description). The editor saves first, so this is what is on screen. Call it before you change anything.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'check_pacing', kind: 'read', say: () => 'Lucia checks the pacing',
    description: 'List shots that are very short (under 0.7 s) or long without a cut, with the average shot length.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'get_prompt_preview', kind: 'read', say: () => 'Lucia reads the prompt preview',
    description: 'Read the parts that will go into the video prompt: the shot list, the "what happens" notes, the look of the whole film and the camera description shot by shot.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'helper_status', kind: 'read', say: (a) => 'Lucia checks on ' + (HELPERS[a.kind] || 'a helper'),
    description: 'How far a helper started with run_helper has got (running, stage, done, notes added, error).',
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['review', 'write', 'frames'] } }, required: ['kind'], additionalProperties: false } },
  { name: 'add_note', kind: 'write', say: (a) => `Lucia adds a note at ${f1(a.a)} s (${LANES[a.lane] || a.lane})`,
    description: 'Add a note on the timeline. lane: "camera" = a camera problem to fix, "prompt" = what happens (goes into the video prompt), "cine" = how the camera looks in that shot.',
    inputSchema: { type: 'object', properties: { lane: { type: 'string', enum: Object.keys(LANES) }, a: sec('start, playback seconds'), b: sec('end, playback seconds'), text: { type: 'string', minLength: 1, maxLength: 2000 } }, required: ['lane', 'a', 'b', 'text'], additionalProperties: false } },
  { name: 'edit_note', kind: 'write', say: (a) => 'Lucia edits a note' + (a.a != null ? ` at ${f1(a.a)} s` : ''),
    description: 'Change a note (id from get_scene): its text, its seconds, or mark it done.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 40 }, text: { type: 'string', minLength: 1, maxLength: 2000 }, a: sec('new start'), b: sec('new end'), done: { type: 'boolean' } }, required: ['id'], additionalProperties: false } },
  { name: 'delete_note', kind: 'write', say: () => 'Lucia deletes a note',
    description: 'Delete a note (id from get_scene).',
    inputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 40 } }, required: ['id'], additionalProperties: false } },
  { name: 'change_camera', kind: 'write', say: (a) => `Lucia changes the camera ${range(a)} (${camWords(a)})`,
    description: 'Change the camera over some seconds with the editor\'s own camera code (it writes camera keys and eases in and out). Covering most of a shot changes the whole shot. Give at least one change.',
    inputSchema: { type: 'object', properties: { a: sec('start, playback seconds'), b: sec('end, playback seconds'), ...CAM }, required: ['a', 'b'], additionalProperties: false } },
  { name: 'set_camera_key', kind: 'write', say: (a) => `Lucia sets a camera key at ${f1(a.at)} s (${camWords(a)})`,
    description: 'Set one camera key at a moment, changed from the camera as it is there. Give at least one change.',
    inputSchema: { type: 'object', properties: { at: sec('playback seconds'), ...CAM }, required: ['at'], additionalProperties: false } },
  { name: 'move_camera_key', kind: 'write', say: (a) => `Lucia moves the camera key at ${f1(a.from)} s to ${f1(a.to)} s`,
    description: 'Move the camera key nearest to "from" (within 0.25 s) to "to".',
    inputSchema: { type: 'object', properties: { from: sec('playback seconds of the key'), to: sec('new playback seconds') }, required: ['from', 'to'], additionalProperties: false } },
  { name: 'delete_camera_key', kind: 'write', say: (a) => `Lucia deletes the camera key at ${f1(a.at)} s`,
    description: 'Delete the camera key nearest to "at" (within 0.25 s).',
    inputSchema: { type: 'object', properties: { at: sec('playback seconds of the key') }, required: ['at'], additionalProperties: false } },
  { name: 'add_cut', kind: 'write', say: (a) => `Lucia adds a cut at ${f1(a.at)} s`,
    description: 'Add a hard cut (a new shot starts here).',
    inputSchema: { type: 'object', properties: { at: sec('playback seconds') }, required: ['at'], additionalProperties: false } },
  { name: 'move_cut', kind: 'write', say: (a) => `Lucia moves the cut at ${f1(a.from)} s to ${f1(a.to)} s`,
    description: 'Move the cut nearest to "from" (within 0.25 s) to "to"; it never passes another cut.',
    inputSchema: { type: 'object', properties: { from: sec('playback seconds of the cut'), to: sec('new playback seconds') }, required: ['from', 'to'], additionalProperties: false } },
  { name: 'delete_cut', kind: 'write', say: (a) => `Lucia removes the cut at ${f1(a.at)} s`,
    description: 'Remove the cut nearest to "at" (within 0.25 s); the two shots join with a short camera move.',
    inputSchema: { type: 'object', properties: { at: sec('playback seconds of the cut') }, required: ['at'], additionalProperties: false } },
  { name: 'set_speed', kind: 'write', say: (a) => +a.speed === 1 ? `Lucia sets normal speed ${range(a)}` : `Lucia sets ${+a.speed < 1 ? 'slow motion' : 'fast motion'} ×${a.speed} ${range(a)}`,
    description: 'Set the playback speed over some seconds: below 1 is slow motion (0.5 = half speed), above 1 is faster, 1 removes the speed blocks there.',
    inputSchema: { type: 'object', properties: { a: sec('start, playback seconds'), b: sec('end, playback seconds'), speed: { type: 'number', minimum: 0.05, maximum: 8 } }, required: ['a', 'b', 'speed'], additionalProperties: false } },
  { name: 'run_helper', kind: 'helper', say: (a) => 'Lucia starts ' + (HELPERS[a.kind] || 'a helper'),
    description: 'Start a free helper of this editor: "review" (looks at a picture of every shot and adds camera-fix notes, takes a few minutes), "write" (writes a "what happens" note for each shot without one), "frames" (one picture with a key frame of every shot), "prompt_check" (checks the prompt parts for conflicts and answers with the issues). Follow the first three with helper_status.',
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: Object.keys(HELPERS) } }, required: ['kind'], additionalProperties: false } },
].map((t) => Object.freeze(t)));

export const toolByName = (n) => TOOLS.find((t) => t.name === String(n || '').replace(/^mcp__lucia__/, '')) || null;
/** what the page and the MCP server see of a tool (no functions) */
export const toolInfo = (t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: t.kind === 'read', destructiveHint: false, openWorldHint: false } });

/** Plain words for the chat: "Lucia adds a note at 3.2 s". Also for Claude Code's own read tools. */
export function sayOf(name, args = {}) { const n = String(name || ''), a = args || {}, t = toolByName(n);
  if (t && /^(mcp__lucia__)?[a-z_]+$/.test(n)) { try { return t.say(a); } catch (e) { return 'Lucia uses ' + t.name; } }
  if (n === 'Read') return 'Lucia reads ' + String(a.file_path || 'a file').split(/[\\/]/).pop();
  if (n === 'Glob') return 'Lucia looks for files' + (a.pattern ? ' (' + String(a.pattern).slice(0, 40) + ')' : '');
  if (n === 'Grep') return 'Lucia searches for "' + String(a.pattern || '').slice(0, 40) + '"';
  return 'Lucia uses ' + n.replace(/^mcp__[^_]+__/, ''); }

/** Check and clean the arguments of a call: { args } or { error } in plain words. Unknown fields are refused. */
export function checkArgs(tool, raw) { const a = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, S = tool.inputSchema, out = {};
  for (const k of Object.keys(a)) if (!S.properties[k]) return { error: `${tool.name} has no field "${k}".` };
  for (const k of S.required || []) if (a[k] == null || a[k] === '') return { error: `${tool.name} needs "${k}".` };
  for (const [k, s] of Object.entries(S.properties)) { const v = a[k]; if (v == null) continue;
    if (s.type === 'number') { const n = +v; if (typeof v === 'boolean' || !isFinite(n)) return { error: `"${k}" must be a number.` }; if (n < s.minimum || n > s.maximum) return { error: `"${k}" must be between ${s.minimum} and ${s.maximum}.` }; out[k] = +n.toFixed(4); }
    else if (s.type === 'string') { const t = String(v).replace(/\s+$/, ''); if (s.enum && !s.enum.includes(t)) return { error: `"${k}" must be one of ${s.enum.join(', ')}.` }; if (t.length < (s.minLength || 0) || t.length > (s.maxLength || 4000)) return { error: `"${k}" is too ${t.length < (s.minLength || 0) ? 'short' : 'long'}.` }; out[k] = t; }
    else if (s.type === 'boolean') { if (typeof v !== 'boolean') return { error: `"${k}" must be true or false.` }; out[k] = v; } }
  if (out.a != null && out.b != null && !(out.b > out.a)) return { error: '"b" must come after "a".' };
  if ((tool.name === 'change_camera' || tool.name === 'set_camera_key') && !CAM_KEYS.some((k) => out[k] != null && out[k] !== 0)) return { error: 'Give at least one camera change (' + CAM_KEYS.join(', ') + ').' };
  if (out.from != null && out.to != null && Math.abs(out.from - out.to) < 0.01) return { error: '"to" is the same as "from".' };
  if (tool.name === 'edit_note' && Object.keys(out).length < 2) return { error: 'Say what to change in the note (text, a, b or done).' };
  return { args: out }; }

// AK35: words that name a paid path. No tool name or description may contain one (test/lucia.test.mjs checks it).
export const PAID_WORDS = /generat|draft|\bsend|quote|finali[sz]|provider|tein|seedream|price|pay|credit|upload|keystore|api key|export|sign.?in|oauth/i;
