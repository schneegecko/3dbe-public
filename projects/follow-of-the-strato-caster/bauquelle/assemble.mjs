// Builds projects/follow-of-the-strato-caster/index.html from the cleaned machine of the aliens project plus scene-block.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = String.raw`C:\dev\3dbe\projects`;
const src = fs.readFileSync(path.join(root, 'someone-talking-about-aliens', 'index.html'), 'utf8').split('\n');
const block = fs.readFileSync(path.join(here, 'scene-block.js'), 'utf8').replace(/\r\n/g, '\n').trimEnd().split('\n');
const ln = (a, b) => src.slice(a - 1, b);
// 1-221 machine head, 222-233 old time + cuts, 234 old header, 235-533 old scene; 534.. the bake and everything after
let out = [...ln(1, 221), ...block, ...ln(534, src.length)].join('\n');
let n = 0;
const once = (a, b) => { const i = out.indexOf(a); if (i < 0 || out.indexOf(a, i + a.length) >= 0) throw new Error('not exactly once: ' + a.slice(0, 70)); out = out.replace(a, () => b); n++; };
once('<title>', '<title>Dogfight of the Strato Caster (three.js blockout)</title><!--');
out = out.replace(/<title>Dogfight of the Strato Caster \(three\.js blockout\)<\/title><!--[^<]*<\/title>/, '<title>Dogfight of the Strato Caster (three.js blockout)</title>'); n++;
once("const SKY = new THREE.Color('#b98a78');   // dusk haze at the horizon", "const SKY = new THREE.Color('#d5dde3');   // bright desert haze at the horizon");
once('scene.fog = new THREE.Fog(SKY, 120, 1100);', 'scene.fog = new THREE.Fog(SKY, 500, 4200);');
once('new THREE.PerspectiveCamera(78, W / H, 0.05, 1400)', 'new THREE.PerspectiveCamera(78, W / H, 0.1, 7000)');
once("gr.addColorStop(0, '#141c34'); gr.addColorStop(0.28, '#26345c'); gr.addColorStop(0.42, '#5a5b80'); gr.addColorStop(0.475, '#b5807a'); gr.addColorStop(0.5, '#e0a06f'); gr.addColorStop(0.53, '#b98a78'); gr.addColorStop(1, '#5d5048');",
  "gr.addColorStop(0, '#3f78b8'); gr.addColorStop(0.3, '#6fa3d6'); gr.addColorStop(0.45, '#b4cfe4'); gr.addColorStop(0.5, '#d5dde3'); gr.addColorStop(0.53, '#cfd2cf'); gr.addColorStop(1, '#b9b4a8');");
once('new THREE.SphereGeometry(1200, 24, 16)', 'new THREE.SphereGeometry(6000, 24, 16)');
once('const terrain = () => 0;   // flat desert', 'let TERR = null; const terrain = (x, z) => (TERR ? TERR(x, z) : 0);   // set by the world below: salt flat, mountain wall, canyon');
once("'someone-talking-about-aliens';", "'follow-of-the-strato-caster';");
once("const SUBJ = { 'Farmer': farmer, 'Reporter': reporter, 'Cameraman': cameraman, 'Van tech': tech, 'Saucer': saucer, 'News camera': newsCam, 'News van': van };",
  "const SUBJ = { 'Strato Caster': jet, 'Vio': vio, 'Escort drone': dr1, 'Second escort': dr2, 'Overshooting drone': dr3, 'Big drone': big, 'Explosion': fire };");
once('const AIRFOG = new THREE.Fog(SKY, 120, 1100)', 'const AIRFOG = new THREE.Fog(SKY, 500, 4200)');
once('const SAUC = new Set(); for (const o of [saucer, beamG, pool]) o.traverse((q) => SAUC.add(q));', 'const SAUC = new Set(), beamMat = null, poolMat = null;');
{ const A = out.split('\n').filter((l) => !/^\s*crows\.forEach/.test(l) && !/carTo\(pickup/.test(l)).map((l) => {
    if (l.includes("hemi.intensity = 1.0; hemi.color.set('#8193c4')")) return "  domeAir.position.copy(camera.position); domeSea.position.copy(camera.position);   // plain daylight: the lights keep their start values";
    if (l.includes('sun.position.set(f.x - 240, 42, f.z - 80)')) return '  const f = new THREE.Vector3(camera.position.x, 0, camera.position.z); sun.target.position.copy(f); sun.position.set(f.x - 220, 300, f.z + 160); CHARS.update(camera); sun.target.updateMatrixWorld(); return t;   // high desert sun from the south-west';
    return l; }); out = A.join('\n'); }
fs.writeFileSync(path.join(here, 'assembled.html'), out);
fs.writeFileSync(path.join(root, 'follow-of-the-strato-caster', 'index.html'), out);
console.log('replacements', n, 'lines', out.split('\n').length);
// lines that still need a hand edit: print them with numbers
out.split('\n').forEach((l, i) => { if (/crows|pickup|hemi\.intensity|sun\.position\.set|domeSea = new/.test(l)) console.log(i + 1, l.slice(0, 260)); });
