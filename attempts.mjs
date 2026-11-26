// Send attempts (fork file, D120, ADR 0018): the canonical hash of a manifest, the folder and the append-only journal of one attempt,
// and the lock of a drafts folder across helper processes. No provider, no network.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// ---- R1: canonical JSON and hashes
/** JSON with the keys of every object sorted; undefined is left out like JSON.stringify does */
export function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
/** the hash of a file's bytes, or null when it cannot be read */
export const sha256File = (f) => { try { return sha256(fs.readFileSync(f)); } catch (e) { return null; } };
/** manifestHash: the first 32 hex characters of the SHA-256 of the canonical JSON */
export const hashOf = (manifest) => sha256(canon(manifest)).slice(0, 32);
/** the top-level fields in which two manifests differ (for the reason of a refusal) */
export function diffOf(a, b) { const out = []; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if (canon((a || {})[k]) !== canon((b || {})[k])) out.push(k); return out.sort(); }

/** Write a file so that it is either the old or the new one, and flushed to the disk when this returns. Round 4 (F2): a flush that fails
 * is an error, not a detail: the caller (the guard before a paid request) must not go on. The folder entry itself cannot be flushed on
 * Windows; a power loss during the rename is a residual risk (ADR 0018). */
export function writeDurable(file, text) {
  const tmp = file + '.' + crypto.randomBytes(6).toString('hex') + '.tmp', fd = fs.openSync(tmp, 'w');
  try { try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, file); }
  catch (e) { try { fs.unlinkSync(tmp); } catch (e2) {} throw e; }
}
const readT = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// ---- R2, R3: the attempt folder and its journal
export const BLOCKING = ['paid-call-started', 'ambiguous'];
const MOVES = { prepared: ['paid-call-started', 'not-sent', 'accepted'], 'paid-call-started': ['accepted', 'refused', 'ambiguous', 'abandoned-by-user'], ambiguous: ['accepted', 'abandoned-by-user'] };
/** an attempt id as this module makes it; anything else never becomes part of a path */
export const okAttempt = (s) => typeof s === 'string' && /^a\d{17}-[0-9a-f]{8}$/.test(s);
let lastStamp = 0;   // the ids of one helper sort in the order they were made, also within one millisecond
const attemptsDir = (draftDir) => path.join(draftDir, 'attempts');
const journalFile = (draftDir, id) => path.join(attemptsDir(draftDir), id, 'journal.json');

/** A new attempt: its own folder (one exclusive mkdir) and its journal in state `prepared`. head = { kind, provider, manifestHash, … }. */
export function newAttempt(draftDir, head = {}) {
  fs.mkdirSync(attemptsDir(draftDir), { recursive: true });
  for (;;) {
    lastStamp = Math.max(Date.now(), lastStamp + 1); const t = new Date(lastStamp), p2 = (n) => String(n).padStart(2, '0'), id = `a${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}${p2(t.getHours())}${p2(t.getMinutes())}${p2(t.getSeconds())}${String(t.getMilliseconds()).padStart(3, '0')}-${crypto.randomBytes(4).toString('hex')}`, dir = path.join(attemptsDir(draftDir), id);
    if (fs.existsSync(dir)) continue;
    // round 5 (H4): the folder is built under a name the scan ignores (a leading dot) and gets its final name only when `prepared` is written
    // and flushed. A first write that fails leaves a staging folder at most, never a named attempt without a journal (which blocks the draft).
    const stage = path.join(attemptsDir(draftDir), '.new-' + crypto.randomBytes(6).toString('hex')), at = new Date().toISOString(), j = { v: 1, attempt: id, ...head, created: at, state: 'prepared', events: [{ at, state: 'prepared' }] };
    fs.mkdirSync(stage);
    try { writeDurable(path.join(stage, 'journal.json'), JSON.stringify(j, null, 1)); fs.renameSync(stage, dir); }
    catch (e) { try { fs.rmSync(stage, { recursive: true, force: true }); } catch (e2) {} if (fs.existsSync(dir) && !fs.existsSync(stage)) continue; throw e; }   // the name was taken in this very moment: the next one
    return { id, dir, journal: j };
  }
}
/** the journal of one attempt, or null when it is not there or cannot be read as one */
export function journalOf(draftDir, id) { if (!okAttempt(id)) return null; const j = readJ(journalFile(draftDir, id)); return j && j.attempt === id && Array.isArray(j.events) && typeof j.state === 'string' ? j : null; }
/** what stands for a record that cannot be read (round 4, F2): it is never "no attempt". `broken` blocks every paid send and finalize of the draft. */
const broken = (name, why) => ({ attempt: name, broken: true, state: 'unreadable', kind: 'unknown', created: null, events: [], why });
/**
 * Every attempt of a draft, oldest first. Fail closed: an entry of attempts/ whose journal is missing, damaged or not a journal, an entry
 * with a name this module did not make, and a folder attempts/ that cannot be listed all come back as { broken: true, state: 'unreadable' }.
 */
export function attemptsOf(draftDir) {
  let names; try { names = fs.readdirSync(attemptsDir(draftDir)); } catch (e) { return e.code === 'ENOENT' ? [] : [broken('attempts', 'the folder attempts cannot be listed (' + e.code + ')')]; }
  return names.filter((n) => !n.startsWith('.')) /* round 5 (H4): an attempt that is still being built, or the leftover of a start that failed */.sort().map((id) => journalOf(draftDir, id) || broken(id, okAttempt(id) ? 'its journal.json is missing or cannot be read' : 'it is not an attempt folder of 3DBE'));
}
/** an accepted send whose job is not known to have ended and that the user did not set aside: it is followed before anything new is paid (round 4, F1) */
const ENDED = ['job-succeeded', 'job-failed', 'job-missing', 'set-aside-by-user'];
export const isOpen = (j) => !!j && !j.broken && j.kind === 'send' && j.state === 'accepted' && !!j.jobId && !j.events.some((e) => ENDED.includes(e.note));
/**
 * Append to the journal of one attempt. A state the journal may move to changes `state`; anything else is kept as a note (the list only
 * grows, a late refusal never clears `ambiguous`). Returns { journal, moved }. Throws when the journal cannot be read or written.
 */
export function mark(draftDir, id, state, more = {}) {
  const j = journalOf(draftDir, id); if (!j) throw new Error('This attempt has no readable journal (' + String(id).slice(0, 40) + ').');
  const ok = (MOVES[j.state] || []).includes(state), ev = { at: new Date().toISOString(), ...(ok ? { state } : { note: state, while: j.state }), ...more };
  j.events.push(ev);
  if (ok) { j.state = state; for (const k of ['jobId', 'via', 'reason', 'code', 'late']) if (more[k] != null) j[k] = more[k]; }
  else if (more.jobId != null && j.jobId == null) { j.jobId = more.jobId; if (more.via != null) j.via = more.via; }   // a late job id is kept against its attempt, whatever its state
  writeDurable(journalFile(draftDir, id), JSON.stringify(j, null, 1));
  return { journal: j, moved: ok };
}

// ---- R4: one helper per drafts folder
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
/**
 * The lock of a drafts folder: <drafts>/.helper.lock = { pid, port, started, token }. hold() takes or keeps the lock and resolves { ok } or
 * { ok: false, holder }; mine() is the cheap check for the guard; release() removes our own lock.
 * Round 4 (F3): a lock whose process is alive is never taken, whatever answers on its port. The lock appears with its content in one step
 * (written beside, then linked: a link fails when the name exists), so no empty lock is ever visible and two contenders cannot both win.
 * After taking a stale lock hold() looks again a moment later: a contender that removed "the stale lock" a moment too late removed ours.
 * Residual (ADR 0018): a dead helper's pid reused by another process keeps its lock until that process ends or the file is deleted.
 */
export function helperLock(draftsDir, port) {
  const file = path.join(draftsDir, '.helper.lock'), me = { pid: process.pid, port, started: new Date().toISOString(), token: crypto.randomBytes(8).toString('hex') };
  const mine = () => { const c = readJ(file); return !!c && c.token === me.token && c.pid === me.pid; };
  const take = () => { fs.mkdirSync(draftsDir, { recursive: true }); const tmp = file + '.' + me.token + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(me, null, 1));
    try { fs.linkSync(tmp, file); return true; } catch (e) { if (e.code === 'EEXIST') return false; try { const fd = fs.openSync(file, 'wx'); try { fs.writeSync(fd, JSON.stringify(me, null, 1)); } finally { fs.closeSync(fd); } return true; } catch (e2) { if (e2.code === 'EEXIST') return false; throw e2; } }   // a file system without links: exclusive create
    finally { try { fs.unlinkSync(tmp); } catch (e) {} } };
  async function hold() {
    for (let i = 0; i < 5; i++) {
      if (mine()) return { ok: true };
      if (take()) { await sleep(40); continue; }
      const raw = readT(file); let c = null; try { c = JSON.parse(raw); } catch (e) {}
      if (c && Number.isInteger(c.pid) && c.pid !== me.pid && alive(c.pid)) return { ok: false, holder: { pid: c.pid, port: c.port, started: c.started } };
      if (!c && i < 4) { await sleep(120); continue; }   // not readable right now (a helper from before round 4 wrote it in two steps): look again
      if (readT(file) === raw) { try { fs.unlinkSync(file); } catch (e) {} }   // stale: its process is gone
    }
    const c = readJ(file); return mine() ? { ok: true } : { ok: false, holder: c ? { pid: c.pid, port: c.port, started: c.started } : null };
  }
  const release = () => { try { if (mine()) fs.unlinkSync(file); } catch (e) {} };
  return { file, hold, mine, release };
}
