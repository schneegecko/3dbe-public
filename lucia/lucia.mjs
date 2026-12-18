// Lucia-SI backend (ADR 0013, AK32 to AK35). Each chat turn starts Claude Code headless on the user's own login, isolated
// from the user's settings, hooks, plugins and CLAUDE.md, in a working folder outside the repo, resuming the project's
// conversation by session id. Her scene tools come from lucia-mcp.mjs; every write goes to the open editor page as an
// "op" and comes back as an "ack". The page talks to /api/lucia/<project>/... (editor origin only, ADR 0008); the MCP
// server talks to /api/lucia-tool/<tool> with a random key per turn, which the helper refuses on every other route.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TOOLS, toolByName, checkArgs, sayOf, HELPERS } from './tools.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MODELS = ['sonnet', 'opus'];
/** D29: the effort levels each model takes. Source: Claude Code 2.1.329 `--help` (low, medium, high, xhigh, max) and its own
 * model list (Agent SDK supportedModels(), 20.11.2026: Sonnet 5.5 and Opus 5.5 both take all five); a real Sonnet turn at
 * max ran without a warning, an unknown level is only warned about and silently dropped by the CLI, so this list refuses it. */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
export const MODEL_EFFORTS = { sonnet: EFFORTS, opus: EFFORTS }, DEFAULT_EFFORT = 'medium';
/** D30: "/compact" (typed or the held button) compacts her session; what the summary must keep, as Faderline's Merkzettel */
export const COMPACT_KEEP = 'Keep word for word: open tasks with their state, decisions with their reasons, shot, cut and note times, note ids, the user\'s last instructions and the next step. Shorten tool output and finished steps.';
export const isCompact = (t) => /^\s*\/compact(\s|$)/.test(String(t || ''));
export const READ_TOOLS = ['Read', 'Glob', 'Grep'];   // Claude Code's own tools: reading inside the working folders only
export const DENY_TOOLS = ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch', 'Task', 'Agent', 'Skill'];
export const MCP_TOOLS = TOOLS.map((t) => 'mcp__lucia__' + t.name);
const JOB = { review: 'review', write: 'promptall', frames: 'frames' };
const opMs = () => +process.env.LUCIA_OP_MS || 10000, turnMs = () => +process.env.LUCIA_TURN_MS || 10 * 60 * 1000;
const rand = (n) => crypto.randomBytes(n).toString('hex');
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ''));
const httpErr = (status, message) => Object.assign(new Error(message), { status });

/** Lucia's own folder, outside the repo so no CLAUDE.md of the project can load: LUCIA_HOME, else the platform's app-data folder. */
export function luciaHome(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.LUCIA_HOME) return path.resolve(env.LUCIA_HOME);
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), '3dbe', 'lucia');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', '3dbe', 'lucia');
  return path.join(env.XDG_STATE_HOME || path.join(home, '.local', 'state'), '3dbe', 'lucia');
}

// ADR 0021: every provider the helper knows removes its own variables (<ID>_...); the core knows Tein, the bridge adds the plugins' at start
const PREFIXES = new Set(['TEIN']);
export function addSecretPrefixes(ids) { for (const id of ids || []) if (/^[a-z][a-z0-9]{1,30}$/i.test(String(id))) PREFIXES.add(String(id).toUpperCase()); }
/** The environment of her process: the user's own login, never a key. Removes CLAUDE*, the Anthropic key and token, and the
 * provider secrets this helper may hold; turns the claude.ai connectors off (measured in Faderline, B0.2). */
export function luciaEnv(base = process.env) { const env = { ...base };
  for (const k of Object.keys(env)) if (/^CLAUDE/i.test(k) || /^ANTHROPIC_(API_KEY|AUTH_TOKEN)$/i.test(k) || PREFIXES.has(k.split('_')[0].toUpperCase()) && k.includes('_') || /(_API_KEY|_SECRET|_TOKEN|PASSWORD)$/i.test(k) || /TOKEN|SECRET|PASSW|CREDENTIAL|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY/i.test(k) /* fork (D130): anywhere in the name, e.g. META_PAGE_TOKEN_VIO (found 22.11.2026) */) delete env[k];
  for (const k of Object.keys(env)) if (/:\/\/[^/\s:@]+:[^/\s@]+@/.test(String(env[k]))) delete env[k];   // fork (D130 review): an address with a user and a password in it, e.g. DATABASE_URL or a proxy
  env.ENABLE_CLAUDEAI_MCP_SERVERS = 'false'; return env; }

/** The two skills she may read. Each: LUCIA_SKILL_KAMERA / LUCIA_SKILL_SEEDANCE, else local-config.json { lucia: { skills: { kameraBlockout, seedance } } },
 * else ~/.claude/skills/<name> (links resolved). "off" leaves one out; a missing folder is skipped. */
export function skillDirs(root, env = process.env, home = os.homedir()) { const L = ((readJ(path.join(root, 'local-config.json')) || {}).lucia || {}).skills || {};
  const find = (ek, ck, name) => { if (env[ek] === 'off' || L[ck] === false || L[ck] === 'off') return null; for (const c of [env[ek], L[ck], path.join(home, '.claude', 'skills', name)]) { if (!c) continue; try { const r = fs.realpathSync(c); if (fs.statSync(r).isDirectory()) return r; } catch (e) {} } return null; };
  return { kameraBlockout: find('LUCIA_SKILL_KAMERA', 'kameraBlockout', 'kamera-blockout'), seedance: find('LUCIA_SKILL_SEEDANCE', 'seedance', 'cinema-worldbuilder-pro-dan_kieft_sd2.5') }; }

/** The command line of one turn. `has(flag)` says whether this Claude Code knows a flag (from its --help); the isolation core
 * (--setting-sources, --tools, --strict-mcp-config) is passed always, so an old CLI fails closed instead of running open. */
export function buildArgs(o) { const has = o.has || (() => true), a = ['-p', '--output-format', 'stream-json', '--verbose'];
  if (has('--include-partial-messages')) a.push('--include-partial-messages');   // text deltas for streaming
  if (has('--include-hook-events')) a.push('--include-hook-events');             // a hook that runs shows up, and the turn is stopped
  a.push('--model', o.model, o.resume ? '--resume' : '--session-id', o.sessionId);
  if (o.effort && has('--effort')) a.push('--effort', o.effort);                  // D29; an older CLI runs at its default
  a.push('--setting-sources', '');                                                 // no user, project or local settings: no hooks, plugins, CLAUDE.md
  a.push('--restricted');                                                          // no code-running tools; file tools only inside the working folders (always: start() refuses a CLI without it)
  a.push('--settings', o.settingsFile, '--strict-mcp-config', '--mcp-config', o.mcpFile);
  a.push('--tools', READ_TOOLS.join(','), '--allowedTools', MCP_TOOLS.join(','), '--disallowedTools', DENY_TOOLS.join(','));
  if (has('--permission-prompts')) a.push('--permission-prompts', 'none');        // whatever would ask is refused
  a.push('--append-system-prompt-file', o.systemFile);
  for (const d of o.addDirs || []) a.push('--add-dir', d);
  return a; }

/** What the init event says against the isolation: foreign plugins, MCP servers or tools. Empty = isolated. */
export function isolationProblems(init) { const p = [];
  for (const pl of init.plugins || []) if (!(pl && (pl.path === 'builtin' || /@builtin$/.test(String(pl.source || ''))))) p.push('plugin ' + (pl && pl.name));
  for (const m of init.mcp_servers || []) if (!m || m.name !== 'lucia') p.push('MCP server ' + (m && m.name));
  for (const t of init.tools || []) if (!READ_TOOLS.includes(t) && !MCP_TOOLS.includes(t)) p.push('tool ' + t);
  return p; }

// ---- the bridge's own helper runs (review, write what happens, prompt check, prompt writer, fix notes, cast, one note):
// the same isolation core as hers. No user, project or local settings (no hooks, no plugins, no CLAUDE.md), no MCP server
// at all, hooks and claude.ai connectors off, and only the tools the run uses. Lucia can start some of them (run_helper)
// with her notes in their prompt, so they must not reach the user's MCP servers (paid tools among them) or hooks.
export const HELPER_SETTINGS = { disableAllHooks: true, disableClaudeAiConnectors: true };
// On Windows an isolated run has no Bash tool (it needs Git Bash, which the helper removes), so the shell tool there is
// PowerShell. Fork (D155): the helper runs below use it too; before, Fix notes / Fix sheet / Review sheet had no shell on Windows.
export const BUILD_SHELL = process.platform === 'win32' ? 'PowerShell' : 'Bash';
const SHELLS = ['Bash', 'PowerShell'];
const HELPER_BASE = ['Read', 'Edit', 'Write', ...SHELLS];   // the most any helper run gets; a shell only with a command pattern (helperProblems)
const sh = (cmd) => `${BUILD_SHELL}(${cmd}:*)`;
export const HELPER_RUNS = {
  note: { allow: ['Read'], format: 'json' },                // one "What happens" line for some seconds
  json: { allow: ['Read'], format: 'json' },                // Write what happens (all shots), Check the prompt
  cast: { allow: ['Read'], format: 'json' },                // who is in the film, one line each
  prompt: { allow: ['Read'], format: 'stream' },            // the Seedance prompt writer
  reviewKeys: { allow: ['Read', 'Write'], format: 'stream' },
  reviewSheet: { allow: ['Read', 'Write', sh('node tools/previs/check-sheet.mjs'), sh('node tools/previs/stills.mjs')], format: 'stream' },
  fixKeys: { allow: ['Read', 'Edit', 'Write', sh('node tools/camfix.mjs'), sh('node tools/previs/stills.mjs')], format: 'stream' },
  fixSheet: { allow: ['Read', 'Edit', 'Write', sh('node tools/previs/build.mjs'), sh('node tools/previs/check-sheet.mjs'), sh('node tools/previs/stills.mjs')], format: 'stream' },
};
const baseOf = (t) => String(t).replace(/\(.*$/s, '');
/** The command line of one helper run. o: { settingsFile, mcpFile, addDirs } (from helperFiles). */
export function helperArgs(name, msg, o) { const r = HELPER_RUNS[name]; if (!r) throw new Error('unknown helper run ' + name);
  const a = ['-p', msg, '--model', BUILD_MODELS.includes(o.model) && o.model ? o.model : 'sonnet', ...(EFFORTS.includes(o.effort) ? ['--effort', o.effort] : []) /* fork (D143): the 3DBE default from Settings */, '--setting-sources', '', '--settings', o.settingsFile, '--strict-mcp-config', '--mcp-config', o.mcpFile,
    '--tools', [...new Set(r.allow.map(baseOf))].join(','), '--allowedTools', ...r.allow, '--output-format', r.format === 'stream' ? 'stream-json' : 'json'];
  if (r.format === 'stream') a.push('--verbose');
  for (const d of o.addDirs || []) a.push('--add-dir', d);
  return a; }
/** Writes the settings and the empty MCP list a helper run points at (once; cheap to repeat). */
export function helperFiles(dir) { fs.mkdirSync(dir, { recursive: true }); const settingsFile = path.join(dir, 'settings.json'), mcpFile = path.join(dir, 'mcp.json');
  for (const [f, v] of [[settingsFile, HELPER_SETTINGS], [mcpFile, { mcpServers: {} }]]) { const s = JSON.stringify(v); try { if (fs.readFileSync(f, 'utf8') === s) continue; } catch (e) {} fs.writeFileSync(f, s); }
  return { settingsFile, mcpFile }; }
/** What in a helper's command line goes against the isolation. Empty = isolated; anything else and the run must not start. */
export function helperProblems(args, read = (f) => fs.readFileSync(f, 'utf8')) { const p = [], at = (f) => args.indexOf(f), val = (f) => (at(f) >= 0 ? args[at(f) + 1] : undefined), json = (f) => { try { return JSON.parse(read(f)); } catch (e) { return null; } };
  if (val('--setting-sources') !== '') p.push('user settings are loaded (no --setting-sources "")');
  if (at('--strict-mcp-config') < 0) p.push('MCP servers of the user are loaded (no --strict-mcp-config)');
  const m = val('--mcp-config') && json(val('--mcp-config')); if (!m || Object.keys(m.mcpServers || {}).length) p.push('MCP servers are listed for it');
  const s = val('--settings') && json(val('--settings')); if (!s || s.disableAllHooks !== true || s.disableClaudeAiConnectors !== true) p.push('hooks or claude.ai connectors are not switched off');
  const tools = val('--tools'); if (!tools) p.push('no --tools list'); else for (const t of tools.split(',')) if (!HELPER_BASE.includes(t)) p.push('tool ' + t);
  const i = at('--allowedTools'); if (i >= 0) for (let k = i + 1; k < args.length && !String(args[k]).startsWith('--'); k++) if (!String(tools || '').split(',').includes(baseOf(args[k])) || /^mcp__/.test(args[k])) p.push('allowed ' + args[k]);
  /* fork (D155): a shell only with a command pattern; a bare shell, (*), (:*) or an empty pattern would allow any command */
  if (i >= 0) for (let k = i + 1; k < args.length && !String(args[k]).startsWith('--'); k++) { const m = /^(Bash|PowerShell)(?:\((.*)\))?$/s.exec(String(args[k])); if (m && !String(m[2] ?? '').replace(/:?\*$/, '').trim()) p.push('allowed ' + args[k] + ' without a command pattern'); }
  if (args.includes('--dangerously-skip-permissions') || /bypass/i.test(String(val('--permission-mode') || ''))) p.push('permissions are skipped');
  return p; }
/** What the init event of a streamed helper run says against the isolation: foreign plugins, any MCP server, a tool it was not given. */
export function helperInitProblems(init, args) { const p = [], tools = String(args[args.indexOf('--tools') + 1] || '').split(',');
  for (const pl of init.plugins || []) if (!(pl && (pl.path === 'builtin' || /@builtin$/.test(String(pl.source || ''))))) p.push('plugin ' + (pl && pl.name));
  for (const m of init.mcp_servers || []) p.push('MCP server ' + (m && m.name));
  for (const t of init.tools || []) if (!tools.includes(t)) p.push('tool ' + t);
  return p; }

// fork (D130, ADR 0019): the build run that "Build with Claude" starts. The same isolation core as the helper runs above, and
// narrower rights than any of them: edits only inside projects/<id>/, and one command, tools/build-run.mjs for this id.
// Proven with a real run on 22.11.2026 (Claude Code 2.1.329, Windows): writes outside the folder, another project's id, any
// other command, a variable in front, ";", "|" and ">" were all refused. On Windows an isolated run has no Bash tool (it
// needs Git Bash), so the shell tool there is PowerShell.
/* BUILD_SHELL: defined above the helper runs (D155) */
export const BUILD_MODELS = ['', 'fable', 'opus', 'sonnet', 'haiku'];   /* fork (D147): biggest model first */   // '' = the account's default model; fork (D146): 'fable' is the Claude Code alias, today claude-fable-5-2
export const sceneBuildAllow = (id, shell = BUILD_SHELL) => ['Read', `Edit(projects/${id}/**)`, `${shell}(node tools/build-run.mjs ${id} *)`];
/** The command line of a build run. o: { settingsFile, mcpFile, model, shell }. */
export function sceneBuildArgs(id, msg, o) { const shell = o.shell || BUILD_SHELL;
  return ['-p', msg, ...(o.model ? ['--model', o.model] : []), ...(o.effort ? ['--effort', o.effort] : []) /* fork (D143) */, '--setting-sources', '', '--settings', o.settingsFile, '--strict-mcp-config', '--mcp-config', o.mcpFile,
    '--tools', ['Read', 'Edit', 'Write', shell].join(','), '--allowedTools', ...sceneBuildAllow(id, shell), '--permission-mode', 'dontAsk', '--max-turns', '400', '--output-format', 'stream-json', '--verbose', '--include-partial-messages' /* fork (D133): signs of life while one long answer is written */]; }
/** What in a build run's command line goes against ADR 0019. Empty = it may start. */
export function sceneBuildProblems(args, id, read) { const shell = ['PowerShell', 'Bash'].find((s) => String(args[args.indexOf('--tools') + 1] || '').split(',').includes(s)) || BUILD_SHELL;
  const p = helperProblems(args, read).filter((x) => x !== 'tool PowerShell'), allow = [], flags = args.filter((x) => /^--(allowedTools|allowed-tools|disallowedTools|disallowed-tools|tools|permission-mode|settings|mcp-config|setting-sources|model|effort)$/.test(x));
  args.forEach((x, i) => { if (x === '--allowedTools' || x === '--allowed-tools') for (let k = i + 1; k < args.length && !String(args[k]).startsWith('--'); k++) allow.push(args[k]); });   // every list, not only the first
  if (new Set(flags).size !== flags.length || flags.includes('--allowed-tools')) p.push('a flag is given twice');
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(String(id || ''))) p.push('no project id');
  if (JSON.stringify(allow) !== JSON.stringify(sceneBuildAllow(id, shell))) p.push('its rights are not exactly: read, edit inside projects/' + id + '/, and the one command');
  if (args[args.indexOf('--permission-mode') + 1] !== 'dontAsk' || args.indexOf('--permission-mode') < 0) p.push('what is not allowed is not refused (no --permission-mode dontAsk)');
  if (String(args[args.indexOf('--tools') + 1] || '').split(',').sort().join(',') !== ['Read', 'Edit', 'Write', shell].sort().join(',')) p.push('its tools are not read, edit, write and one shell');
  if (args.includes('--add-dir')) p.push('another folder is added');
  { let s = null; try { s = JSON.parse((read || ((f) => fs.readFileSync(f, 'utf8')))(args[args.indexOf('--settings') + 1])); } catch (e) {} if (JSON.stringify(s) !== JSON.stringify(HELPER_SETTINGS)) p.push('its settings file holds more than the two switches'); }   // review: no rights through the settings file
  for (const f of ['--resume', '-r', '--continue', '-c', '--fork-session', '--append-system-prompt', '--system-prompt', '--plugin-dir', '--agents', '--permission-prompt-tool']) if (args.includes(f)) p.push('flag ' + f);
  if (args[args.indexOf('--output-format') + 1] !== 'stream-json' || args.indexOf('--output-format') < 0) p.push('its start cannot be checked (no stream-json)');
  if (args.indexOf('--model') >= 0 && !BUILD_MODELS.includes(args[args.indexOf('--model') + 1])) p.push('model ' + args[args.indexOf('--model') + 1]);
  if (args.indexOf('--effort') >= 0 && !EFFORTS.includes(args[args.indexOf('--effort') + 1])) p.push('effort ' + args[args.indexOf('--effort') + 1]);   // fork (D143)
  return p; }

/** Claude Code's own error, in words for the chat. */
export function friendlyError(msg, stderr = '') { const m = String(msg || ''), all = m + '\n' + String(stderr || '');
  if (/authenticat|\/login|log ?in|oauth|credential|not signed/i.test(all)) return 'Claude Code is not signed in on this computer. Open a terminal, type claude, then /login.';
  if (/usage limit|rate.?limit|quota|limit reached/i.test(all)) return 'Your Claude plan has reached its limit for now. Try again later.';
  return 'Claude Code stopped: ' + (m.trim() || String(stderr).trim().split(/\r?\n/).pop() || 'no reason given').slice(0, 240); }
const missingSession = (msg, stderr) => /no conversation found|session.{0,40}not found|could not find session/i.test(String(msg || '') + '\n' + String(stderr || ''));

export const RESTRICT_MSG = 'This Claude Code cannot keep Lucia inside her folders (it has no --restricted), so she does not start. Update it: open a terminal, type claude update, then ask Lucia again.';
// the flags this Claude Code knows, read once per program from its --help (2 s, cached)
const flagCache = new Map();
function cliFlags(bin) { if (!flagCache.has(bin)) flagCache.set(bin, new Promise((ok) => { const js = /\.m?js$/i.test(bin);
  const c = spawn(js ? process.execPath : bin, js ? [bin, '--help'] : ['--help'], { env: luciaEnv(), stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }); let out = '';
  const t = setTimeout(() => { try { c.kill(); } catch (e) {} }, 20000); c.stdout.on('data', (d) => (out += d)); c.on('error', () => { clearTimeout(t); ok(new Set()); });
  c.on('close', () => { clearTimeout(t); ok(new Set(out.match(/--[a-z][a-z-]+/g) || [])); }); })); return flagCache.get(bin); }

/**
 * ctx: { root, port, findClaude, okId, pdir, readJ, shotsAny, saveShots, send, body,
 *        helpers: { start(kind, pid), jobState(pid, job), previewSections(pid), promptCheck(pid), isolation(kind) -> problems[] } }
 */
export function createLucia(ctx) {
  const projects = new Map();
  const P = (pid) => { let s = projects.get(pid); if (!s) { s = { turn: null, listeners: new Set(), lastPoll: 0, seq: 0, events: [] }; projects.set(pid, s); } return s; };
  const dirOf = (pid) => path.join(luciaHome(), pid);
  const claudeBin = () => process.env.LUCIA_CLAUDE || ctx.findClaude();
  const sessionOf = (pid) => readJ(path.join(dirOf(pid), 'session.json'));
  const running = (s) => !!(s.turn && !s.turn.finished);
  const listening = (s) => [...s.listeners].some((r) => !r.destroyed && !r.writableEnded) || Date.now() - s.lastPoll < 5000;   // an open stream, or a poll in the last 5 s

  function emit(pid, type, data = {}) { const s = P(pid), e = { seq: ++s.seq, type, at: Date.now(), ...data }; s.events.push(e); if (s.events.length > 5000) s.events.splice(0, s.events.length - 5000);
    const line = `id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`; for (const r of s.listeners) { try { r.write(line); } catch (er) {} } return e; }
  const history = (pid) => { try { return fs.readFileSync(path.join(dirOf(pid), 'history.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; } };
  const addHistory = (pid, entry) => { fs.mkdirSync(dirOf(pid), { recursive: true }); fs.appendFileSync(path.join(dirOf(pid), 'history.jsonl'), JSON.stringify(entry) + '\n'); };
  const saveSession = (t, context) => { const f = path.join(dirOf(t.pid), 'session.json'), old = readJ(f) || {}, same = old.id === t.sessionId;
    fs.writeFileSync(f, JSON.stringify({ id: t.sessionId, model: t.model, effort: t.effort, created: same && old.created ? old.created : new Date().toISOString(), updated: new Date().toISOString(), context: context || (same ? old.context : undefined) }, null, 1)); };
  /** D30: how full her context is after a turn: the last request's input with cache, over the model's window from the result */
  const contextOf = (turn) => { if (!turn.ctx) return null; const mu = (turn.result && turn.result.modelUsage) || {}, row = mu[turn.modelId] || mu[turn.init && turn.init.model] || Object.values(mu)[0] || {}, w = +row.contextWindow || null;
    return { tokens: turn.ctx, window: w, pct: w ? Math.round(turn.ctx / w * 1000) / 10 : null }; };

  // ---- one turn
  async function start(pid, b) { const s = P(pid);
    if (running(s)) throw httpErr(409, 'Lucia is still answering. Wait for her, or press Stop.');
    const text = String((b && b.text) || '').trim(); if (!text) throw httpErr(400, 'Write something for Lucia first.'); if (text.length > 8000) throw httpErr(400, 'That message is too long (at most 8000 characters).');
    if (b.model != null && !MODELS.includes(b.model)) throw httpErr(400, 'Lucia runs on ' + MODELS.join(' or ') + '.'); const model = b.model || 'sonnet';
    const effort = b.effort == null ? DEFAULT_EFFORT : b.effort; if (!MODEL_EFFORTS[model].includes(effort)) throw httpErr(400, `Lucia's ${model} takes the effort ${MODEL_EFFORTS[model].join(', ')}.`);
    const compact = isCompact(text), sess = sessionOf(pid), resume = isUuid(sess && sess.id);
    if (compact && !resume) throw httpErr(400, 'There is no conversation to compact yet.');
    // only /compact passes as a command; any other leading slash would reach Claude Code as one (/login, /mcp, …)
    if (!compact && /^\//.test(text)) throw httpErr(400, 'Lucia only takes /compact as a command. Write your question without the leading slash.');
    const bin = claudeBin(); if (!bin) throw httpErr(400, 'Claude Code was not found on this computer. Install it and sign in once, then ask Lucia again.');
    const has = await cliFlags(bin); if (running(s)) throw httpErr(409, 'Lucia is still answering. Wait for her, or press Stop.');
    if (!has.has('--restricted')) { flagCache.delete(bin); throw httpErr(400, RESTRICT_MSG); }   // fail closed: without it her Read tool is not held to her folders
    const turn = { id: 't' + Date.now().toString(36) + rand(3), pid, model, effort, compact, text, stdin: compact && text.trim() === '/compact' ? '/compact ' + COMPACT_KEEP : text, token: rand(32), sessionId: resume ? sess.id : crypto.randomUUID(), resume, started: Date.now(), firstMs: null, out: '', needSep: false, streamedMsg: false,
      changes: [], ops: new Map(), finished: false, stopped: false, error: null, stderr: '', result: null, init: null, retried: false, child: null, ctx: null, modelId: null, boundary: null };
    s.turn = turn; s.events = [];
    addHistory(pid, { role: 'user', text, at: new Date().toISOString(), turn: turn.id, model, effort, ...(compact ? { compact: true } : {}) });
    emit(pid, 'turn', { turn: turn.id, model, effort, session: turn.sessionId, resume, text, ...(compact ? { compact: true } : {}) });
    launch(turn, bin, has);
    return { turn: turn.id, model, effort, session: turn.sessionId, resume, ...(compact ? { compact: true } : {}) }; }

  function launch(turn, bin, has) { const dir = dirOf(turn.pid), cwd = path.join(dir, 'work'), run = path.join(dir, 'run'); fs.mkdirSync(cwd, { recursive: true }); fs.mkdirSync(run, { recursive: true });
    // outside the working folder, so her Read tool cannot reach the key in it; removed when the turn ends
    const mcpFile = path.join(run, 'mcp.json'), settingsFile = path.join(run, 'settings.json');
    fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { lucia: { type: 'stdio', command: process.execPath, args: [path.join(ctx.root, 'lucia-mcp.mjs')], env: { LUCIA_BRIDGE: `http://127.0.0.1:${ctx.port}`, LUCIA_TOKEN: turn.token } } } }));
    fs.writeFileSync(settingsFile, JSON.stringify({ disableAllHooks: true, disableClaudeAiConnectors: true }));
    const sk = skillDirs(ctx.root), addDirs = [path.join(ctx.root, 'docs'), sk.kameraBlockout, sk.seedance].filter(Boolean);
    const args = buildArgs({ has: (f) => has.has(f), model: turn.model, effort: turn.effort, sessionId: turn.sessionId, resume: turn.resume, mcpFile, settingsFile, systemFile: path.join(HERE, 'system.md'), addDirs });
    turn.args = args; turn.flags = has; const js = /\.m?js$/i.test(bin);
    const c = spawn(js ? process.execPath : bin, js ? [bin, ...args] : args, { cwd, env: luciaEnv(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); turn.child = c;
    c.stdin.on('error', () => {}); c.stdin.end(turn.stdin);   // the message goes in on stdin, never as an argument; "/compact" too (measured: -p runs it, 20.11.2026)
    let buf = ''; c.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); let j; try { j = JSON.parse(line); } catch (e) { continue; } try { onEvent(turn, j); } catch (e) {} } });
    c.stderr.on('data', (d) => { turn.stderr = (turn.stderr + d).slice(-4000); });
    c.on('error', () => { turn.error = turn.error || 'Claude Code could not be started.'; setTimeout(() => { if (turn.child === c && !turn.finished) onClose(turn, c, -1); }, 100); });
    c.on('close', (code) => onClose(turn, c, code));
    clearTimeout(turn.timer); turn.timer = setTimeout(() => { turn.timedOut = true; kill(turn); }, turnMs()); }

  function text(turn, t) { if (!t) return; if (turn.firstMs == null) turn.firstMs = Date.now() - turn.started; if (turn.needSep && turn.out) t = '\n\n' + t; turn.needSep = false; turn.out += t; emit(turn.pid, 'text', { delta: t }); }
  function trip(turn, why) { if (turn.error) return; turn.error = 'Lucia stopped before answering: her session was not isolated (' + why + '). Nothing was changed.'; turn.isolationFailed = true; kill(turn); }

  function onEvent(turn, j) {
    if (turn.finished) return;
    if (j.type === 'system' && j.subtype === 'init') { turn.init = { session_id: j.session_id, model: j.model, cwd: j.cwd, tools: j.tools, mcp_servers: j.mcp_servers, plugins: j.plugins, skills: j.skills, agents: j.agents, slash_commands: (j.slash_commands || []).length, permissionMode: j.permissionMode, apiKeySource: j.apiKeySource, output_style: j.output_style, additional_directories: j.additional_directories, claude_code_version: j.claude_code_version };
      if (isUuid(j.session_id)) turn.sessionId = j.session_id; saveSession(turn);
      try { fs.writeFileSync(path.join(dirOf(turn.pid), 'last-init.json'), JSON.stringify({ at: new Date().toISOString(), turn: turn.id, args: turn.args, ...turn.init }, null, 1)); } catch (e) {}
      const bad = isolationProblems(j); if (bad.length) return trip(turn, bad.slice(0, 4).join(', '));
      const m = (j.mcp_servers || []).find((x) => x.name === 'lucia'); if (m && m.status && m.status !== 'connected') emit(turn.pid, 'activity', { state: 'error', say: 'Lucia\'s scene tools did not start (' + m.status + ')' }); return; }
    if (j.type === 'system' && j.subtype === 'compact_boundary') { const m = j.compact_metadata || {}; turn.boundary = { pre: +m.pre_tokens || null, post: +m.post_tokens || null }; if (turn.boundary.post) turn.ctx = turn.boundary.post; emit(turn.pid, 'compact', turn.boundary); return; }
    if (j.type === 'system' && /^hook/.test(String(j.subtype || ''))) return trip(turn, 'a hook from the Claude Code settings ran: ' + String(j.hook_name || j.hook_event || j.subtype));
    if (j.type === 'stream_event' && j.event && !j.parent_tool_use_id) { const ev = j.event;
      if (ev.type === 'message_start') { turn.streamedMsg = false; if (turn.out) turn.needSep = true; }
      else if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { turn.streamedMsg = true; text(turn, ev.delta.text); } return; }
    if (j.type === 'assistant' && (j.error || j.is_api_error_message || (j.message && j.message.model === '<synthetic>'))) return;   // Claude Code's own error text is not her answer; the result carries it
    if (j.type === 'assistant' && j.message && Array.isArray(j.message.content) && !j.parent_tool_use_id) { const u = j.message.usage;
      if (u) turn.ctx = (+u.input_tokens || 0) + (+u.cache_read_input_tokens || 0) + (+u.cache_creation_input_tokens || 0); if (j.message.model) turn.modelId = j.message.model;   // the last request's prompt = what her context holds
      for (const b of j.message.content) { if (b.type === 'text' && !turn.streamedMsg) text(turn, b.text);   // no partial messages: the whole block at once
        else if (b.type === 'tool_use') { turn.needSep = true; emit(turn.pid, 'activity', { id: b.id, tool: String(b.name || '').replace(/^mcp__lucia__/, ''), state: 'run', say: sayOf(b.name, b.input) }); } }
      if (!turn.streamedMsg && turn.out) turn.needSep = true; return; }
    if (j.type === 'user' && j.message && Array.isArray(j.message.content)) { for (const b of j.message.content) if (b.type === 'tool_result') { const t = Array.isArray(b.content) ? b.content.map((x) => x.text || '').join(' ') : String(b.content || '');
        emit(turn.pid, 'activity', { id: b.tool_use_id, state: b.is_error ? 'error' : 'ok', ...(b.is_error ? { say: t.replace(/\s+/g, ' ').slice(0, 200) } : {}) }); } return; }
    if (j.type === 'result') turn.result = j; }

  function onClose(turn, child, code) { if (turn.child !== child) return; clearTimeout(turn.timer); turn.child = null; const r = turn.result;
    if (!turn.error && !turn.stopped) {
      // the saved conversation is gone (the CLI's own files were cleaned): start a new one, once
      if (turn.resume && !turn.retried && !turn.out && !turn.compact && missingSession(r && r.result, turn.stderr)) { turn.retried = true; turn.resume = false; turn.sessionId = crypto.randomUUID(); turn.result = null; turn.stderr = '';
        emit(turn.pid, 'activity', { state: 'ok', say: 'Lucia starts a new conversation (the old one was not found)' }); return launch(turn, claudeBin(), turn.flags); }
      if (turn.timedOut) turn.error = 'Lucia took longer than ' + Math.round(turnMs() / 60000) + ' minutes and was stopped.';
      else if (!r) turn.error = friendlyError('', turn.stderr || 'exit ' + code);
      else if (r.is_error || r.subtype !== 'success') turn.error = friendlyError(r.result || r.subtype, turn.stderr); }
    finish(turn); }

  function finish(turn) { if (turn.finished) return; turn.finished = true; turn.token = null; clearTimeout(turn.timer);
    for (const [id, o] of turn.ops) { clearTimeout(o.timer); emit(turn.pid, 'op-cancel', { id, reason: turn.stopped ? 'stopped' : 'ended' }); o.resolve({ ok: false, error: turn.stopped ? 'Lucia was stopped.' : 'The turn ended.' }); } turn.ops.clear();
    try { fs.rmSync(path.join(dirOf(turn.pid), 'run', 'mcp.json'), { force: true }); } catch (e) {}
    const r = turn.result, ms = Date.now() - turn.started, out = turn.out || (r && !r.is_error && r.result) || '', context = contextOf(turn);
    if (context && turn.init) try { saveSession(turn, context); } catch (e) {}
    if (turn.compact && !turn.boundary && !turn.error && !turn.stopped) turn.error = 'The conversation was not compacted' + (out ? ': ' + out.slice(0, 200) : '.');
    const more = { ...(turn.stopped ? { stopped: true } : {}), ...(turn.error ? { error: turn.error } : {}), ...(context ? { context } : {}), ...(turn.compact ? { compact: turn.boundary || {} } : {}) };
    addHistory(turn.pid, { role: 'lucia', text: turn.compact ? '' : out, at: new Date().toISOString(), turn: turn.id, model: turn.model, effort: turn.effort, changes: turn.changes, ...more, ms, firstMs: turn.firstMs });
    emit(turn.pid, 'done', { turn: turn.id, group: turn.id, ok: !turn.error && !turn.stopped, text: turn.compact ? '' : out, changes: turn.changes, ...more, ms, firstMs: turn.firstMs, session: turn.sessionId, model: turn.model, effort: turn.effort }); }

  function kill(turn) { const c = turn.child; if (!c) return;
    try { if (process.platform === 'win32' && c.pid) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); else c.kill('SIGTERM'); } catch (e) {}   // the whole tree: Claude Code and her MCP server
    try { c.kill(); } catch (e) {} }

  function stop(pid) { const s = P(pid), t = s.turn; if (!running(s)) return { running: false }; t.stopped = true; if (t.child) kill(t); else finish(t); return { running: true, stopping: true, turn: t.id }; }
  function newChat(pid) { const s = P(pid); if (running(s)) throw httpErr(409, 'Lucia is still answering. Press Stop first.');
    const dir = dirOf(pid), keep = path.join(dir, 'archive', new Date().toISOString().replace(/[:.]/g, '-')); let moved = 0;
    for (const f of ['session.json', 'history.jsonl']) { if (fs.existsSync(path.join(dir, f))) { fs.mkdirSync(keep, { recursive: true }); fs.renameSync(path.join(dir, f), path.join(keep, f)); moved++; } }
    s.turn = null; s.events = []; emit(pid, 'new', {}); return { ok: true, session: null, archived: moved ? path.relative(dir, keep) : null }; }

  // ---- ops: a change (or a read) the open editor page makes for her, answered with an ack
  function pageOp(turn, kind, args, write) { const s = P(turn.pid);
    if (!listening(s)) return Promise.resolve({ ok: false, offline: true, error: 'The editor is not open, so nothing was changed. Open the project in 3DBE and ask again.' });
    const op = { id: 'op' + rand(6), group: turn.id, kind, args, write, ...(write ? { say: sayOf(kind, args) } : {}), deadline: Date.now() + opMs() };
    return new Promise((resolve) => { const timer = setTimeout(() => { if (!turn.ops.has(op.id)) return; turn.ops.delete(op.id); emit(turn.pid, 'op-cancel', { id: op.id, reason: 'timeout' });
        resolve({ ok: false, error: `The editor did not answer within ${Math.round(opMs() / 1000)} s, so ${write ? 'the change was not made' : 'the scene could not be read from it'}.` }); }, opMs());
      turn.ops.set(op.id, { op, resolve, timer }); emit(turn.pid, 'op', { op }); }); }
  function ack(pid, b) { const t = P(pid).turn, o = t && t.ops.get(String((b && b.id) || ''));
    if (!o) throw httpErr(409, 'That change is no longer waiting (it timed out or the turn ended). Do not apply it.');
    clearTimeout(o.timer); t.ops.delete(o.op.id); const ok = b.ok === true, res = b.result && typeof b.result === 'object' ? b.result : {};
    if (ok && o.op.write) t.changes.push({ id: o.op.id, kind: o.op.kind, say: String(res.say || o.op.say).slice(0, 200) });
    o.resolve(ok ? { ok: true, result: res } : { ok: false, error: String((b && b.error) || 'The editor could not make this change.').slice(0, 400) }); return { ok: true }; }

  // ---- her tools
  const projName = (pid) => String((ctx.readJ(path.join(ctx.pdir(pid), 'project.json')) || {}).name || pid);
  const notesOf = (pid) => { const L = ctx.readJ(path.join(ctx.pdir(pid), 'notes.json')), out = { camera: [], prompt: [], cine: [] };
    for (const n of Array.isArray(L) ? L.slice(0, 200) : []) { const lane = out[n.type] ? n.type : 'camera'; out[lane].push({ id: n.id, a: n.a, b: n.b, text: String(n.text || '').slice(0, 500), ...(n.done ? { done: true } : {}), ...(n.global ? { global: true } : {}) }); } return out; };
  async function scene(turn) { const pid = turn.pid, base = { project: { id: pid, name: projName(pid) }, notes: notesOf(pid), cast: ctx.readJ(path.join(ctx.pdir(pid), 'cast.json')) || [] };
    const r = await pageOp(turn, 'scene', {}, false);
    if (r.ok) { const v = r.result || {}; if (Array.isArray(v.shots)) ctx.saveShots(pid, v.shots); return { ok: true, text: 'The scene as it is in the open editor (playback seconds).', data: { editorOpen: true, ...base, ...v } }; }
    const ep = ctx.readJ(path.join(ctx.pdir(pid), 'editor-project.json')) || {};
    return { ok: true, text: (r.offline ? 'The editor is not open' : 'The editor did not answer') + ': this is the last saved state of the files. Changes need the open editor.',
      data: { editorOpen: false, ...base, shots: ctx.shotsAny(pid), cameraKeys: Array.isArray(ep.camera) ? ep.camera.length : 0, speedBlocks: ((ep.speed && ep.speed.blocks) || []).filter((x) => !x.builtin).length } }; }
  async function pacing(turn) { const r = await pageOp(turn, 'pacing', {}, false); if (r.ok) return { ok: true, data: r.result };
    const sh = ctx.shotsAny(turn.pid), out = sh.map((x) => ({ a: x.a, b: x.b, d: +(x.b - x.a).toFixed(2) })).filter((x) => x.d < 0.7 || x.d > 4.5).map((x) => ({ a: x.a, b: x.b, text: x.d < 0.7 ? `Very short shot (${x.d} s)` : `Long shot (${x.d} s) without a cut` }));
    const L = sh.length ? sh[sh.length - 1].b : 0; return { ok: true, text: 'From the saved shot list (the editor is not open; slow motion is not counted).', data: { n: sh.length, avg: sh.length ? +(L / sh.length).toFixed(2) : null, out } }; }
  async function runTool(turn, t, args) { const pid = turn.pid, H = ctx.helpers;
    if (t.name === 'get_scene') return scene(turn);
    if (t.name === 'check_pacing') return pacing(turn);
    if (t.name === 'get_prompt_preview') return { ok: true, text: 'The parts of the video prompt.', data: H.previewSections(pid) };
    if (t.name === 'helper_status') return { ok: true, data: H.jobState(pid, JOB[args.kind]) };
    if (t.name === 'run_helper') { const iso = H.isolation ? H.isolation(args.kind) : ['the helper cannot say how it starts Claude Code'];   // fail closed: no isolated run, no start
      if (!Array.isArray(iso) || iso.length) return { ok: false, error: HELPERS[args.kind] + ' was not started: its Claude Code run would not be isolated (' + (Array.isArray(iso) ? iso.join(', ') : 'unknown') + ').' };
      if (args.kind === 'prompt_check') { const r = await H.promptCheck(pid); return r && !r.error ? { ok: true, text: r.issues.length ? r.issues.length + ' possible problems.' : 'No conflicts found.', data: r } : { ok: false, error: (r && r.error) || 'The check did not answer.' }; }
      const st = H.jobState(pid, JOB[args.kind]); if (st.running) return { ok: true, text: HELPERS[args.kind] + ' is already running.', data: st };
      H.start(args.kind, pid); emit(pid, 'helper', { kind: args.kind, job: JOB[args.kind] }); return { ok: true, text: HELPERS[args.kind] + ' started. Ask helper_status how far it is.', data: H.jobState(pid, JOB[args.kind]) }; }
    if (t.kind !== 'write') return { ok: false, error: 'Lucia has no such tool.' };   // deny by default
    const r = await pageOp(turn, t.name, args, true); return r.ok ? { ok: true, text: String((r.result && r.result.say) || sayOf(t.name, args)) + '. Done.', ...(r.result && r.result.data !== undefined ? { data: r.result.data } : {}) } : { ok: false, error: r.error }; }

  function byToken(tok) { if (typeof tok !== 'string' || tok.length !== 64) return null; const a = Buffer.from(tok);
    for (const s of projects.values()) { const t = s.turn; if (t && !t.finished && t.token && crypto.timingSafeEqual(a, Buffer.from(t.token))) return t; } return null; }
  /** AK35, deny by default: a request that carries Lucia's key reaches nothing but her own tool routes. */
  const guard = (req, p) => req.headers['x-lucia-token'] != null && !(req.method === 'POST' && p.length === 3 && p[0] === 'api' && p[1] === 'lucia-tool' && TOOLS.some((t) => t.name === p[2]));

  async function toolRoute(req, res, name) { const send = ctx.send;
    const turn = byToken(req.headers['x-lucia-token']); if (req.method !== 'POST' || !turn) { req.resume(); return send(res, 403, { error: 'This key does not belong to a running Lucia turn.' }); }
    const t = toolByName(name); if (!t || t.name !== name) { req.resume(); return send(res, 404, { error: 'Lucia has no tool "' + name + '".' }); }
    let raw; try { raw = JSON.parse((await ctx.body(req)) || '{}'); } catch (e) { return send(res, 400, { error: 'not JSON' }); }
    const c = checkArgs(t, raw); if (c.error) return send(res, 200, { ok: false, error: c.error });
    try { const r = await runTool(turn, t, c.args); return send(res, 200, r.ok ? { ok: true, text: r.text || '', ...(r.data !== undefined ? { data: r.data } : {}) } : { ok: false, error: r.error }); }
    catch (e) { return send(res, 200, { ok: false, error: String(e && e.message || e).slice(0, 300) }); } }

  function state(pid, after) { const s = P(pid), t = s.turn, sess = sessionOf(pid);
    return { running: running(s), turn: t ? { id: t.id, model: t.model, effort: t.effort, started: t.started, finished: t.finished, ...(t.compact ? { compact: true } : {}) } : null, session: sess && sess.id || null, model: (t && t.model) || (sess && sess.model) || 'sonnet', effort: (t && t.effort) || (sess && sess.effort) || DEFAULT_EFFORT, context: (sess && sess.context) || null, listeners: s.listeners.size,
      ...(after != null ? { events: s.events.filter((e) => e.seq > after) } : {}), seq: s.seq }; }
  function info() { const sk = skillDirs(ctx.root); return { available: !!claudeBin(), models: MODELS, defaultModel: 'sonnet', efforts: MODEL_EFFORTS, defaultEffort: DEFAULT_EFFORT, docs: path.join(ctx.root, 'docs'), skills: sk, tools: TOOLS.map((t) => ({ name: t.name, kind: t.kind })), avatar: { 32: 'brand/lucia-si_32.png', 48: 'brand/lucia-si_48.png', 128: 'brand/lucia-si_128.png' } }; }

  function stream(req, res, pid, after) { const s = P(pid);
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' }); res.write('retry: 2000\n\n');
    for (const e of s.events) if (e.seq > after) res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
    s.listeners.add(res); const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 15000);
    req.on('close', () => { clearInterval(hb); s.listeners.delete(res); }); }

  /** p = path parts: ['api', 'lucia-tool', <tool>] for the MCP server, ['api', 'lucia', ...] for the editor page */
  async function route(req, res, p, { needPage, u }) { const send = ctx.send;
    if (p[1] === 'lucia-tool') return p.length === 3 ? toolRoute(req, res, p[2]) : send(res, 404, { error: 'not found' });
    if (needPage()) return;   // the rest is for the editor page only (ADR 0008)
    if (p.length === 2 && req.method === 'GET') return send(res, 200, info());
    const pid = p[2], act = p[3] || ''; if (!ctx.okId(pid || '') || !fs.existsSync(path.join(ctx.pdir(pid), 'project.json')) || p.length > 4) { req.resume(); return send(res, 404, { error: 'no such project' }); }
    const num = (v) => (isFinite(+v) && v !== null && v !== '' ? +v : null), after = num(req.headers['last-event-id'] ?? u.searchParams.get('after'));   // a reconnecting EventSource says where it stopped
    try {
      if (req.method === 'GET' && !act) { if (after != null) P(pid).lastPoll = Date.now(); return send(res, 200, state(pid, after)); }
      if (req.method === 'GET' && act === 'stream') return stream(req, res, pid, after || 0);
      if (req.method === 'GET' && act === 'history') { const lim = Math.min(200, Math.max(1, +u.searchParams.get('limit') || 50)), sess = sessionOf(pid); return send(res, 200, { session: sess && sess.id || null, model: sess && sess.model || 'sonnet', effort: sess && sess.effort || DEFAULT_EFFORT, context: sess && sess.context || null, messages: history(pid).slice(-lim) }); }
      if (req.method === 'POST' && act === 'turn') { let b; try { b = JSON.parse((await ctx.body(req)) || '{}'); } catch (e) { return send(res, 400, { error: 'not JSON' }); } return send(res, 200, await start(pid, b || {})); }
      if (req.method === 'POST' && act === 'stop') { req.resume(); return send(res, 200, stop(pid)); }
      if (req.method === 'POST' && act === 'new') { req.resume(); return send(res, 200, newChat(pid)); }
      if (req.method === 'POST' && act === 'ack') { let b; try { b = JSON.parse((await ctx.body(req)) || '{}'); } catch (e) { return send(res, 400, { error: 'not JSON' }); } return send(res, 200, ack(pid, b || {})); }
    } catch (e) { return send(res, e.status || 500, { error: String(e && e.message || e) }); }
    req.resume(); return send(res, 404, { error: 'not found' }); }

  const killAll = () => { for (const s of projects.values()) if (s.turn && s.turn.child) { s.turn.stopped = true; kill(s.turn); } };
  return { route, guard, killAll, info, _test: { projects, byToken, cliFlags, P } };
}
