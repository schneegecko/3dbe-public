// ============================================================ TIME. Story time = playback time except two slow-motion windows (playback seconds, depth):
// the drone that overshoots past the lens, and the explosion of the big drone. S(pt) = the story second for a playback second.
const SLOWS = [[13.5, 15.1, 0.62], [22.9, 26.7, 0.68]];
const rhoP = (pt) => { let r = 1; for (const [a, b, k] of SLOWS) r *= 1 - k * win(pt, a, b, 0.35); return r; };
const PST = [0]; for (let i = 1; i <= 30 * 480; i++) PST.push(PST[i - 1] + rhoP((i - 0.5) / 480) / 480);
const S = (pt) => { const f = cl(pt * 480, 0, PST.length - 1), i = Math.min(Math.floor(f), PST.length - 2); return PST[i] + (PST[i + 1] - PST[i]) * (f - i); };
const PofS = (st) => { let lo = 0, hi = PST.length - 1; if (st <= 0) return 0; if (st >= PST[hi]) return 30; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PST[m] <= st) lo = m; else hi = m; } return (lo + (st - PST[lo]) / Math.max(1e-9, PST[hi] - PST[lo])) / 480; };
const STORY_END = S(30);
const CUT_S = [];   // one take, no cuts
// key story times: the overshoot, the pull-up and the dive back down, the shot, the explosion
const T_MISS = S(14.3), T_BOOM = S(23.3), T_UP = 18.3, T_DN = 21.3, T_SHOT = T_BOOM - 0.5;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);

// ============================================================ THE TRACK. L(u) = where the jet is at story second u (about 105 m/s, heading -z): low over the salt flat,
// a slalom between four rock spires, through a canyon in the mountain wall, out over the far basin. [u, x, altitude, z]
const LK = timedSpline([[-2, 0, 14, 610], [0, 0, 12, 400], [2, 0, 8, 190], [4, 0, 6, -20], [6, 18, 7, -230], [7.5, 40, 9, -385], [9.2, -45, 12, -545], [11, 50, 11, -710], [12.6, -10, 14, -870],
  [13.9, -5, 18, -1005], [14.8, 0, 24, -1100], [16.0, -60, 32, -1210], [17.2, -75, 36, -1335], [18.3, -10, 40, -1435], [19.2, 20, 46, -1525], [20.5, 10, 55, -1660], [22, 0, 60, -1818],
  [24, 0, 62, -2028], [27.5, 0, 64, -2395], [30, 0, 66, -2658], [32, 0, 66, -2868]]);
const L = (u) => { const a = LK(u); return V3(a[0], a[1], a[2]); };
// the track's own frame at u: f = level heading, r = level right
function trackFrame(u) { const a = L(u - 0.06), b = L(u + 0.06), f = V3(b.x - a.x, 0, b.z - a.z).normalize(); return { p: L(u), f, r: V3(-f.z, 0, f.x) }; }
const turnRight = (u) => { const a = trackFrame(u - 0.18), b = trackFrame(u + 0.18); return b.f.clone().sub(a.f).dot(trackFrame(u).r) / 0.36; };   // rad/s, + = turning right

// ============================================================ THE WORLD: a dry salt flat, a mountain wall with one canyon cut along the track, a second basin behind it
const CXT = []; for (let u = 14.2; u <= 19.8; u += 0.04) { const p = L(u); CXT.push([p.z, p.x]); }   // canyon centre line: z -> x (z falls along the table)
const cxz = (z) => { if (z >= CXT[0][0]) return CXT[0][1]; const n = CXT.length; if (z <= CXT[n - 1][0]) return CXT[n - 1][1]; let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CXT[m][0] >= z) lo = m; else hi = m; }
  return lerp(CXT[lo][1], CXT[hi][1], (CXT[lo][0] - z) / Math.max(1e-6, CXT[lo][0] - CXT[hi][0])); };
TERR = (x, z) => { const range = smooth(-1080, -1200, z) * (1 - smooth(-1380, -1480, z)); if (range <= 0) return 0; const d = Math.abs(x - cxz(z)); return range * smooth(38, 170, d) * (150 + 210 * fbm(x / 260 + 7, z / 260 + 3)); };
{ const NX = 190, NZ = 262, X0 = -1520, X1 = 1520, Z0 = 900, Z1 = -3300, pos = new Float32Array((NX + 1) * (NZ + 1) * 3), col = new Float32Array((NX + 1) * (NZ + 1) * 3), idx = [];
  const salt = new THREE.Color('#d8d5ca'), rock = new THREE.Color('#9d968a'), c = new THREE.Color();
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = lerp(X0, X1, i / NX), z = lerp(Z0, Z1, j / NZ), y = terrain(x, z), k = (j * (NX + 1) + i) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    c.copy(salt).lerp(rock, cl(y / 30)).multiplyScalar(0.92 + 0.16 * noise2(x / 40, z / 40)); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, d = a + NX + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })); ground.receiveShadow = true; ground.name = 'ground'; scene.add(ground);
  // rays (the editor's autofocus, picking) meet the ground through the height function, not through its 100,000 triangles: a march along the ray, then a bisection
  ground.raycast = function (rc, hits) { const o = rc.ray.origin, d = rc.ray.direction, far = Math.min(rc.far, 6500), hgt = (t) => o.y + d.y * t - terrain(o.x + d.x * t, o.z + d.z * t);
    let a = Math.max(rc.near, 0), ha = hgt(a); if (ha < 0) return; let st = 2;
    while (a < far) { const b = Math.min(far, a + st), hb = hgt(b); if (hb < 0) { let lo = a, hi = b; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (hgt(m) < 0) hi = m; else lo = m; }
        hits.push({ distance: hi, point: rc.ray.at(hi, new THREE.Vector3()), object: this }); return; } a = b; ha = hb; st = Math.min(40, st * 1.08); } }; }
// rock spires on the salt flat: the jet jinks round the four near the track, the rest stand far off for scale
const ROCKM = clay('#8f887b');
const SPIRES = [[-20, -385, 13, 92], [30, -545, 12, 78], [-25, -710, 14, 104], [45, -870, 12, 84], [-260, -120, 22, 120], [310, -420, 26, 150], [-380, -650, 30, 170], [240, -960, 20, 110], [-200, 240, 18, 90], [420, 130, 24, 130], [-330, -2100, 26, 140], [360, -2500, 30, 160]];
for (const [x, z, r, h] of SPIRES) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r, h, 7), ROCKM); m.castShadow = m.receiveShadow = true; put(m, x, h / 2 - 1, z); const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.5, h * 0.22, 6), ROCKM); cap.castShadow = true; put(cap, x + r * 0.15, h * 1.08, z); }
// small dark stones on the salt: they are what makes the speed readable in the low flight
{ const N = 1400, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), clay('#857f72'), N), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < N; i++) { const far = i > 1000, z = far ? rr(-1560, -2900) : rr(560, -1070), x = cxz(z) * 0 + rr(-240, 240) + (far ? 0 : LK(cl((400 - z) / 105, 0, 14))[0]), s = rr(0.35, 1.5); e.set(rr(-0.3, 0.3), rr(0, 6.28), rr(-0.3, 0.3)); q.setFromEuler(e);
    m4.compose(V3(x, s * 0.2, z), q, V3(s * rr(0.8, 2.2), s * 0.6, s * rr(0.8, 2.2))); im.setMatrixAt(i, m4); } im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; im.raycast = () => {}; scene.add(im); }   // the stones are not a focus target

// ============================================================ THE CAST (stand-ins in true size and their own colours; the world stays clay)
// the Strato Caster 2: flat delta jet, 32 m long, 17 m span, two canted fins, a glass canopy. Local +z = nose, +y = up, origin = the middle of the hull.
const JETM = clay('#4aa3df', 0.6), GLASSM = new THREE.MeshStandardMaterial({ color: '#bfe3f5', roughness: 0.2, transparent: true, opacity: 0.3, depthWrite: false }), GLOWM = new THREE.MeshBasicMaterial({ color: '#ff8a2a' });
const jet = new THREE.Group(); scene.add(jet);
put(box(2.2, 1.0, 6, JETM), 0, 0, 13, jet); put(box(4.0, 1.4, 8, JETM), 0, -0.1, 6, jet); put(box(6.0, 2.0, 18, JETM), 0, 0, -7, jet);
put(box(11, 0.7, 6, JETM), 0, -0.1, -1, jet); put(box(17, 0.8, 10, JETM), 0, 0, -9, jet);
for (const s of [1, -1]) { const f = box(0.3, 3.6, 7, JETM); f.rotation.z = -s * 0.6; put(f, s * 3.3, 2.3, -11, jet); }
put(box(1.9, 1.05, 4.4, GLASSM), 0, 1.1, 5.3, jet).castShadow = false;
put(box(3.2, 0.9, 0.5, GLOWM), 0, 0, -16.2, jet);
// Vio, the pilot: a red pill under the canopy (white helmet). A top-level object, glued to the cockpit every frame.
const vio = new THREE.Group(); scene.add(vio); part(vio, 'cap', '#ff2d20', 0.3, 0.26, 0.3, 0, -0.1, 0); part(vio, 'sph', '#f4f4f2', 0.24, 0.24, 0.24, 0, 0.5, 0);
// enemy drones: matte black with a red eye. Front = local +z. Three small ones (7 m span) and the big one (26 m span, 22 m long).
const BLK = clay('#17181b', 0.7), EYE = new THREE.MeshBasicMaterial({ color: '#ff1e1e' });
function mkDrone(k) { const g = new THREE.Group(); put(box(1.6 * k, 0.9 * k, 4.6 * k, BLK), 0, 0, 0, g); put(box(7 * k, 0.28 * k, 2.2 * k, BLK), 0, 0, -0.6 * k, g); put(box(2.6 * k, 0.22 * k, 1.2 * k, BLK), 0, 0.5 * k, -2.2 * k, g);
  const e = new THREE.Mesh(new THREE.SphereGeometry(0.42 * k, 12, 8), EYE); put(e, 0, 0.05 * k, 2.35 * k, g); scene.add(g); return g; }
const dr1 = mkDrone(1), dr2 = mkDrone(1), dr3 = mkDrone(1);
const big = new THREE.Group(); scene.add(big);
put(box(5, 3.2, 22, BLK), 0, 0, 0, big); put(box(26, 0.9, 9, BLK), 0, 0.2, -2, big); put(box(12, 0.7, 5, BLK), 0, 0.2, 6, big);
for (const s of [1, -1]) { put(box(2.4, 2.4, 9, BLK), s * 7.5, -0.9, -3, big); put(box(1.8, 1.8, 0.4, GLOWM), s * 7.5, -0.9, -7.7, big); const f = box(0.4, 4.2, 6, BLK); f.rotation.z = -s * 0.5; put(f, s * 2.8, 3, -8, big); }
put(box(3.6, 0.7, 0.5, EYE), 0, 0.4, 11.1, big);
// the explosion: a fireball that grows where the big drone was, dark smoke on its skin, black wreckage on real ballistic arcs
const fire = new THREE.Group(); scene.add(fire); fire.visible = false;
const fireCore = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: '#ff7a1a' })); fire.add(fireCore);
const fireHot = [0, 1, 2, 3, 4, 5].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffd24a' })); fire.add(m); return m; });
const SMOKEM = clay('#4a4846', 1), smoke = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), SMOKEM); fire.add(m); return m; });
const DIRS = []; for (let i = 0; i < 24; i++) { const a = rr(0, 6.283), y = rr(-0.5, 0.95), h = Math.sqrt(1 - y * y); DIRS.push(V3(Math.cos(a) * h, y, Math.sin(a) * h)); }
const debris = []; for (let i = 0; i < 16; i++) { const m = box(rr(1.2, 4.5), rr(0.4, 1.4), rr(1.5, 6), BLK); scene.add(m); m.visible = false; debris.push({ m, v: rr(35, 95), sp: V3(rr(-4, 4), rr(-4, 4), rr(-4, 4)) }); }
// two red bolts from the jet's nose
const bolts = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 16), EYE); scene.add(m); m.visible = false; return m; });
// the dust the low flight tears off the salt
const DUSTM = clay('#e6e2d6', 1), dust = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), DUSTM); scene.add(m); dust.push(m); }
const SET = [jet, vio, dr1, dr2, dr3, big, fire, ...debris.map((d) => d.m), ...bolts], BGM = [];

// ============================================================ STAGING. Every actor is one pure function of story time t.
const HUMP = 112, LAG = 2.5, D_BIG = 1.5;
const loopS = (t) => cl((t - T_UP) / (T_DN - T_UP));
const uJet = (t) => t - LAG * smoothstep(loopS(t));                                       // the pull-up costs her 2.5 s of ground: she comes down behind the big drone
const jetP = (t) => { const p = L(uJet(t)), s = loopS(t); p.y += HUMP * Math.sin(Math.PI * s) ** 2; return p; };
function jetBasis(t) { const fr = trackFrame(uJet(t)), b = cl(turnRight(uJet(t)) * 1.5, -1.1, 1.1), f = jetP(t + 0.02).sub(jetP(t - 0.02)).normalize();
  const r = fr.r.clone().multiplyScalar(Math.cos(b)).addScaledVector(UP, -Math.sin(b)); r.addScaledVector(f, -r.dot(f)).normalize(); const up = r.clone().cross(f).normalize(); return { f, r, up }; }
const canopyP = (t) => { const B = jetBasis(t); return jetP(t).addScaledVector(B.f, 5.3).addScaledVector(B.up, 1.0); };
const off = (u, right, up) => { const fr = trackFrame(u); return fr.p.addScaledVector(fr.r, right).addScaledVector(UP, up); };
const arrive = (t, t0, d) => 1 - smoothstep((t - t0) / d);                                  // 1 -> 0: how far a drone still is from its place in the formation
const narrow = (u) => 1 - 0.62 * smooth(14.2, 15.0, u) * (1 - smooth(19.0, 19.8, u));       // the formation closes up inside the canyon
const scatter = (t) => smoothstep((t - T_BOOM) / 2.2);                                      // after the blast the two escorts break away
const dr1P = (t) => { const u = t - 0.75 - 1.1 * arrive(t, 4.0, 3.2), k = scatter(t); return off(u, -22 * narrow(u) - 160 * k, 6 + 150 * arrive(t, 4.0, 3.2) + 120 * k); };
const dr2P = (t) => { const u = t - 0.95 - 1.3 * arrive(t, 4.6, 3.4), k = scatter(t); return off(u, 24 * narrow(u) + 170 * k, 3 + 170 * arrive(t, 4.6, 3.4) + 90 * k); };
// the third drone closes in on her right side, runs out of patience, overshoots right past the lens and pulls up and away before the mountain wall
const dr3P = (t) => { const u = t - 0.9 - 1.4 * arrive(t, 5.2, 3.6) + 1.25 * smoothstep((t - (T_MISS - 1.55)) / 3.4), away = smoothstep((t - (T_MISS + 0.5)) / 2.6); return off(u, 16 + 130 * away, 6.5 + 190 * arrive(t, 5.2, 3.6) + 260 * away); };
const bigP = (t) => off(t - D_BIG - 1.4 * arrive(t, 5.0, 4.5), 0, 8 + 260 * arrive(t, 5.0, 4.5));
const E0 = bigP(T_BOOM), EV = bigP(T_BOOM + 0.02).sub(bigP(T_BOOM - 0.02)).multiplyScalar(25);   // where it blows up, and its velocity then
const fireR = (tau) => 10 + 50 * (1 - Math.exp(-2.4 * Math.max(0, tau)));
const fireP = (t) => (t < T_BOOM ? bigP(t) : E0.clone().addScaledVector(EV, (1 - Math.exp(-2 * (t - T_BOOM))) / 2));
function setBasis(o, p, B) { o.position.copy(p); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(B.up.clone().cross(B.f), B.up, B.f)); }
function placeActors(t) {
  const B = jetBasis(t), jp = jetP(t); setBasis(jet, jp, B); setBasis(vio, jp.clone().addScaledVector(B.f, 5.2).addScaledVector(B.up, 0.95), B);
  for (const [o, P] of [[dr1, dr1P], [dr2, dr2P], [dr3, dr3P]]) { const p = P(t), q = P(t + 0.04); faceTo(o, p, q); o.rotateZ(cl((P(t + 0.3).x - 2 * q.x + p.x) * 0.02, -0.8, 0.8)); o.visible = true; }
  { const p = bigP(t); faceTo(big, p, bigP(t + 0.04)); big.visible = t < T_BOOM; }
  const tau = t - T_BOOM; fire.visible = tau >= 0;
  if (tau >= 0) { const R = fireR(tau), c = fireP(t); fire.position.copy(c); fireCore.scale.setScalar(R);
    fireHot.forEach((m, i) => { const d = DIRS[i]; m.position.copy(d).multiplyScalar(R * 0.55); m.scale.setScalar(R * (0.62 - 0.18 * cl(tau / 2.5))); });
    smoke.forEach((m, i) => { const d = DIRS[6 + i], g = smoothstep((tau - 0.25) / 1.6); m.position.copy(d).multiplyScalar(R * (0.72 + 0.25 * g)); m.position.y += 14 * g * tau; m.scale.setScalar(R * (0.12 + 0.2 * g)); m.visible = tau > 0.2; }); }
  debris.forEach((d, i) => { d.m.visible = tau >= 0; if (tau >= 0) { const v = EV.clone().multiplyScalar(0.55).addScaledVector(DIRS[8 + i], d.v), p = ballis(E0, v, tau); p.y = Math.max(p.y, gy(p.x, p.z) + 0.4); d.m.position.copy(p); d.m.rotation.set(d.sp.x * tau, d.sp.y * tau, d.sp.z * tau); } });
  bolts.forEach((m, i) => { const s = (t - T_SHOT - i * 0.1) / 0.4; m.visible = s > 0 && s < 1 && t < T_BOOM + 0.05; if (m.visible) { const a = jp.clone().addScaledVector(B.f, 18).addScaledVector(B.r, i ? 1.6 : -1.6), b = bigP(Math.min(t, T_BOOM)); faceTo(m, a.lerp(b, s), b); } });
  dust.forEach((m, i) => { const age = 0.1 + i * 0.1, p = jetP(t - age), low = 1 - smooth(14, 26, p.y), s = (1.6 + 7 * age) * low; m.visible = s > 0.2; m.position.set(p.x + 3 * Math.sin(i * 2.4), gy(p.x, p.z) + s * 0.35, p.z); m.scale.set(s, s * 0.7, s); });
}

// ============================================================ THE CAMERA: one continuous take. It rides the same track as the jet: `uc` = where it is along the track (story seconds), then metres to the
// right of the track and above the track's altitude. [story time, uc, right, up, lens (vertical degrees)]
const B0 = T_BOOM, U0 = T_UP;
const CAMK = timedSpline([[-1, -0.895, 2.6, 2.0, 40], [0, 0.105, 2.6, 2.0, 40], [1.8, 1.91, 2.8, 2.1, 40], [3.2, 3.5, 14, 5, 60], [4.8, 4.9, 26, 3.5, 70], [6.9, 7.15, -10, 1.6, 60], [8.3, 8.54, -9, 1.5, 58],
  [9.6, 9.55, -17, 3, 66], [10.8, 10.44, -3, 6, 74], [12.6, 12.27, 4, 5, 74], [13.5, 13.14, 13, 4, 66], [14.4, 14.04, 13, 4, 66], [15.0, 14.72, 2, 3, 72], [17.2, 16.98, -1.5, 2.5, 74],
  // the pull-up: the lens swings out to the right and up, side-on to her arc, while the big drone runs through underneath; then back in behind her
  [U0, U0 - 0.36, 3, 3, 72], [U0 + 0.8, U0 + 0.02, 40, 17, 66], [U0 + 1.5, U0 + 0.25, 92, 46, 58], [U0 + 2.0, U0 + 0.2, 85, 40, 56], [U0 + 2.6, U0 + 0.05, 55, 22, 52], [U0 + 3.2, U0 + 0.05, 22, 8, 44], [B0, B0 - 3.0, 8, 4, 36],
  // the explosion in slow motion: a wide arc round the fireball to a place ahead of it, looking back; she bursts out toward the lens, then the lens rides ahead of her, rising
  [B0 + 0.6, B0 - 1.3, 125, 30, 50], [B0 + 1.15, B0 - 0.1, 105, 20, 50], [B0 + 1.65, B0 + 0.45, 40, 9, 46], [B0 + 2.3, B0 + 0.55, 14, 6, 44], [B0 + 3.15, B0 + 1.1, 18, 11, 50], [B0 + 4.0, B0 + 1.95, 30, 28, 60], [B0 + 5.0, B0 + 2.95, 38, 38, 62]]);
// what the lens holds: [story time, point(t)], blended from one to the next
const ahead = (d) => (t) => jetP(t).addScaledVector(jetBasis(t).f, d);
const mix = (A, Bf, k) => (t) => A(t).lerp(Bf(t), k);
const escorts = (t) => dr1P(t).lerp(dr2P(t), 0.5);
const AIM = [[0, canopyP], [2.0, canopyP], [3.3, jetP], [5.6, jetP], [7.1, mix(jetP, escorts, 0.4)], [8.5, mix(jetP, escorts, 0.4)], [9.7, jetP], [10.9, ahead(25)], [12.5, ahead(25)],
  [13.4, mix(jetP, dr3P, 0.3)], [14.5, mix(jetP, dr3P, 0.3)], [15.1, ahead(15)], [U0 - 0.3, ahead(15)], [U0 + 0.9, jetP], [U0 + 1.4, mix(jetP, bigP, 0.4)], [U0 + 2.1, mix(jetP, bigP, 0.4)], [U0 + 2.9, jetP], [U0 + 3.3, mix(jetP, bigP, 0.55)], [B0 - 0.15, mix(jetP, bigP, 0.7)], [B0 + 0.3, fireP], [B0 + 1.6, fireP], [B0 + 2.3, jetP], [99, jetP]];
function aimAt(t) { if (t <= AIM[0][0]) return AIM[0][1](t); for (let i = 0; i < AIM.length - 1; i++) if (t <= AIM[i + 1][0]) return AIM[i][1](t).lerp(AIM[i + 1][1](t), smoothstep((t - AIM[i][0]) / (AIM[i + 1][0] - AIM[i][0]))); return jetP(t); }
function shot1(t) { const k = CAMK(t), p = off(k[0], k[1], k[2]); return { p, tgt: aimAt(t), fov: k[3], roll: 0 }; }
const SHOTS = [{ a: 0, b: STORY_END, f: shot1, sg: 0.2 }];
const shotOf = () => SHOTS[0];
// ============================================================ THE BEATS (story seconds; the scenes list in the editor)
const SCN = [
  { name: 'Vio in the cockpit, low over the salt flat', wa: 0, wb: 2.6, subj: 'Vio' },
  { name: 'Reveal: the Strato Caster skims the salt, dust behind her', wa: 2.6, wb: 5.6, subj: 'Strato Caster' },
  { name: 'Black drones dive in behind her', wa: 5.6, wb: 9.0, subj: 'Escort drone' },
  { name: 'Slalom between the rock spires', wa: 9.0, wb: 12.9, subj: 'Strato Caster' },
  { name: 'A drone overshoots right past the lens (slow motion)', wa: 12.9, wb: 14.7, subj: 'Overshooting drone' },
  { name: 'Through the canyon', wa: 14.7, wb: T_UP, subj: 'Strato Caster' },
  { name: 'She pulls up and over; the big drone thunders past below', wa: T_UP, wb: T_DN, subj: 'Strato Caster' },
  { name: 'On its tail: she fires', wa: T_DN, wb: T_BOOM, subj: 'Big drone' },
  { name: 'The big drone explodes (slow motion)', wa: T_BOOM, wb: T_BOOM + 1.6, subj: 'Explosion' },
  { name: 'She bursts out of the fireball; the lens pulls back wide', wa: T_BOOM + 1.6, wb: STORY_END, subj: 'Strato Caster' }];
SCN.forEach((q, k) => { q.k = k; q.t0 = q.wa; });
const SH = SCN.map((q) => ({ d: q.wb - q.wa, name: q.name, run: () => ({ show: [] }) }));
// what the lens aims at, story time t: the take's aim point
function lookTarget(t) { const c = shot1(t); return { tgt: c.tgt, fov: c.fov }; }
