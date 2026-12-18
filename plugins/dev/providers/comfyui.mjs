// Local platforms: ComfyUI (fork file, fork.8, D77 to D79, ADR 0014; fork.9, D82 to D91, ADR 0015). The setting, its test,
// and since round 11 the start folder of this computer, starting ComfyUI and stopping only the process 3DBE started.
// Generating itself is in comfyrun.mjs.
//
// The address and the workflow are a setting of this computer, kept in <config dir>/local-platforms.json (keystore.mjs
// configDir: %USERPROFILE%\.config\street-pov\ or STREET_POV_CONFIG_DIR), never in the project folder. Not a secret.
//
// SSRF rule (ADR 0014): the helper calls ONE address, the one saved here from the editor page. The test route takes no
// address from the request; it reads the saved one. An address must be http:// or https://, name a host and a port,
// carry no user name or password, no path, query or fragment, and must not be this helper or the editor page itself.
// Every call is a GET, follows no redirect, reads at most 2 MB and the whole test ends after 3 seconds.
// fork.8 review (L5): the host is resolved (every address); if any of them is this computer (loopback, unspecified, also
// IPv4-mapped) on the helper's or the page's port, it is refused. The test then connects to the address it checked.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import os from 'node:os';
import crypto from 'node:crypto';
import net from 'node:net';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawn, execFile } from 'node:child_process';
import { keystore, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { configDir } = keystore;
const { NET, upstream } = runtime;

// fork.9 (D86): MiniMax H3 ULTRA V3 is the default and the one that generates; its file lies under the start folder in
// ComfyUI\user\default\workflows\. The parts are the FAST branches' loaders and nodes (read from the workflow 21.11.2026).
// The round-10 entry (Christian runs it through fj_h3.py, base mode) stays for the Test only.
export const WORKFLOWS = {
  'MiniMax H3 ULTRA V3': { file: 'MINIMAX_H3_ULTRA_WORKFLOW-V3.json', generates: true,
    nodes: ['MiniMaxH3ReferenceToVideo', 'MiniMaxH3ImageToVideo', 'MiniMaxH3MediaLoader', 'MinimaxH3LatentUpscaler3D', 'VHS_VideoCombine'],
    models: [
      { folder: 'diffusion_models', file: 'minimax_h3_ref2va_pruned_int8_convrot.safetensors' },
      { folder: 'diffusion_models', file: 'minimax_h3_fl2va_pruned_int8_convrot.safetensors' },
      { folder: 'text_encoders', file: 'qwen3vl_32b_minimax_h3_int8_convrot.safetensors' },
      { folder: 'vae', file: 'minimax_h3_video_vae_fp16.safetensors' },
      { folder: 'vae', file: 'minimax_h3_audio_vae_fp32.safetensors' },
      { folder: 'loras', file: 'minimax_h3_turbo_v4_step600_ema_pruned_comfyui.safetensors' },
      { folder: 'latent_upscale_models', file: 'minimax_h3_latent_upscaler_3d_fp16.safetensors' },
    ],
  },
  'MiniMax H3 Character Swap v1.1': {
    nodes: ['MiniMaxH3ReferenceToVideo', 'MiniMaxH3AddGuide'],
    models: [
      { folder: 'diffusion_models', file: 'minimax_h3_ref2va_pruned_int8_convrot.safetensors' },
      { folder: 'text_encoders', file: 'qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors' },
      { folder: 'vae', file: 'minimax_h3_video_vae_fp16.safetensors' },
      { folder: 'vae', file: 'minimax_h3_audio_vae_fp32.safetensors' },
      { folder: 'loras', file: 'minimax_h3_dmd_ref2va_8step_turbo_pruned.safetensors' },
      { folder: 'loras', file: 'minimax_h3_character_swap_v1.1_ref2va_fro.safetensors' },
    ],
  },
};
export const DEFAULTS = { address: 'http://127.0.0.1:8190', workflow: 'MiniMax H3 ULTRA V3' };
// round 11c: graphics memory ComfyUI leaves free for this computer (--reserve-vram, GB). Christian 21.11.: with 2 GB the computer was
// unusable during a run. A plain number 0 to 16 with at most one decimal; it reaches the start as one argument of the fixed list.
export const RESERVE_DEFAULT = 6;
export function normReserve(v) { const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,2}(\.\d)?$/.test(v.trim()) ? Number(v.trim()) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 16 || Math.round(n * 10) !== n * 10) return { error: 'Reserve graphics memory must be a number from 0 to 16 (GB), for example 6.' }; return { value: n }; }
// D85: the start folder shown as the default on each computer (only shown; it is used once it is saved)
export const ROOT_DEFAULTS = { 'gecko-cube': 'H:\\sd\\Comfy_UI_V52', 'gecko-legion': 'W:\\sd\\ComfyUI_furkan' };
export const hostName = () => os.hostname().toLowerCase();
const TIMEOUT_MS = 3000, MAX_BYTES = 2 * 1024 * 1024;
const file = () => path.join(configDir(), 'local-platforms.json');
const LOOP = (h) => h === 'localhost' || h === '[::1]' || /^127\./.test(h);

/** Checks an address typed in Settings. `self` = the ports of this helper and the editor page. Returns { address } or { error }. */
export function normAddress(v, self = []) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return { error: 'Enter the address of ComfyUI, for example ' + DEFAULTS.address + '.' };
  if (s.length > 200) return { error: 'The address is too long.' };
  let u; try { u = new URL(s); } catch (e) { return { error: 'That is not an address. Write it like ' + DEFAULTS.address + '.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'Only http:// and https:// addresses are allowed.' };
  if (u.username || u.password) return { error: 'The address must not contain a user name or password.' };
  if (!u.hostname) return { error: 'The address needs a computer name or IP address.' };
  const port = u.port || (/^https?:\/\/[^/?#@]*:(\d{1,5})(?:[/?#]|$)/i.exec(s) || [])[1];
  if (!port) return { error: 'Write the port too, for example :8190.' };
  if (u.pathname !== '/' || u.search || u.hash || /[?#]/.test(s)) return { error: 'Write only the address and the port, without a path.' };
  if (LOOP(u.hostname) && self.map(Number).includes(Number(port))) return { error: 'That is the editor itself, not ComfyUI.' };
  return { address: u.protocol + '//' + u.hostname + ':' + Number(port) };   // the port stays written, also 80 / 443, so a saved address reads back
}

// is this IP this computer? 127.0.0.0/8, 0.0.0.0, ::1, ::, and their IPv4-mapped forms (::ffff:127.0.0.1, ::ffff:7f00:1)
export function isSelfIp(ip) {
  let a = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const mapped = /^(?:0{0,4}:){0,5}ffff:(.+)$/.exec(a) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) { const t = mapped[1]; if (t.includes('.')) a = t; else { const h = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(t); if (h) { const x = parseInt(h[1], 16), y = parseInt(h[2], 16); a = [x >> 8, x & 255, y >> 8, y & 255].join('.'); } } }
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a); if (v4) { const n = v4.slice(1).map(Number); return n[0] === 127 || n.every((x) => x === 0); }
  return /^[0:]*:1$/.test(a) || /^[0:]+$/.test(a);
}
/** Resolves the host of an address (all results). Refuses it when a result is this computer on a port in `self`. Returns { addresses } or { error }. */
export async function checkHost(address, self = [], lookup = (h) => dns.promises.lookup(h, { all: true, verbatim: true })) {
  const u = new URL(address), host = u.hostname.replace(/^\[|\]$/g, ''), port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  let list; try { list = await lookup(host); } catch (e) { return { error: 'The computer name in ' + address + ' could not be found.' }; }
  list = (Array.isArray(list) ? list : [list]).filter((x) => x && x.address); if (!list.length) return { error: 'The computer name in ' + address + ' could not be found.' };
  if (self.map(Number).includes(port) && list.some((x) => isSelfIp(x.address))) return { error: 'That is the editor itself, not ComfyUI.' };
  return { addresses: list, host, port };
}

/** The saved setting, or the defaults with saved: false. A file edited by hand into something invalid counts as not saved. */
export function readConfig(self = [], host = hostName()) {
  let j = null; try { j = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) {}
  const c = j && j.comfyui, a = c && normAddress(c.address, self), rs = c && c.roots && typeof c.roots[host] === 'string' ? c.roots[host] : null;
  // D99: no folder saved for this computer -> its default (Christian, 21.11.: "Vorgabe je Rechner"); before, the default was only
  // grey placeholder text and Generate stopped at "not set up"
  // review F8: a saved folder that is gone or broken never falls back to the default; it stays "not set up" with its reason
  const rsErr = rs ? normRoot(rs).error || null : null, own = rs && !rsErr ? rs : null, dflt = !rs && ROOT_DEFAULTS[host] && !normRoot(ROOT_DEFAULTS[host]).error ? ROOT_DEFAULTS[host] : null;
  const rv = c && c.reserveVram != null ? normReserve(c.reserveVram) : {}, extra = { root: own || dflt, rootFrom: rs ? 'saved' : dflt ? 'default' : null, rootError: rsErr, rootSaved: rs, rootDefault: ROOT_DEFAULTS[host] || null, host, reserveVram: rv.value != null ? rv.value : RESERVE_DEFAULT };   // fork.9 (D85): checked again at every read
  if (!a || !a.address || !WORKFLOWS[c.workflow]) return { ...DEFAULTS, saved: false, ...extra };
  return { address: a.address, workflow: c.workflow, saved: true, ...extra };
}

export async function saveConfig(b, self = [], lookup) {
  const a = normAddress(b && b.address, self); if (a.error) return a;
  const h = await checkHost(a.address, self, lookup); if (h.error) return h;   // L5
  const wf = String((b && b.workflow) || DEFAULTS.workflow); if (!WORKFLOWS[wf]) return { error: 'This workflow is not known to the editor.' };
  let all = {}; try { all = JSON.parse(fs.readFileSync(file(), 'utf8')) || {}; } catch (e) {}
  const roots = { ...((all.comfyui && all.comfyui.roots) || {}) }, host = hostName();
  if (b && Object.prototype.hasOwnProperty.call(b, 'root')) {   // fork.9 (ADR 0015): the start folder is checked first and only then saved
    if (b.root == null || String(b.root).trim() === '') delete roots[host]; else { const r = normRoot(b.root); if (r.error) return r; const bad = await driveLocal(r.root); if (bad) return { error: bad }; roots[host] = r.root; } }
  let reserveVram = all.comfyui && normReserve(all.comfyui.reserveVram).value != null ? normReserve(all.comfyui.reserveVram).value : RESERVE_DEFAULT;
  if (b && Object.prototype.hasOwnProperty.call(b, 'reserveVram')) { const v = normReserve(b.reserveVram); if (v.error) return v; reserveVram = v.value; }   // round 11c
  fs.mkdirSync(configDir(), { recursive: true, mode: 0o700 });
  const tmp = file() + '.tmp'; fs.writeFileSync(tmp, JSON.stringify({ ...all, comfyui: { address: a.address, workflow: wf, roots, reserveVram, saved: new Date().toISOString() } }, null, 1) + '\n', { mode: 0o600 }); fs.renameSync(tmp, file());
  return readConfig(self);
}

/** What Settings shows: the setting, the defaults, the files the workflow needs and (fork.9) the state of the process. */
export const view = async (self) => ({ ...readConfig(self), defaults: DEFAULTS, workflows: Object.keys(WORKFLOWS), needs: WORKFLOWS, process: await procState(self), lastStart: lastStart });

// ---------------------------------------------------------------- fork.9 (ADR 0015): the start folder
// Three fixed layouts: V52 (ComfyUI\venv + ComfyUI\main.py), a plain checkout (venv + main.py), the portable build.
const LAYOUTS = [
  { name: 'v52', exe: ['ComfyUI', 'venv', 'Scripts', 'python.exe'], main: ['ComfyUI', 'main.py'] },
  { name: 'venv', exe: ['venv', 'Scripts', 'python.exe'], main: ['main.py'] },
  { name: 'portable', exe: ['python_embeded', 'python.exe'], main: ['ComfyUI', 'main.py'] },
];
const BADCH = /[&"';|<>^%!`\r\n\t]/, inside = (dir, f) => { const r = path.relative(dir, f); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
/** Checks a start folder typed in Settings. Returns { root, layout: { name, exe, main, cwd } } (real paths) or { error }. */
export function normRoot(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return { error: 'Enter the folder ComfyUI is in, for example ' + (ROOT_DEFAULTS[hostName()] || 'H:\\sd\\Comfy_UI_V52') + '.' };
  if (s.length > 260) return { error: 'The folder name is too long.' };
  if (BADCH.test(s)) return { error: 'The folder name contains a character the editor does not accept (& " \' ; | < > ^ % ! ` or a line break).' };
  if (/^[\\/]{2}/.test(s)) return { error: 'A network folder (UNC path) is not allowed. Use a folder on a drive of this computer.' };
  if (!/^[A-Za-z]:[\\/]/.test(s)) return { error: 'Write the full path with the drive, for example H:\\sd\\Comfy_UI_V52.' };
  if (s.split(/[\\/]+/).some((x) => x === '..')) return { error: 'The folder must not contain "..".' };
  const want = path.win32.normalize(s).replace(/[\\/]+$/, '');
  let real; try { real = fs.realpathSync.native(want); } catch (e) { return { error: 'The folder ' + want + ' does not exist.' }; }
  try { if (!fs.statSync(real).isDirectory()) return { error: want + ' is not a folder.' }; } catch (e) { return { error: 'The folder ' + want + ' does not exist.' }; }
  if (process.platform === 'win32' && !/^[A-Za-z]:\\/.test(real)) return { error: 'The folder ' + want + ' points to a network drive. Use a folder on a drive of this computer.' };
  if (unlinked(want) !== real.toLowerCase()) return { error: 'The folder ' + want + ' is a link (junction or symbolic link) or lies behind one. Use the real folder.' };   // review F2
  for (const L of LAYOUTS) {
    let exe, main; const pe = path.join(real, ...L.exe), pm = path.join(real, ...L.main); try { exe = fs.realpathSync.native(pe); main = fs.realpathSync.native(pm); } catch (e) { continue; }
    if (exe.toLowerCase() !== pe.toLowerCase() || main.toLowerCase() !== pm.toLowerCase()) return { error: 'The ComfyUI folder in ' + real + ' contains a link (junction or symbolic link). Use the real folders.' };   // review F2
    if (!inside(real, exe) || !inside(real, main) || !fs.statSync(exe).isFile() || !fs.statSync(main).isFile()) continue;
    return { root: real, layout: { name: L.name, exe, main, cwd: path.dirname(main) } };
  }
  return { error: 'No ComfyUI found in ' + real + ': it needs ComfyUI\\venv\\Scripts\\python.exe and ComfyUI\\main.py (or venv\\Scripts\\python.exe with main.py, or python_embeded\\python.exe with ComfyUI\\main.py).' };
}
const unlinked = (p) => path.resolve(p).toLowerCase();
/** review F2: the drive of the start folder must be a local or removable drive (Win32_LogicalDisk DriveType 2 or 3), not a network drive. */
export async function driveLocal(root) { if (process.platform !== 'win32') return null; const d = /^([A-Za-z]):/.exec(String(root)); if (!d) return 'The start folder needs a drive letter.';
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${d[1].toUpperCase()}:'").DriveType`]), t = Number(String(out || '').trim());
  return t === 2 || t === 3 ? null : 'The drive ' + d[1].toUpperCase() + ': is not a local drive of this computer (type ' + (out ? String(out).trim() : 'unknown') + '). Use a folder on a local drive.'; }
/** The workflow file of the saved setting: a plain file, at most 8 MB, in the real workflow folder of the start folder (review F7). */
export function workflowFile(cfg) { const wf = WORKFLOWS[cfg.workflow], r = cfg.root && normRoot(cfg.root); if (!wf || !wf.file) throw new Error(cfg.workflow + ' is set up for the Test only. Choose MiniMax H3 ULTRA V3 in Settings, Video platforms, LOCAL.');
  if (!r || r.error) throw new Error('ComfyUI is not set up. Save its address and start folder in Settings, Video platforms, LOCAL. Nothing was started.');
  const dir = path.join(r.layout.cwd, 'user', 'default', 'workflows'), f = path.join(dir, wf.file); let st;
  try { if (fs.realpathSync.native(dir).toLowerCase() !== dir.toLowerCase()) throw new Error('The workflow folder ' + dir + ' is a link (junction or symbolic link) or lies outside the ComfyUI folder.'); st = fs.lstatSync(f); }
  catch (e) { if (/link|outside/.test(e.message)) throw e; throw new Error('The workflow file ' + wf.file + ' is not in the ComfyUI folder (user\\default\\workflows).'); }
  if (st.isSymbolicLink() || !st.isFile() || fs.realpathSync.native(f).toLowerCase() !== f.toLowerCase()) throw new Error('The workflow file ' + wf.file + ' is a link, not a plain file.');
  if (st.size > 8 * 1024 * 1024) throw new Error('The workflow file ' + wf.file + ' is larger than 8 MB.'); return f; }

// ---------------------------------------------------------------- fork.9 (ADR 0015): start, own, stop
// The command is fixed; only the port comes from the saved, checked loopback address and the script is the checked main.py
// by its absolute path (review F2). Same environment as Windows_Run_GPU.bat.
export function startArgs(port, main, reserve = RESERVE_DEFAULT) { if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('bad port for ComfyUI: ' + String(port));
  if (typeof main !== 'string' || !path.isAbsolute(main) || !/main\.py$/i.test(main)) throw new Error('bad main.py path for ComfyUI');
  if (typeof reserve !== 'number' || normReserve(reserve).error) throw new Error('bad reserve VRAM for ComfyUI: ' + String(reserve));   // round 11c: a checked number, one argument
  return ['-s', main, '--windows-standalone-build', '--use-sage-attention', '--listen', '127.0.0.1', '--port', String(port), '--reserve-vram', String(reserve)]; }
export const START_ENV = { PYTORCH_CUDA_ALLOC_CONF: 'expandable_segments:True,garbage_collection_threshold:0.8', NVIDIA_TF32_OVERRIDE: '1', CUDA_MODULE_LOADING: 'LAZY' };
const TEST = process.env.S3DBE_TEST === '1', START_MS = TEST && +process.env.COMFY_START_MS > 0 ? +process.env.COMFY_START_MS : 180000;
const rec = () => path.join(configDir(), 'comfyui-process.json'), logFile = () => path.join(configDir(), 'comfyui.log');
const readRec = () => { try { const j = JSON.parse(fs.readFileSync(rec(), 'utf8')); return j && Number.isInteger(j.pid) ? j : null; } catch (e) { return null; } };
const dropRec = () => { try { fs.unlinkSync(rec()); } catch (e) {} };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const run = (cmd, args) => new Promise((ok) => execFile(cmd, args, { shell: false, windowsHide: true, timeout: 15000, maxBuffer: 1e6 }, (e, out) => ok(e ? null : String(out || ''))));
const sameExe = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
/** Is this PID running, since when, which program? Asked from the operating system; the PID is the only value and a whole number. */
export async function procInfo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return { alive: false };
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return { alive: false }; }
  if (process.platform === 'win32') {
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}"; if ($p) { [pscustomobject]@{ exe = $p.ExecutablePath; started = $p.CreationDate.ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress }`]);
    let j = null; try { j = JSON.parse(out); } catch (e) {} return j ? { alive: true, exe: j.exe || null, started: j.started || null } : { alive: false };
  }
  const out = await run('ps', ['-o', 'lstart=', '-o', 'comm=', '-p', String(pid)]); if (!out || !out.trim()) return { alive: false };
  const t = out.trim(); return { alive: true, started: t.slice(0, 24).trim(), exe: t.slice(24).trim() || null };
}
async function killTree(pid) { if (process.platform === 'win32') return run('taskkill', ['/PID', String(pid), ...(TEST && process.env.COMFY_KILL_LAUNCHER_ONLY === '1' ? [] : ['/T']), '/F']); try { process.kill(-pid, 'SIGTERM'); } catch (e) { try { process.kill(pid, 'SIGTERM'); } catch (e2) {} } }   // the test hook (S3DBE_TEST only) leaves the child alive, as a lingering ComfyUI would
/** The record of the process 3DBE started for this port, only while that very process still runs (same start time, same program). */
async function ownRec(port) { const r = readRec(); if (!r || r.port !== port || r.host !== hostName()) return null; const i = await procInfo(r.pid);
  if (!i.alive) { dropRec(); return null; } if (!r.started || i.started !== r.started || !sameExe(i.exe, r.exe)) { dropRec(); return null; } return r; }
const homeOff = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').split(os.homedir()).join('~').replace(/[A-Za-z]:\\Users\\[^\\\s"']+/gi, '~').replace(/\/(home|Users)\/[^/\s"']+/g, '~');
function tail() { try { const b = fs.readFileSync(logFile()), t = b.subarray(Math.max(0, b.length - 4000)).toString('utf8'); return homeOff(t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(-6).join(' | ')).slice(-900) || '(empty)'; } catch (e) { return '(no log)'; } }
export const scrubPaths = homeOff;   // review F13: every error text that leaves the helper goes through this
// review F1: only a loopback literal (127.x.y.z, [::1]) or localhost, and every address the name resolves to must be loopback
const LITERAL = (h) => h === 'localhost' || h === '[::1]' || /^127\.(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){2}$/.test(h);
export function isLoopIp(ip) { let a = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, ''); const m = /^(?:0{0,4}:){0,5}ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a); if (m) a = m[1];
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(a) || a === '::1' || /^(0{1,4}:){7}0{0,3}1$/.test(a); }
function addr(self) { const cfg = readConfig(self); if (!cfg.root) throw new Error('ComfyUI is not set up. Save its address and start folder in Settings, Video platforms, LOCAL. Nothing was started.');
  const u = new URL(cfg.address); if (!LITERAL(u.hostname)) throw new Error('3DBE generates only with a ComfyUI on this computer (127.0.0.1, ::1 or localhost) in this version. The saved address is ' + cfg.address + '.');
  if (!NET) throw new Error('The network is switched off in this helper (TEIN_NETWORK=0), so ComfyUI was not asked.');
  const pm = /:(\d{1,5})$/.exec(cfg.address), port = pm ? Number(pm[1]) : 0; if (!(port >= 1 && port <= 65535)) throw new Error('The saved ComfyUI address has no usable port.');   // review F12: ":80" stays 80
  return { cfg, port }; }
/** The checked target: { cfg, port, pin, autostart }. Refused before any request when a resolved address is not this computer (review F1). */
export async function localTarget(self = [], lookup) { const { cfg, port } = addr(self), h = await checkHost(cfg.address, self, lookup); if (h.error) throw new Error(h.error);
  if (!h.addresses.every((x) => isLoopIp(x.address))) throw new Error('The name in ' + cfg.address + ' does not point only to this computer, so 3DBE does not use it (it generates only on this computer).');
  return { cfg, port, pin: h.addresses[0], autostart: cfg.address === 'http://127.0.0.1:' + port }; }
/** 'comfy' (answers like ComfyUI), 'other' (something else answers), 'none' (nothing listens) */
export async function probe(address, pin, ms = 3000) { try { const st = await getPinned(address, pin, '/system_stats', AbortSignal.timeout(ms)); return st && typeof st === 'object' && st.system ? 'comfy' : 'other'; }
  catch (e) { const c = (e && e.cause && e.cause.code) || (e && e.code) || ''; if (e && (e.name === 'TimeoutError' || e.name === 'AbortError' || c === 'ABORT_ERR')) return 'slow'; return c === 'ECONNREFUSED' ? 'none' : 'other'; } }
let starting = null, lastStart = null;
/** fork.9 (D83): ComfyUI at the saved address, started from the start folder when nothing answers. Returns { cfg, pin, who: 'ours' | 'yours' }. */
export async function ensureRunning(self = [], on = {}, lookup) {
  if (starting) await starting;
  const { cfg, port, pin, autostart } = await localTarget(self, lookup);
  const a = await probe(cfg.address, pin);
  if (a === 'comfy') return { cfg, pin, who: (await ownRec(port)) ? 'ours' : 'yours' };
  if (a === 'other') throw new Error('Port ' + port + ' answers, but not like ComfyUI. Free the port or change the address in Settings. Nothing was started.');
  if (a === 'slow') throw new Error('Something on port ' + port + ' takes the connection but does not answer. Nothing was started.');
  if (!autostart) throw new Error('ComfyUI does not answer at ' + cfg.address + '. 3DBE starts ComfyUI only at http://127.0.0.1:<port>; start it yourself or change the address in Settings. Nothing was started.');   // review F12
  { const o = readRec(); if (o && o.port !== port && o.host === hostName()) { const i = await procInfo(o.pid); if (i.alive && o.started && i.started === o.started && sameExe(i.exe, o.exe)) throw new Error('The ComfyUI 3DBE started still runs on port ' + o.port + '. Stop ComfyUI first (Settings, Video platforms, LOCAL), then generate on port ' + port + '. Nothing was started.'); } }   // review F5
  if (!starting) starting = startOwn(cfg, pin, port, on).then(() => { lastStart = { ok: true, at: new Date().toISOString() }; }, (e) => { lastStart = { ok: false, at: new Date().toISOString(), error: String(e.message || e) }; throw e; }).finally(() => { starting = null; });
  await starting; return { cfg, pin, who: 'ours', started: true };
}
/** review F4: ends a child we hold the handle of (so it is ours by identity) and waits for it; the record goes only once it is gone. */
async function endChild(child, exited) { if (exited() === null) await killTree(child.pid); for (let n = 0; n < 50 && (await procInfo(child.pid)).alive; n++) await sleep(200);
  const gone = !(await procInfo(child.pid)).alive; if (gone) { const o = readRec(); if (o && o.pid === child.pid) dropRec(); } return gone; }
// D105 (Christian, 21.11.2026): ComfyUI runs at normal priority again; round 11c had lowered it to below normal
async function startOwn(cfg, pin, port, on) {
  const r = normRoot(cfg.root); if (r.error) throw new Error(r.error);   // checked again right before the start (review F2)
  { const bad = await driveLocal(r.root); if (bad) throw new Error(bad); }
  const args = startArgs(port, r.layout.main, cfg.reserveVram == null ? RESERVE_DEFAULT : cfg.reserveVram), f = logFile(); fs.mkdirSync(configDir(), { recursive: true, mode: 0o700 });
  try { if (fs.statSync(f).size > 5e6) fs.renameSync(f, f + '.1'); } catch (e) {}
  fs.appendFileSync(f, '\n==== ' + new Date().toISOString() + ' 3DBE starts ComfyUI on port ' + port + '\n');
  const fake = TEST && process.env.S3DBE_COMFY_FAKE, exe = fake ? process.execPath : r.layout.exe, argv = fake ? [process.env.S3DBE_COMFY_FAKE, ...args] : args;
  const env = { ...process.env, ...START_ENV }; for (const k of Object.keys(env)) if (/^(TEIN_|TOPVIEW_|HIGGSFIELD|ANTHROPIC|CLAUDE)/i.test(k)) delete env[k];   // no key of ours goes to ComfyUI
  if (on.status) on.status('start', 'Starting ComfyUI on this computer');
  const fd = fs.openSync(f, 'a'); let child;
  try { child = spawn(exe, argv, { shell: false, cwd: r.layout.cwd, env, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] }); } finally { fs.closeSync(fd); }
  let exited = null; child.on('exit', (c, sig) => { exited = c == null ? sig || 'signal' : c; }); child.on('error', (e) => { exited = e.code || 'error'; }); child.unref();
  if (!child.pid) { await sleep(50); throw new Error('ComfyUI could not be started (' + (exited || 'no process') + ').'); }
  const ex = () => exited, info = await procInfo(child.pid);
  try { if (!info.alive) throw new Error('it ended at once'); fs.writeFileSync(rec(), JSON.stringify({ pid: child.pid, started: info.started, exe: info.exe || exe, port, root: r.root, host: hostName(), at: new Date().toISOString() }, null, 1), { mode: 0o600 }); }
  catch (e) { if (exited === null) { await endChild(child, ex); throw new Error('Could not write the record of the ComfyUI process (' + e.code + '), so it was stopped again. Nothing was generated.'); } }   // review F4: no orphan
  const t0 = Date.now();
  while (Date.now() - t0 < START_MS) {
    await sleep(TEST ? 200 : 2000);
    if (exited !== null) { await endChild(child, ex); throw new Error('ComfyUI stopped while starting (exit ' + exited + '). Last lines of its log: ' + tail()); }
    if ((await probe(cfg.address, pin, 1500)) === 'comfy') { await keepListener(child.pid, port); return; }   // Nachreview N1 to N3: the identity of the process behind the endpoint
  }
  const gone = await endChild(child, ex); throw new Error('ComfyUI did not start within ' + Math.round(START_MS / 1000) + ' s' + (gone ? '' : ' and could not be stopped (PID ' + child.pid + ')') + '. Last lines of its log: ' + tail());
}
/** Nachreview N5: 'free' only when the connection is refused, 'busy' when it connects, 'unknown' for anything else (also a timeout). */
export const portState = (port, ms = 1000) => new Promise((ok) => { const s = net.connect({ port, host: '127.0.0.1' }); s.setTimeout(Math.max(1, ms), () => { s.destroy(); ok('unknown'); }); s.on('connect', () => { s.destroy(); ok('busy'); }); s.on('error', (e) => ok(e && e.code === 'ECONNREFUSED' ? 'free' : 'unknown')); });
/** Nachreview N5: true once the port is free, false when the budget (a monotonic deadline) runs out; every probe is cut to the time left. */
export async function waitPortFree(port, budgetMs = 15000, probe = portState) { const end = performance.now() + budgetMs;
  for (;;) { const left = end - performance.now(); if (left <= 0) return false;
    const r = await Promise.race([Promise.resolve().then(() => probe(port, Math.min(1000, left))).catch(() => 'unknown'), sleep(left).then(() => 'unknown')]); if (r === 'free') return true;
    const rest = end - performance.now(); if (rest <= 0) return false; await sleep(Math.min(200, rest)); } }
/** Nachreview N1 to N3: the process behind the endpoint 127.0.0.1:<port>, recorded when our start answered: PID, start time, program. */
async function keepListener(childPid, port) { const l = await seam.listenerOf(port); if (!l || !l.pid || (l.pid !== childPid && l.ppid !== childPid)) return;
  const i = await seam.procInfo(l.pid); if (!i.alive || !i.started) return; const r = readRec(); if (!r || r.pid !== childPid) return;
  r.listener = { pid: l.pid, started: i.started, exe: i.exe, endpoint: '127.0.0.1:' + port }; fs.writeFileSync(rec(), JSON.stringify(r, null, 1), { mode: 0o600 });
}
/** fresh check, right before a kill or /free: exactly this process (PID, start time, program) still listens at exactly 127.0.0.1:<port> */
async function confirmListener(L, port) { if (!L || !Number.isInteger(L.pid) || L.endpoint !== '127.0.0.1:' + port) return false;
  const l = await seam.listenerOf(port); if (!l || l.pid !== L.pid || (l.address && l.address !== '127.0.0.1')) return false;
  const i = await seam.procInfo(L.pid); return !!(i.alive && i.started && i.started === L.started && sameExe(i.exe, L.exe)); }
/** for /free: is the ComfyUI behind this port still the one 3DBE started? */
export async function ownListenerConfirmed(port) { const r = readRec(); if (!r || r.port !== port || r.host !== hostName() || !r.listener) return false; return confirmListener(r.listener, port); }
/** review F3: which process listens on this port, and its parent (the venv python.exe is a launcher; ComfyUI itself is its child). */
/** test seam (round 11 Nachreview): the two operating-system lookups, replaceable in this process only */
export const seam = { listenerOf: (port) => listenerOf(port), procInfo: (pid) => procInfo(pid) };
async function listenerOf(port) { if (process.platform !== 'win32') return null; if (!Number.isInteger(port)) return null;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$c = Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"; [pscustomobject]@{ pid = [int]$c.OwningProcess; ppid = [int]$p.ParentProcessId; address = [string]$c.LocalAddress } | ConvertTo-Json -Compress }`]);
  try { return JSON.parse(out); } catch (e) { return { pid: null, ppid: null }; } }
/** fork.9 (D84): stops only the process 3DBE started (same PID, start time and program). Returns { stopped } or { error, status }. */
export async function stopOwn(self = []) {
  const r = readRec(), cfg = readConfig(self), pm = /:(\d{1,5})$/.exec(cfg.address || ''), port = pm ? Number(pm[1]) : null;
  if (!r) { const st = await procState(self); return st.state === 'yours' ? { error: 'ComfyUI on port ' + port + ' was not started by 3DBE. It keeps running.', status: 409 } : { stopped: false, reason: 'ComfyUI is not running.' }; }
  const no = (why) => ({ error: 'The process ' + r.pid + ' was not started by 3DBE for this address (' + why + '). It keeps running.', status: 409 });
  if (r.host !== hostName() || r.port !== port) return no('the record is for another computer or port');   // review F3
  const i = await procInfo(r.pid);
  if (!i.alive) { dropRec(); return { stopped: false, reason: 'The ComfyUI 3DBE started is not running any more.' }; }
  if (!r.started || i.started !== r.started || !sameExe(i.exe, r.exe)) { dropRec(); return no('its start time or program differ'); }
  // review F3, Nachreview N2: whoever listens at 127.0.0.1:<port> must be our starter itself or the child recorded at the start, confirmed now
  const l = await seam.listenerOf(port), own = !!(r.listener && (await confirmListener(r.listener, port)));
  if (l && l.pid && l.pid !== r.pid && !own) return no('the process at 127.0.0.1:' + port + ' is not confirmed as the one 3DBE started');
  await killTree(r.pid); for (let n = 0; n < 50 && (await procInfo(r.pid)).alive; n++) await sleep(200);
  if ((await procInfo(r.pid)).alive) return { error: 'ComfyUI (PID ' + r.pid + ') did not stop. Try again or end it in the Task Manager.', status: 500 };   // review F4: no success while it runs
  // round 11b: the venv python.exe is only the starter; ComfyUI is its child and holds the port. That child (checked above as the
  // listener whose parent is our PID) is ended too if it is still there, and Stop answers only once the port is free (at most 15 s).
  if (own && r.listener.pid !== r.pid && (await confirmListener(r.listener, port))) await killTree(r.listener.pid);   // confirmed again right before the kill
  if (!(await waitPortFree(port, 15000))) return { error: 'ComfyUI stopped, but port ' + port + ' is not confirmed free after 15 s. Try Stop again in a moment.', status: 500 };
  dropRec(); return { stopped: true, pid: r.pid };
}
/** For Settings and the draft page chip: off | starting | ours | yours | other | remote | unknown (no secret, no path). */
export async function procState(self = []) {
  if (starting) return { state: 'starting' };
  const cfg = readConfig(self); let u; try { u = new URL(cfg.address); } catch (e) { return { state: 'unknown' }; }
  if (!LOOP(u.hostname)) return { state: 'remote' }; if (!NET) return { state: 'unknown' };
  const h = await checkHost(cfg.address, self); if (h.error) return { state: 'unknown' };
  const a = await probe(cfg.address, h.addresses[0], 1500), port = Number(u.port);
  if (a === 'comfy') { const o = await ownRec(port); return o ? { state: 'ours', pid: o.pid, port } : { state: 'yours', port }; }
  return { state: a === 'none' ? 'off' : 'other', port };
}
/** What the provider list shows (no network): set up, ready or starting. */
export function localAuth(self = [], host = hostName()) { const c = readConfig(self, host), set = !!(c.root && WORKFLOWS[c.workflow] && WORKFLOWS[c.workflow].generates);   // D99: defaults count, no Settings visit needed
  return { set, kind: 'local', state: starting ? 'starting' : set ? 'ready' : 'not set up', workflow: c.workflow }; }

/** fork.9: one request of any method to the checked address, pinned like getPinned (ADR 0014): no redirect, at most `max`
 * bytes. Answers { status, buf }, or with `toFile` streams the body there (and answers { status, bytes }). */
export function pinned(base, pin, { method = 'GET', p, body = null, headers = {}, max = MAX_BYTES, signal }) {   // files go through download()
  return new Promise((ok, bad) => {
    const u = new URL(base), mod = u.protocol === 'https:' ? https : http, fam = pin.family || (pin.address.includes(':') ? 6 : 4);
    if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//')) return bad(new Error('bad path'));
    const req = mod.request({ protocol: u.protocol, hostname: u.hostname.replace(/^\[|\]$/g, ''), port: u.port || undefined, path: p, method, headers: { accept: 'application/json', ...(body ? { 'content-length': body.length } : {}), ...headers }, signal, agent: false,
      lookup: (h, o, cb) => (o && o.all ? cb(null, [{ address: pin.address, family: fam }]) : cb(null, pin.address, fam)) }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) { res.resume(); return bad(new Error('ComfyUI answered with a redirect, which the helper does not follow.')); }
      let n = 0; const parts = [];
      res.on('data', (c) => { n += c.length; if (n > max) { req.destroy(); return bad(new Error('the answer was larger than ' + Math.round(max / 1048576) + ' MB')); } parts.push(c); });
      res.on('end', () => ok({ status: res.statusCode, buf: Buffer.concat(parts) }));
      res.on('error', bad); });
    req.on('error', bad); if (body) req.write(body); req.end();
  });
}
/** review F9: GET a file from the checked address into `out`: an exclusive temp file next to it (never a predictable name, never
 * truncating anything), a byte limit, backpressure through pipeline(), the temp file removed on any error, then one rename. */
export async function download(base, pin, p, out, { max = 2e9, ms = 300000 } = {}) {
  const tmpf = out + '.' + crypto.randomBytes(6).toString('hex') + '.part', signal = AbortSignal.timeout(ms);
  const res = await new Promise((ok, bad) => { const u = new URL(base), mod = u.protocol === 'https:' ? https : http, fam = pin.family || (pin.address.includes(':') ? 6 : 4);
    const req = mod.request({ protocol: u.protocol, hostname: u.hostname.replace(/^\[|\]$/g, ''), port: u.port || undefined, path: p, method: 'GET', signal, agent: false, lookup: (h, o, cb) => (o && o.all ? cb(null, [{ address: pin.address, family: fam }]) : cb(null, pin.address, fam)) }, ok);
    req.on('error', bad); req.end(); });
  if (res.statusCode !== 200) { res.resume(); throw new Error(res.statusCode >= 300 && res.statusCode < 400 ? 'ComfyUI answered with a redirect, which the helper does not follow.' : 'Could not fetch the video from ComfyUI (' + res.statusCode + ').'); }
  let n = 0; const limit = new Transform({ transform(c, e, cb) { n += c.length; cb(n > max ? new Error('the video was larger than ' + Math.round(max / 1048576) + ' MB') : null, c); } });
  try { await pipeline(res, limit, fs.createWriteStream(tmpf, { flags: 'wx', mode: 0o600 })); if (!n) throw new Error('ComfyUI sent an empty video.'); fs.renameSync(tmpf, out); }
  catch (e) { try { fs.unlinkSync(tmpf); } catch (e2) {} throw e; }
  return { bytes: n };
}
// one GET to the checked address (pinned: the name is not looked up again), no redirect, at most 2 MB, within `signal`
function getPinned(base, pin, p, signal) {
  return new Promise((ok, bad) => {
    const u = new URL(base), mod = u.protocol === 'https:' ? https : http, fam = pin.family || (pin.address.includes(':') ? 6 : 4);
    const req = mod.request({ protocol: u.protocol, hostname: u.hostname.replace(/^\[|\]$/g, ''), port: u.port || undefined, path: p, method: 'GET', headers: { accept: 'application/json' }, signal, agent: false,
      lookup: (h, o, cb) => (o && o.all ? cb(null, [{ address: pin.address, family: fam }]) : cb(null, pin.address, fam)) }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) { res.resume(); return bad(new Error('ComfyUI answered with a redirect, which the helper does not follow.')); }
      if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); return bad(Object.assign(new Error('answered ' + res.statusCode), { status: res.statusCode })); }
      const parts = []; let n = 0;
      res.on('data', (c) => { n += c.length; if (n > MAX_BYTES) { req.destroy(); bad(new Error('the answer was larger than 2 MB')); } else parts.push(c); });
      res.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { bad(new Error('the answer was not JSON')); } });
      res.on('error', bad); });
    req.on('error', bad); req.end();
  });
}
const why = (e, address) => {
  const c = (e && e.cause && e.cause.code) || (e && e.code) || '';
  if (e && (e.name === 'TimeoutError' || e.name === 'AbortError' || c === 'ABORT_ERR')) return 'No answer from ' + address + ' within 3 seconds.';
  if (c === 'ECONNREFUSED') return 'Nothing answers on ' + address + '. Is ComfyUI running?';
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN') return 'The computer name in ' + address + ' could not be found.';
  if (c === 'EHOSTUNREACH' || c === 'ENETUNREACH') return 'The computer at ' + address + ' cannot be reached from here.';
  return upstream((e && e.message) || e).slice(0, 200);
};

/** Asks the SAVED address whether ComfyUI runs there and whether the workflow's nodes and model files are present. */
export async function testComfy(self = []) {
  const cfg = readConfig(self), wf = WORKFLOWS[cfg.workflow];
  if (!cfg.saved) return { ok: false, reachable: false, reason: 'Save the address first. The helper only asks an address you saved.' };
  if (!NET) return { ok: false, reachable: false, off: true, address: cfg.address, reason: 'The network is switched off in this helper (TEIN_NETWORK=0), so ComfyUI was not asked.' };
  const h = await checkHost(cfg.address, self); if (h.error) return { ok: false, reachable: false, address: cfg.address, reason: h.error };   // L5: checked again now, then pinned
  const signal = AbortSignal.timeout(TIMEOUT_MS), get = (p) => getPinned(cfg.address, h.addresses[0], p, signal);
  let st;
  try { st = await get('/system_stats'); } catch (e) { return { ok: false, reachable: false, address: cfg.address, reason: e.status ? cfg.address + ' answers, but not like ComfyUI (/system_stats ' + e.message + ').' : why(e, cfg.address) }; }
  if (!st || typeof st !== 'object' || !st.system) return { ok: false, reachable: false, address: cfg.address, reason: cfg.address + ' answers, but not like ComfyUI.' };
  const sys = st.system, dev = Array.isArray(st.devices) && st.devices[0], s = (v, n) => (v == null ? null : String(v).slice(0, n));
  const folders = [...new Set(wf.models.map((m) => m.folder))];
  const [lists, nodes] = await Promise.all([
    Promise.all(folders.map((f) => get('/models/' + f).then((l) => (Array.isArray(l) ? l.map((x) => String(x).split(/[\\/]/).pop()) : null)).catch(() => null))),
    Promise.all(wf.nodes.map((n) => get('/object_info/' + n).then((j) => !!(j && Object.prototype.hasOwnProperty.call(j, n))).catch(() => null))),
  ]);
  const byFolder = Object.fromEntries(folders.map((f, i) => [f, lists[i]]));
  const models = wf.models.map((m) => ({ ...m, found: byFolder[m.folder] ? byFolder[m.folder].includes(m.file) : null }));
  const nodeList = wf.nodes.map((n, i) => ({ name: n, found: nodes[i] }));
  const missing = models.filter((m) => m.found !== true).length + nodeList.filter((n) => n.found !== true).length;
  return { ok: missing === 0, reachable: true, address: cfg.address, workflow: cfg.workflow, version: s(sys.comfyui_version, 40), device: s(dev && dev.name, 80), nodes: nodeList, models, missing,
    reason: missing ? missing + ' of ' + (models.length + nodeList.length) + ' parts of ' + cfg.workflow + ' are missing or could not be listed.' : null };
}

/** The routes /api/local-platforms… (all from the editor page only, ADR 0008). */
export async function route(req, res, p, { needPage, send, body, self }) {
  if (needPage()) return;
  if (req.method === 'GET' && p.length === 2) return send(res, 200, { comfyui: await view(self) });
  if (p[2] !== 'comfyui') { req.resume(); return send(res, 404, { error: 'no such local platform' }); }
  if (req.method === 'PUT' && p.length === 3) {
    let b; try { b = JSON.parse((await body(req)) || '{}'); } catch (e) { return send(res, 400, { error: 'The setting could not be read.' }); }
    const r = await saveConfig(b, self); if (r.error) return send(res, 400, { error: r.error }); return send(res, 200, { comfyui: await view(self) });
  }
  if (req.method === 'POST' && p[3] === 'test' && p.length === 4) { await body(req).catch(() => ''); return send(res, 200, await testComfy(self)); }   // the body is ignored on purpose: no address from the page
  // fork.9 (ADR 0015): Start (the same start as on Generate, in the background; Settings reads the state again) and Stop (only our own process)
  if (req.method === 'POST' && p[3] === 'start' && p.length === 4) { await body(req).catch(() => ''); try { addr(self); } catch (e) { return send(res, 400, { error: String(e.message || e) }); }
    const go = ensureRunning(self).catch(() => {}); await Promise.race([go, sleep(4000)]); return send(res, 200, { comfyui: await view(self) }); }   // by then it runs, or the start is under way
  if (req.method === 'POST' && p[3] === 'stop' && p.length === 4) { await body(req).catch(() => ''); const r = await stopOwn(self); if (r.error) return send(res, r.status || 400, { error: r.error }); return send(res, 200, { ...r, comfyui: await view(self) }); }
  req.resume(); return send(res, 404, { error: 'not found' });
}
