// Lucia's scene ops (fork file, ADR 0013, AK34): what her tools do in the open editor, with the editor's own functions. Moved
// out of lucia-ui.js unchanged in UX round 6 (D44), loaded with it on the first Lucia click. makeOps({ ED, NT, mine }) -> OPS;
// mine(id) marks a note as touched by the op being applied (her undo group).
const r2 = (v) => Math.round(+v * 100) / 100, cl = (x, a, b) => Math.min(b, Math.max(a, x)), clone = (o) => JSON.parse(JSON.stringify(o));

export function makeOps({ ED, NT, mine }) {
  const P = () => ED.P, L = () => ED.lu.LEN(), CK = () => window.camKeys, kPlay = (k) => P().playOf(P().invCam(k.t)), snapF = (pt) => Math.round(pt * ED.lu.FR()) / ED.lu.FR();
  const nearest = (arr, f, at, tol = 0.25) => { let best = null, bd = tol + 1e-9; arr.forEach((x, i) => { const d = Math.abs(f(x) - at); if (d <= bd) { bd = d; best = i; } }); return best; };
  const keysDone = (K) => { CK().load(K.sort((x, y) => x.t - y.t)); ED.commit(); ED.refreshAll(); };
  const cutsSorted = () => ED.lu.cutArr().sort((a, b) => a.t - b.t), cutAt = (at) => { const C = cutsSorted(), i = nearest(C, (c) => P().playOf(c.t), at); if (i == null) throw new Error(`There is no cut near ${r2(at)} s.`); return { C, i }; };
  // her seconds held inside the take (at least 0.1 s long); a span that starts at or after the end is refused
  const span = (a, b) => { const len = L(); if (!(a < len - 0.1)) throw new Error(`The take is only ${r2(len)} s long.`); const x = r2(cl(a, 0, len - 0.1)); return [x, r2(cl(Math.max(b, x + 0.1), x + 0.1, len))]; };
  const noteList = () => NT.list().map(clone), noteOf = (L0, id) => { const n = L0.find((x) => x.id === id); if (!n) throw new Error('There is no note with the id ' + id + '.'); return n; };
  const OPS = {
    scene: async () => { try { if (window.__putNow) await window.__putNow(); } catch (e) {} return sceneNow(); },
    pacing: () => { const r = NT.pacing(); return { n: r.n, avg: r2(r.avg), out: r.out.map((x) => ({ a: r2(x.a), b: r2(x.b), text: x.text })) }; },
    add_note: (a) => { const [na, nb] = span(a.a, a.b); const n = { id: 'lu' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), a: na, b: nb, type: a.lane, text: a.text, done: false, by: 'lucia', mod: Date.now(), created: new Date().toISOString(), ...(a.lane === 'cine' ? { auto: false } : {}) };
      mine(n.id); ED.lu.mark(); NT.setList(NT.list().concat(n)); if (NT.setTab) NT.setTab(a.lane); return { data: { id: n.id } }; },
    edit_note: (a) => { const L0 = noteList(), n = noteOf(L0, a.id); if (a.text != null) n.text = a.text; if (a.a != null || a.b != null) [n.a, n.b] = span(a.a != null ? a.a : n.a, a.b != null ? a.b : n.b); if (a.done != null) n.done = a.done; if (n.type === 'cine') n.auto = false; n.mod = Date.now(); mine(n.id); ED.lu.mark(); NT.setList(L0); },
    delete_note: (a) => { const L0 = noteList(); noteOf(L0, a.id); mine(a.id); ED.lu.mark(); NT.setList(L0.filter((x) => x.id !== a.id)); },
    change_camera: (a) => camChange(a.a, a.b, a, false),
    set_camera_key: (a) => camChange(a.at, a.at, a, true),
    move_camera_key: (a) => { const K = CK().list().map(clone), i = nearest(K, kPlay, a.from); if (i == null) throw new Error(`There is no camera key near ${r2(a.from)} s.`); K[i].t = +P().camTime(P().storyOf(cl(a.to, 0, L()))).toFixed(4); keysDone(K); },
    delete_camera_key: (a) => { const K = CK().list().map(clone), i = nearest(K, kPlay, a.at); if (i == null) throw new Error(`There is no camera key near ${r2(a.at)} s.`); K.splice(i, 1); keysDone(K); },
    add_cut: (a) => { if (!window.cutApi) throw new Error('This scene has no cuts.'); const pt = snapF(a.at), f2 = 2 / ED.lu.FR(); if (pt < f2 || pt > L() - f2) throw new Error('Too close to the start or the end for a cut.');
      if (ED.lu.cutsShown().some((c) => Math.abs(P().playOf(c.t) - pt) < f2)) throw new Error(`There is already a cut at ${r2(pt)} s.`); const t0 = new Set(ED.lu.cutsShown().map((c) => c.t)); ED.lu.addCutHere(P().storyOf(pt));
      const nw = ED.lu.cutsShown().find((c) => !t0.has(c.t)); if (!nw) throw new Error('The cut could not be added there.'); const at = r2(P().playOf(nw.t));   // on a frame, or an old cut brought back nearby, as by hand
      if (at !== r2(a.at)) return { say: `Lucia adds a cut at ${at} s`, data: { at } }; },
    move_cut: (a) => { const { C, i } = cutAt(a.from), f2 = 2 / ED.lu.FR(), lo = i > 0 ? P().playOf(C[i - 1].t) + f2 : f2, hi = i < C.length - 1 ? P().playOf(C[i + 1].t) - f2 : L() - f2, np = cl(snapF(a.to), lo, hi);
      C[i].t = +P().storyOf(np).toFixed(4); ED.lu.setCuts(true); if (Math.abs(np - a.to) > 0.05) return { say: `Lucia moves the cut at ${r2(a.from)} s to ${r2(np)} s (as far as the next cut allows)` }; },
    delete_cut: (a) => { const { i } = cutAt(a.at); ED.lu.delCut(i); },
    set_speed: (a0) => { const [sa, sb] = span(a0.a, a0.b), a = { ...a0, a: sa, b: sb }, bl = window.speedKeys.get().blocks; for (let i = bl.length - 1; i >= 0; i--) if (bl[i].t < a.b && bl[i].t + bl[i].dur > a.a) bl.splice(i, 1);
      if (+a.speed === 1) return void ED.lu.setSpeed(); const dur = a.b - a.a, ramp = r2(Math.min(0.4, dur / 4)); ED.addBlock({ t: a.a, dur: r2(dur), speed: a.speed, in: ramp, out: ramp, ei: 'inout', eo: 'inout' }); },
  };
  const subjects = () => { const S = P().SUBJ || {}; return Object.keys(S).filter((n) => S[n] && P().subjVis(n).length); };
  function sceneNow() { const p = P(), len = L(), notes = { camera: [], prompt: [], cine: [] };
    const desc = (pt) => { try { const st = p.storyOf(pt); p.placeActors(st); const q = p.poseAt(st), tg = p.lookTarget(p.camTime(st)).tgt; return { height: r2(q.p.y), fov: r2(q.fov), roll: r2(q.roll || 0), toSubject: r2(q.p.distanceTo(tg)) }; } catch (e) { return null; } };
    const shots = ED.lu.shots().map((s) => ({ ...s, camera: desc((s.a + s.b) / 2) })); try { p.placeActors(p.storyOf(ED.S.pt)); } catch (e) {}
    for (const n of NT.list()) (notes[n.type] || notes.camera).push({ id: n.id, a: n.a, b: n.b, text: String(n.text || '').slice(0, 500), ...(n.done ? { done: true } : {}), ...(n.global ? { global: true } : {}) });
    return { length: r2(len), playhead: r2(ED.S.pt), shots, cuts: ED.lu.cutsShown().map((c) => r2(p.playOf(c.t))).filter((x) => x > 0 && x < len), cameraKeys: CK().list().map((k) => ({ at: r2(kPlay(k)) })),
      speed: window.speedKeys.get().blocks.map((b) => ({ a: r2(b.t), b: r2(b.t + b.dur), speed: b.speed, ...(b.builtin ? { builtin: true } : {}) })),
      subjects: subjects().map((n) => ({ name: n, seen: p.subjVis(n).map(([x, y]) => [r2(p.playOf(x)), r2(p.playOf(y))]) })), notes }; }
  // the camera vocabulary of tools/camfix.mjs, applied live: keys at the moment (single) or over the seconds, eased in and out
  function camChange(a0, b0, o, single) {
    const p = P(), T = p.THREE, V = T.Vector3, RAD = Math.PI / 180, len = L(), stOf = (pt) => p.storyOf(pt), cOf = (pt) => p.camTime(stOf(pt)), names = subjects(), up = new V(0, 1, 0);
    const keyOf = (name) => names.find((n) => n.toLowerCase() === String(name).toLowerCase()), subjPos = (name, pt) => p.subjAt(keyOf(name), stOf(pt), 0).clone();
    const aimUp = (name, pt) => { const k = keyOf(name), ob = k && p.SUBJ[k]; try { if (ob && ob.isObject3D) { p.placeActors(stOf(pt)); ob.updateWorldMatrix(true, true); const bx = new T.Box3().setFromObject(ob), h = bx.max.y - bx.min.y, base = p.subjAt(k, stOf(pt), 0).y; if (isFinite(h) && h > 0.05 && h < 30) return Math.max(0.1, bx.min.y + 0.8 * h - base); } } catch (e) {} return 1.0; };
    const poseAt = (pt) => { const st = stOf(pt); p.placeActors(st); const q = p.poseAt(st); return { pos: q.p.clone(), d: q.d.clone().normalize(), fov: q.fov, roll: q.roll || 0 }; };
    if (o.lookAt != null && !keyOf(o.lookAt)) throw new Error('There is no subject called "' + o.lookAt + '". Subjects: ' + (names.join(', ') || 'none') + '.');
    let a = cl(a0, 0, len), b = cl(b0, 0, len), times, whole = false;
    if (single) times = [a];
    else { const cuts = ED.lu.cutsShown().map((c) => p.playOf(c.t)).filter((x) => x > 0.01 && x < len - 0.01).sort((x, y) => x - y), bd = [0, ...cuts, len], sh = bd.slice(0, -1).map((x, i) => ({ a: x, b: bd[i + 1] })).find((s) => (a + b) / 2 >= s.a && (a + b) / 2 <= s.b) || { a: 0, b: len };
      a = Math.max(a, sh.a); b = Math.min(b, sh.b); whole = cuts.length > 0 && b - a >= 0.8 * (sh.b - sh.a); if (whole) { a = sh.a; b = sh.b; }
      const A = a + (a > 0 ? 0.03 : 0), B = b - (b < len ? 0.04 : 0); if (!(cOf(B) > cOf(A))) throw new Error('The camera does not move forward in these seconds (a freeze): choose seconds around it.');
      const s = new Set([A, B]); for (let t = Math.ceil(A * 2) / 2; t < B; t += 0.5) if (t > A + 0.2 && t < B - 0.2) s.add(+t.toFixed(3)); times = [...s].sort((x, y) => x - y); }
    const mid = (times[0] + times[times.length - 1]) / 2;
    if (o.lookAt != null) { const k = keyOf(o.lookAt), seen = p.subjVis(k).map(([x, y]) => [p.playOf(x), p.playOf(y)]); if (!seen.some(([x, y]) => times[0] >= x - 0.05 && times[times.length - 1] <= y + 0.05)) throw new Error(k + ' is on stage only at ' + seen.map(([x, y]) => r2(x) + '–' + r2(y)).join(', ') + ' s.'); }
    let near = null; if (o.lookAt == null && o.closer) { const qm = poseAt(mid); let best = 0.95; for (const n of names) { if (!p.subjVis(n).some(([x, y]) => stOf(mid) >= x && stOf(mid) <= y)) continue; const v = subjPos(n, mid).add(new V(0, aimUp(n, mid), 0)).sub(qm.pos), dist = v.length(); if (dist < 0.3 || dist > 80) continue; const off = Math.acos(cl(v.normalize().dot(qm.d), -1, 1)) / (qm.fov * RAD); if (off < best) { best = off; near = n; } } }
    const made = [];
    for (const pt of times) { const q = poseAt(pt), who = o.lookAt != null ? o.lookAt : near, tg = who != null ? subjPos(who, pt).add(new V(0, aimUp(who, pt), 0)) : p.lookTarget(cOf(pt)).tgt.clone();
      let pos = q.pos.clone(), d = q.d.clone(), fov = q.fov, roll = q.roll;
      if (o.lookAt != null) d = tg.clone().sub(pos).normalize();
      if (o.closer) { const v0 = tg.clone().sub(pos), Ln = v0.length(), f = cl(o.closer, -3, 0.9), L1 = f > 0 ? Math.max(Math.min(Ln, 1.1), Ln * (1 - f)) : Ln * (1 - f); pos = tg.clone().addScaledVector(v0.clone().normalize(), -L1); if (o.lookAt != null) d = tg.clone().sub(pos).normalize(); }
      const right = d.clone().cross(up).normalize(); if (o.dolly) pos.addScaledVector(d, o.dolly); if (o.truck) pos.addScaledVector(right, o.truck); if (o.rise) pos.y += o.rise; if (pos.y < 0.15) pos.y = 0.15;
      if (o.lookAt != null && (o.dolly || o.truck || o.rise)) d = tg.clone().sub(pos).normalize();
      let yaw = Math.atan2(d.x, d.z), pitch = Math.asin(cl(d.y, -1, 1)); if (o.pan) yaw -= o.pan * RAD; if (o.tilt) pitch = cl(pitch + o.tilt * RAD, -1.48, 1.48); if (o.roll) roll += o.roll;
      if (o.fov) fov = o.fov; else if (o.zoom > 0) fov = 2 * Math.atan(Math.tan(fov * RAD / 2) / o.zoom) / RAD; fov = cl(fov, 8, 140);
      window.EDIT = { pos, yaw, pitch, fov, roll }; const k = p.keyFromEdit(+cOf(pt).toFixed(4)); window.EDIT = null; k.e = 'auto'; made.push(k); }
    const lo = made[0].t, hi = made[made.length - 1].t, gap = single ? 0.05 : 0.02; keysDone(CK().list().map(clone).filter((k) => k.t < lo - gap || k.t > hi + gap).concat(made));
    try { p.placeActors(stOf(ED.S.pt)); } catch (e) {}
    return { data: { keys: made.length, ...(whole ? { wholeShot: true } : {}), ...(near ? { closerTo: near } : {}) } }; }
  return OPS;
}
