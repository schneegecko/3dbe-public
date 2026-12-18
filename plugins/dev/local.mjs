// The local run of 3DBE dev through ComfyUI on this computer (fork D82 to D91, moved out of bridge.mjs by ADR 0021).
// No paid switch and no money, but the same approval, confirm and receipt as a send; the blockout is rendered like for
// every provider; the prompt id goes into job.json as soon as ComfyUI took it. The helper hands over its own functions
// as ctx, so the run uses the same attempt journal, status and snapshot as a paid send.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as comfy from './providers/comfyui.mjs';
import * as comfyRun from './providers/comfyrun.mjs';

/** the local run of one draft; errors never carry a user profile path (review F13) */
export async function send(ctx, id, snap) { try { return await sendLocal0(ctx, id, snap); } catch (e) { throw new Error(comfy.scrubPaths(String((e && e.message) || e))); } }

/** cancel this draft's local run (only a prompt this helper queued in ComfyUI) */
export async function cancel(id, job, self) { try { return await comfyRun.cancel(id, job, self); } catch (e) { return { error: comfy.scrubPaths(String(e.message || e)) }; } }

export const scrub = (s) => comfy.scrubPaths(String(s));
export const NOT_SET_UP = 'ComfyUI is not set up. Save its address and start folder in Settings, Video platforms, LOCAL. Nothing was started.';

async function sendLocal0(ctx, id, snap) {
  const { DRAFTS, readJ, providerOf, checkLimits, checkRefs, genDirOf, newAttempt, mark, journalOf, running, setStatus, redact, snapshotInto, publish,
    lookStillIn, LOOK_STILL_MSG, TWN, RLIM, run, checkWindowFrames, writeAttemptManifest, sha256File, PORT, PAGE_PORT } = ctx;
  const d = path.join(DRAFTS, id), M = snap.M, { ap } = M; if (!ap) throw new Error('This draft is not approved.');   // fork (D120): the manifest of the send route
  const p = providerOf(ap.provider || ''); if (!p || p.mode !== 'local') throw new Error('This draft is not approved for ComfyUI.'); if (!(await p.auth()).set) throw new Error(NOT_SET_UP);
  { const bad = checkLimits(p, M.job); if (bad.length) throw new Error(bad[0].replace(/^./, (c) => c.toUpperCase()) + '. Nothing was started.'); } if (M.job.frames) throw new Error('ComfyUI takes the blockout video, not the frames sheet. Switch the reference back to the video. Nothing was started.');
  const local = M.manifest.local /* round 11b: References is experimental */, base = { provider: p.id, via: 'comfyui', cost: 0, unit: null, label: p.label };
  // fork (D120, ADR 0018 R2, R3): a local run has its attempt folder and journal like a paid send. It costs nothing, so no state of it ever blocks a send.
  checkRefs(id); genDirOf(d);   // as before D120: a reference that is a link or broke a limit, or a gen folder that is a link, stops the run before anything starts (Nachreview N4, round 12 F1, F2, F7)
  const A = newAttempt(d, { kind: 'local', provider: p.id, manifestHash: M.hash }), note = (s, more) => { try { mark(d, A.id, s, more); } catch (e) {} }, jf = path.join(d, 'job.json');
  const on = { status: (step, text) => { if (running.get(id) === snap.resv) setStatus(id, { step, text }); }, log: (t) => fs.appendFileSync(path.join(d, 'send-log.txt'), new Date().toISOString() + ' ' + redact(t) + '\n'),
    queued: (info) => { fs.writeFileSync(jf, JSON.stringify({ ...base, ...info, attempt: A.id, manifest: M.hash, created_at: new Date().toISOString() }, null, 1)); note('accepted', { jobId: info.id, via: 'comfyui' }); on.log('Queued in ComfyUI as ' + info.id + ' (' + info.mode + ', ' + info.resolution + ', seed ' + info.seed + ', ComfyUI ' + info.comfy + ').'); } };
  try { const { job, uploads } = await snapshotInto(A.dir, id, M); publish(id, job);
  // fork (D116, was D114): the run takes the draft's window (a Length from before D116 is a window from 0 s); job.seconds is its length, and the cut to the H3 length below starts at its first frame
  const win = job.window, take = +job.take || +job.seconds, runSec = win ? win.len : null;
  const gdir = genDirOf(A.dir);   // Nachreview N4: gen must be a real folder, never a link out; D120: inside the attempt
  // round 11d (D94): Image to Video starts from the draft's look still (a scene picture for 0 s); the raw first frame of the blockout is grey and no start image
  let start = null, keyframes = null, look = null; if (local.mode === 'i2v') { const hit = lookStillIn(job); if (!hit) throw new Error(LOOK_STILL_MSG); start = hit.file; }
  else if (comfyRun.REF_SETTINGS.input === 'video') { const sc = lookStillIn(job); if (sc) look = { file: sc.file, ref: sc.ref }; }   // fork (round 12, D100): References takes the look still as <Picture 1> next to the blockout
  // fork (round 11b, 11d): what goes up is made here in the attempt folder, at the target size (scaled to cover, centre cut). References: the blockout
  // at half the target size (D96, REF_SETTINGS.scale) and cut to the H3 length, or five keyframes (REF_SETTINGS.input = keyframes). H3 keeps a reference
  // video at its own size (up to 1344 x 768) and the Media Loader resamples it to 24 fps, so a smaller picture is what shortens the sequence.
  { const S = comfyRun.SIZES[local.res], R = comfyRun.REF_SETTINGS, len = comfyRun.h3Length(+job.seconds || 5), ev = (n) => Math.max(2, Math.round(n / 2) * 2), vfOf = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
    const fit = async (src, out, args) => { const ext = path.extname(out), tmp = out.slice(0, -ext.length) + '.' + crypto.randomBytes(6).toString('hex') + ext;   // a fresh file (-n never overwrites), then one rename
      const r = await run('ffmpeg', ['-v', 'error', '-n', ...args(src), tmp]); if (r.code !== 0 || !fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (e) {} throw new Error('Could not prepare ' + path.basename(out) + ' for ComfyUI (ffmpeg: ' + (String(r.err || '').trim().split('\n').pop() || 'exit ' + r.code).slice(0, 200) + ').'); } genDirOf(A.dir); fs.renameSync(tmp, out); return out; };
    const still = (at, w, h) => (src) => [...(at > 0 ? ['-ss', String(at)] : []), '-max_pixels', String(RLIM.imgMax * RLIM.imgMax) /* fork (D107) */, '-i', src, '-vf', vfOf(w, h), '-frames:v', '1'];   // no seek for 0 s: a JPEG taken from a clip gives no frame with "-ss 0" (run I1)
    if (local.mode === 'i2v') start = await fit(start, path.join(gdir, 'comfy-start-' + local.res + '.png'), still(0, S.w, S.h));
    else if (R.input === 'keyframes') { keyframes = []; const n = R.keyframes; for (let k = 0; k < n; k++) keyframes.push(await fit(job.video.file, path.join(gdir, 'comfy-key' + (k + 1) + '-' + local.res + '.png'), still(+(Math.min(len.seconds, +job.seconds || len.seconds) * k / (n - 1) - (k === n - 1 ? 0.05 : 0)).toFixed(3), S.w, S.h))); }
    else { job.video.file = await fit(win ? job.video.full : job.video.file, path.join(gdir, 'comfy-ref-' + local.res + '.mp4'), (src) => ['-i', src, ...(win ? [] : ['-t', len.seconds.toFixed(3)]), '-vf', (win ? TWN.trimFilter(win, len.frames) + ',tpad=stop_mode=clone:stop=' + len.frames + ',' : '') /* fork (D116): from the window's first frame, H3's length; review F9: the last frame held when the take ends first */ + vfOf(ev(S.w * R.scale), ev(S.h * R.scale)) + ',fps=24', ...(win ? ['-frames:v', String(len.frames)] : []), '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18']);
      if (win) await checkWindowFrames(job.video.file, win, len.frames);   // round 2 B4: the reference H3 gets is measured too
      if (look) look.file = await fit(look.file, path.join(gdir, 'comfy-look-' + local.res + '.png'), still(0, S.w, S.h)); } }   // fork (round 12, D101): the look still at the target size, like the I2V start image
  { const made = fs.readdirSync(gdir).filter((n) => /^comfy-[\w.-]+$/.test(n)); writeAttemptManifest(A.dir, M, [...uploads, ...made.map((n) => ({ role: 'comfy', tag: null, file: 'gen/' + n, bytes: fs.statSync(path.join(gdir, n)).size, sha256: sha256File(path.join(gdir, n)) }))]);
    try { const g2 = genDirOf(d); for (const n of [...made, ...fs.readdirSync(gdir).filter((x) => /^up-[\w.-]+\.jpg$/.test(x))]) fs.copyFileSync(path.join(gdir, n), path.join(g2, n)); } catch (e) {} }   // copies for the page and the record; no run reads them
  const r = await comfyRun.generate({ draftId: id, job, take, runSec, window: win, manifestHash: M.hash /* fork (D120): the request is the manifest */, local, startImage: start, keyframes, look, self: [PORT, PAGE_PORT], on, out: path.join(d, 'result.mp4'), prev: readJ(jf) /* review F11 */ });
  fs.writeFileSync(jf, JSON.stringify({ ...base, ...r, attempt: A.id, manifest: M.hash, created_at: (readJ(jf) || {}).created_at, finished_at: new Date().toISOString() }, null, 1)); note('done'); on.log('Done in ' + Math.round(r.ms / 1000) + ' s: ' + r.output + '.'); setStatus(id, { step: 'done', text: 'Done' });
  } catch (e) { const j = journalOf(d, A.id); note(j && j.state === 'prepared' ? 'not-sent' : 'run-failed', { reason: redact(comfy.scrubPaths(String((e && e.message) || e)), 300) }); throw e; } }
