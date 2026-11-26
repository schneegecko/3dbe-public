// Secret store for the local helper (fork addition, 2026-11-19). One named secret per provider.
// Secrets never live in the project folder, in a draft, in a log, or in an answer to the page.
//
// Where a secret is kept:
//   macOS    Keychain (service "s3dbe-<name>"; Tein keeps its upstream entry "tein-api-key" / "street-pov")
//   Windows  a file under %USERPROFILE%\.config\street-pov\<name>.dpapi, encrypted with Windows DPAPI for the
//            signed-in Windows user (another user or another PC cannot read it)
//   else     a file under ~/.config/street-pov/<name> with mode 600
// KEY_STORE=plain forces the plain file everywhere (tests, or a machine where DPAPI is not available).
// KEY_STORE=file is the upstream switch "no Keychain"; on Windows it still means the DPAPI file.
// An environment variable (for Tein: TEIN_API_KEY) wins over the store and is never written anywhere.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { noteSecret } from './providers/runtime.mjs';   // fork.8 review (M1): every secret read or saved is known to redact()

const cfgDir = () => process.env.STREET_POV_CONFIG_DIR || path.join(os.homedir(), '.config', 'street-pov');
/** The per-computer folder outside the project (fork.8, ADR 0014): local-platforms.json lives here too, next to the secrets. */
export const configDir = cfgDir;
const ENV = { tein: 'TEIN_API_KEY' };
const LEGACY_PLAIN = { tein: 'tein-key' };              // upstream's plain-text file name
const KEYCHAIN = { tein: ['-s', 'tein-api-key', '-a', 'street-pov'] };
const okName = (n) => /^[a-z][a-z0-9-]{1,30}$/.test(n);
const mode = () => (process.env.KEY_STORE === 'plain' ? 'plain' : process.platform === 'win32' ? 'dpapi' : process.platform === 'darwin' && process.env.KEY_STORE !== 'file' ? 'keychain' : 'plain');

function run(cmd, args, input) {
  return new Promise((ok) => {
    let out = '', err = '';
    let c; try { c = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, timeout: 30000 /* fork (D120 round 4, F13): the keychain or DPAPI call ends after 30 s (code null = failed), it had no limit */ }); } catch (e) { return ok({ code: -1, out, err: String(e) }); }
    c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (err += d));
    c.on('error', () => ok({ code: -1, out, err })); c.on('close', (code) => ok({ code, out, err }));
    c.stdin.on('error', () => {}); c.stdin.end(input == null ? '' : input);
  });
}

// DPAPI through Windows PowerShell. The secret travels on stdin and stdout only, never as a command-line argument.
const PS = (body) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(body, 'utf16le').toString('base64')];
const PS_PROTECT = "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$t=[Console]::In.ReadToEnd();$b=[Convert]::FromBase64String($t.Trim());$p=[Security.Cryptography.ProtectedData]::Protect($b,$null,'CurrentUser');[Console]::Out.Write([Convert]::ToBase64String($p))";
const PS_UNPROTECT = "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$t=[Console]::In.ReadToEnd();$b=[Convert]::FromBase64String($t.Trim());$p=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,'CurrentUser');[Console]::Out.Write([Convert]::ToBase64String($p))";
async function dpapi(script, bytes) {
  const r = await run('powershell.exe', PS(script), bytes.toString('base64'));
  if (r.code !== 0 || !r.out.trim()) throw new Error('Windows could not ' + (script === PS_PROTECT ? 'protect' : 'read') + ' the saved secret (DPAPI).');
  return Buffer.from(r.out.trim(), 'base64');
}

const cache = new Map();   // name -> { value, store }; the helper is one process, so a secret is decrypted once
const fileOf = (name, kind) => path.join(cfgDir(), kind === 'dpapi' ? name + '.dpapi' : LEGACY_PLAIN[name] || name);

/** Read a secret. Returns { value, store } or null. store: 'env' | 'keychain' | 'dpapi' | 'file'. */
export async function getSecret(name) {
  if (!okName(name)) throw new Error('bad secret name');
  const env = ENV[name] && process.env[ENV[name]]; if (env && env.trim()) { noteSecret(env.trim()); return { value: env.trim(), store: 'env' }; }
  if (cache.has(name)) return cache.get(name);
  const m = mode(); let hit = null;
  if (m === 'keychain') { const r = await run('security', ['find-generic-password', ...(KEYCHAIN[name] || ['-s', 's3dbe-' + name, '-a', 'street-pov']), '-w']); if (r.code === 0 && r.out.trim()) hit = { value: r.out.trim(), store: 'keychain' }; }
  if (!hit && m === 'dpapi') {
    try { const enc = fs.readFileSync(fileOf(name, 'dpapi'), 'utf8').trim(); if (enc) hit = { value: (await dpapi(PS_UNPROTECT, Buffer.from(enc, 'base64'))).toString('utf8'), store: 'dpapi' }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    // a plain-text file left by the upstream version: move it into the DPAPI file once, then remove it
    if (!hit) { let plain = null; try { plain = fs.readFileSync(fileOf(name, 'plain'), 'utf8').trim(); } catch (e) {} if (plain) { await setSecret(name, plain); return cache.get(name); } }
  }
  if (!hit && m !== 'dpapi') { try { const v = fs.readFileSync(fileOf(name, 'plain'), 'utf8').trim(); if (v) hit = { value: v, store: 'file' }; } catch (e) {} }
  if (hit) { cache.set(name, hit); noteSecret(hit.value); }
  return hit;
}

/** Save a secret. Returns the store it went to. */
export async function setSecret(name, value) {
  if (!okName(name)) throw new Error('bad secret name');
  if (typeof value !== 'string' || !value) throw new Error('empty secret');
  noteSecret(value);
  const m = mode(); let store = 'file';
  if (m === 'keychain') { const r = await run('security', ['add-generic-password', '-U', ...(KEYCHAIN[name] || ['-s', 's3dbe-' + name, '-a', 'street-pov']), '-w', value]); if (r.code === 0) { try { fs.unlinkSync(fileOf(name, 'plain')); } catch (e) {} cache.set(name, { value, store: 'keychain' }); return 'keychain'; } }
  fs.mkdirSync(cfgDir(), { recursive: true, mode: 0o700 });
  if (m === 'dpapi') {
    const enc = await dpapi(PS_PROTECT, Buffer.from(value, 'utf8'));
    fs.writeFileSync(fileOf(name, 'dpapi'), enc.toString('base64') + '\n', { mode: 0o600 });
    try { fs.unlinkSync(fileOf(name, 'plain')); } catch (e) {}
    store = 'dpapi';
  } else { const f = fileOf(name, 'plain'); fs.writeFileSync(f, value + '\n', { mode: 0o600 }); try { fs.chmodSync(f, 0o600); } catch (e) {} }
  cache.set(name, { value, store });
  return store;
}

// fork.8 review (M4): a removal that fails is reported (only "already absent" is fine), and it wins over a write that was
// still on its way: delSecret raises the entry's generation first, setSecretIf() writes only while the generation it started
// with is still current. withLock() runs the saves and removals of one entry one after another.
const gens = new Map(), locks = new Map();
export const generation = (name) => gens.get(name) || 0;
export const bumpGeneration = (name) => { gens.set(name, generation(name) + 1); };
export function withLock(name, fn) { const run = (locks.get(name) || Promise.resolve()).then(fn); locks.set(name, run.catch(() => {})); return run; }
export async function setSecretIf(name, value, gen) {
  if (generation(name) !== gen) { const e = new Error('It was removed while it was being checked, so nothing was saved.'); e.removed = true; throw e; }
  return setSecret(name, value);
}
export const setJsonIf = (name, obj, gen) => setSecretIf(name, JSON.stringify(obj), gen);

export async function delSecret(name) {
  if (!okName(name)) throw new Error('bad secret name');
  bumpGeneration(name); cache.delete(name);
  if (mode() === 'keychain') { const r = await run('security', ['delete-generic-password', ...(KEYCHAIN[name] || ['-s', 's3dbe-' + name, '-a', 'street-pov'])]); if (r.code !== 0 && r.code !== 44) throw new Error('The saved secret could not be removed from the Keychain.'); }   // 44 = not found
  for (const k of ['dpapi', 'plain']) { try { fs.unlinkSync(fileOf(name, k)); } catch (e) { if (e.code !== 'ENOENT') throw new Error('The saved secret could not be removed from this computer (' + e.code + ').'); } }
}

/** JSON blobs (OAuth tokens) on top of the same store. */
export async function getJson(name) { const s = await getSecret(name); if (!s) return null; try { const o = JSON.parse(s.value); for (const [k, v] of Object.entries(o || {})) if (/token|key|secret/i.test(k)) noteSecret(v); return o; } catch (e) { return null; } }
export const setJson = (name, obj) => setSecret(name, JSON.stringify(obj));
export const _resetCacheForTests = () => cache.clear();
