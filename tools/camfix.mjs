// Camera fixes for ANY project, with or without a shot sheet (the helper's "Fix notes" uses this when a project has no sheet).
//   node tools/camfix.mjs <project-id> <ops.json>            apply the changes and save projects/<id>/editor-project.json
//   node tools/camfix.mjs <project-id> --info                list the shots, the subjects and the camera now (changes nothing)
//
// ops.json is a list of changes, each over some PLAYBACK seconds (the seconds on the editor's timeline):
//   [{ "a": 9.2, "b": 12.4, "closer": 0.3 }, { "a": 15, "b": 19, "rise": 0.8, "tilt": -6, "lookAt": "Farmer" }]
// Fields (all optional, combined in this order):
//   lookAt  "Subject name"   aim the camera at that subject (use --info for the names); without it "closer" goes toward the
//                            subject nearest the middle of the frame and keeps it where it was in the picture
//   closer  0.3              move 30% of the way toward the subject (negative = further away; never nearer than about 1.1 m)
//   dolly   1.5              metres forward along the view (negative = back)
//   truck   1.0              metres to the camera's right (negative = left)
//   rise    0.5              metres up (negative = down; never below 0.15 m above y = 0)
//   pan     10               degrees to the right (negative = left)      } after lookAt, these turn away from the subject,
//   tilt    -5               degrees up (negative = down)                } e.g. to put it on a third of the frame
//   roll    8                degrees of roll added (a Dutch angle)
//   fov     40               the lens: vertical field of view in degrees (smaller = longer lens, tighter); or
//   zoom    1.5              tighter by that factor (2 = twice as tight), keeping the camera where it is
// A change covers the whole shot when its seconds cover most of a shot between two cuts; otherwise only those seconds
// (the camera eases into and out of it over about a second). It writes "Your keys" (the edit layer); the original
// camera, cuts, speed and tracking are not touched. Every run starts again from <ops.json>.base.json (a copy of the
// project made on the first run), so edit the ops file and run it again until the stills look right.
// Nothing is sent anywhere and nothing costs money.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [pid, opsArg] = process.argv.slice(2);
const die = (m) => { console.error(m); process.exit(2); };
if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(pid || '') || !opsArg) die('usage: node tools/camfix.mjs <project-id> <ops.json>   |   node tools/camfix.mjs <project-id> --info');
const pd = path.join(ROOT, 'projects', pid), projFile = path.join(pd, 'editor-project.json');
if (!fs.existsSync(path.join(pd, 'project.json'))) die('No such project: projects/' + pid);
const info = opsArg === '--info', readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
let ops = [], state = readJ(projFile);
if (!info) { const opsFile = path.resolve(ROOT, opsArg); ops = readJ(opsFile); if (!Array.isArray(ops)) die('The ops file must be a JSON list: [{ "a": 9.2, "b": 12.4, "closer": 0.3 }]');
  const baseFile = opsFile + '.base.json'; if (!fs.existsSync(baseFile)) fs.writeFileSync(baseFile, JSON.stringify(state || {})); state = readJ(baseFile);
  for (const o of ops) if (!isFinite(+o.a) || !isFinite(+o.b) || +o.b <= +o.a) die('Every change needs "a" and "b" in playback seconds, with b after a.'); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => { const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0, '127.0.0.1'); await new Promise((ok) => (server.listening ? ok() : server.once('listening', ok)));   // fork: this computer only; wait until the port is known
const port = server.address().port, own = fs.existsSync(path.join(pd, 'index.html'));
let browser; try { browser = await launchBrowser(); } catch (e) { die(String(e.message || e)); }
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', (e) => console.error('PAGEERROR:', String(e).slice(0, 200)));
await page.goto(`http://127.0.0.1:${port}/${own ? `projects/${pid}/index.html` : 'index.html'}?editor=1&sandbox=camfix&notour=1&project=${pid}`, { waitUntil: 'load', timeout: 0 });
await page.waitForFunction(() => window.ED && window.ED.P && window.speedKeys && window.camKeys, { timeout: 120000 });

const out = await page.evaluate((state, ops, info) => {
  const ED = window.ED, P = ED.P, T = P.THREE, V = T.Vector3, RAD = Math.PI / 180, r2 = (v) => +(+v).toFixed(2);
  if (state && Object.keys(state).length) ED.importObj(state);
  const LEN = window.speedKeys.len(), stOf = (pt) => P.storyOf(pt), cOf = (pt) => P.camTime(stOf(pt));
  const cutsPlay = (Array.isArray(window.CUTS_STORY) ? window.CUTS_STORY.map((s) => P.playOf(s)) : Array.isArray(window.CUTS) ? window.CUTS.slice() : []).filter((x) => x > 0.01 && x < LEN - 0.01).sort((x, y) => x - y);
  const bounds = [0, ...cutsPlay, LEN], shots = bounds.slice(0, -1).map((a, i) => ({ a: r2(a), b: r2(bounds[i + 1]) }));
  const names = Object.keys(P.SUBJ || {}).filter((n) => P.SUBJ[n] && P.subjVis(n).length);
  const subjPos = (name, pt) => { const key = names.find((n) => n.toLowerCase() === String(name).toLowerCase()); return key ? P.subjAt(key, stOf(pt), 0).clone() : null; };
  // where to aim on a subject: four fifths of the way up it (a face, a windscreen), measured from the model itself; 1 m up when it cannot be measured
  const aimUp = (name, pt) => { const key = names.find((n) => n.toLowerCase() === String(name).toLowerCase()), o = key && P.SUBJ[key]; try { if (o && o.isObject3D) { P.placeActors(stOf(pt)); o.updateWorldMatrix(true, true); const bx = new T.Box3().setFromObject(o), h = bx.max.y - bx.min.y, base = P.subjAt(key, stOf(pt), 0).y; if (isFinite(h) && h > 0.05 && h < 30) return Math.max(0.1, bx.min.y + 0.8 * h - base); } } catch (e) {} return 1.0; };
  const ownTarget = (pt) => P.lookTarget(cOf(pt)).tgt.clone();
  const poseAt = (pt) => { const st = stOf(pt); P.placeActors(st); const q = P.poseAt(st); return { pos: q.p.clone(), d: q.d.clone().normalize(), fov: q.fov, roll: q.roll || 0 }; };
  const describe = (pt) => { const q = poseAt(pt), tg = ownTarget(pt); return { t: r2(pt), height: r2(q.pos.y), fov: r2(q.fov), roll: r2(q.roll), toSubject: r2(q.pos.distanceTo(tg)) }; };
  if (info) return { length: r2(LEN), shots: shots.map((s) => ({ ...s, camera: describe((s.a + s.b) / 2) })), subjects: names.map((n) => ({ name: n, seen: P.subjVis(n).map(([x, y]) => [r2(P.playOf(x)), r2(P.playOf(y))]) })), yourKeys: window.camKeys.list().length };

  const up = new V(0, 1, 0), log = []; let keys = window.camKeys.list().map((k) => ({ ...k }));
  for (const o of ops) {
    let a = Math.max(0, +o.a), b = Math.min(LEN, +o.b); const sh = shots.find((s) => (a + b) / 2 >= s.a && (a + b) / 2 <= s.b) || { a: 0, b: LEN };
    a = Math.max(a, sh.a); b = Math.min(b, sh.b); const whole = cutsPlay.length > 0 && (b - a) >= 0.8 * (sh.b - sh.a); if (whole) { a = sh.a; b = sh.b; }
    const A = a + (a > 0 ? 0.03 : 0), B = b - (b < LEN ? 0.04 : 0), c0 = cOf(A), c1 = cOf(B); if (!(c1 > c0)) { log.push({ a: o.a, b: o.b, skipped: 'the camera does not advance in these seconds (a freeze): choose seconds around it' }); continue; }
    const times = new Set([A, B]); for (let t = Math.ceil(A * 2) / 2; t < B; t += 0.5) if (t > A + 0.2 && t < B - 0.2) times.add(+t.toFixed(3));
    const before = describe((A + B) / 2), made = [];
    if (o.lookAt != null && !subjPos(o.lookAt, (A + B) / 2)) { log.push({ a: o.a, b: o.b, skipped: 'no subject called "' + o.lookAt + '". Subjects: ' + names.join(', ') }); continue; }
    if (o.lookAt != null) { const key = names.find((n) => n.toLowerCase() === String(o.lookAt).toLowerCase()), seen = P.subjVis(key).map(([x, y]) => [r2(P.playOf(x)), r2(P.playOf(y))]);
      if (!seen.some(([x, y]) => A >= x - 0.05 && B <= y + 0.05)) { log.push({ a: o.a, b: o.b, skipped: key + ' is only on stage at ' + seen.map((r) => r.join('–')).join(', ') + ' s (playback). Choose seconds inside that.' }); continue; } }
    // "closer" with no lookAt goes toward the subject that is really in the picture: the named subject nearest the middle of the frame at the middle of these seconds
    const mid = (A + B) / 2, qm = poseAt(mid); let near = null;
    if (o.lookAt == null && isFinite(+o.closer) && +o.closer) { let best = 0.95; for (const n of names) { if (!P.subjVis(n).some(([x, y]) => stOf(mid) >= x && stOf(mid) <= y)) continue; const v = subjPos(n, mid).add(new V(0, aimUp(n, mid), 0)).sub(qm.pos), dist = v.length(); if (dist < 0.3 || dist > 80) continue; const off = Math.acos(Math.max(-1, Math.min(1, v.normalize().dot(qm.d)))) / (qm.fov * RAD); if (off < best) { best = off; near = n; } } }
    for (const pt of [...times].sort((x, y) => x - y)) { const q = poseAt(pt), who = o.lookAt != null ? o.lookAt : near, tg = who != null ? subjPos(who, pt).add(new V(0, aimUp(who, pt), 0)) : ownTarget(pt);
      let pos = q.pos.clone(), d = q.d.clone(), fov = q.fov, roll = q.roll;
      if (o.lookAt != null) d = tg.clone().sub(pos).normalize();
      if (isFinite(+o.closer) && +o.closer) { const v0 = tg.clone().sub(pos), L = v0.length(), f = Math.max(-3, Math.min(0.9, +o.closer)), L1 = f > 0 ? Math.max(Math.min(L, 1.1), L * (1 - f)) : L * (1 - f);
        pos = tg.clone().addScaledVector(v0.clone().normalize(), -L1);   // same direction to the subject, new distance: it stays where it was in the frame
        if (o.lookAt != null) d = tg.clone().sub(pos).normalize(); }
      const right = d.clone().cross(up).normalize();
      if (isFinite(+o.dolly)) pos.addScaledVector(d, +o.dolly); if (isFinite(+o.truck)) pos.addScaledVector(right, +o.truck); if (isFinite(+o.rise)) pos.y += +o.rise;
      if (pos.y < 0.15) pos.y = 0.15;
      if (o.lookAt != null && (isFinite(+o.dolly) || isFinite(+o.truck) || isFinite(+o.rise))) d = tg.clone().sub(pos).normalize();
      let yaw = Math.atan2(d.x, d.z), pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
      if (isFinite(+o.pan)) yaw -= +o.pan * RAD; if (isFinite(+o.tilt)) pitch = Math.max(-1.48, Math.min(1.48, pitch + +o.tilt * RAD));
      if (isFinite(+o.roll)) roll += +o.roll;
      if (isFinite(+o.fov)) fov = +o.fov; else if (isFinite(+o.zoom) && +o.zoom > 0) fov = 2 * Math.atan(Math.tan(fov * RAD / 2) / +o.zoom) / RAD;
      fov = Math.max(8, Math.min(140, fov));
      window.EDIT = { pos, yaw, pitch, fov, roll }; const k = P.keyFromEdit(+cOf(pt).toFixed(4)); window.EDIT = null; k.e = 'auto'; made.push(k); }
    const lo = made[0].t, hi = made[made.length - 1].t; keys = keys.filter((k) => k.t < lo - 0.02 || k.t > hi + 0.02).concat(made).sort((x, y) => x.t - y.t); window.camKeys.load(keys);
    const tracked = ((window.trackKeys && window.trackKeys.get()) || []).some((t) => P.playOf(t.a) < B && P.playOf(t.b) > A);
    log.push({ a: r2(a), b: r2(b), wholeShot: whole, keys: made.length, ...(near ? { closerTo: near } : {}), before, after: describe((A + B) / 2), ...(tracked ? { note: 'Subject tracking is on in these seconds and controls the aim, so pan, tilt and lookAt may not show. Position and lens changes do.' } : {}) });
  }
  return { log, project: ED.exportAll()['editor-project.json'] };
}, state, ops, info);

await browser.close(); server.closeAllConnections?.(); server.close();
if (info) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
fs.writeFileSync(projFile, JSON.stringify(out.project, null, 1));
console.log(JSON.stringify({ saved: 'projects/' + pid + '/editor-project.json', yourKeys: (out.project.camera || []).length, changes: out.log }, null, 1));
process.exit(out.log.some((l) => !l.skipped) ? 0 : 1);
