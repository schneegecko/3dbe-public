// fork (D144): the 3DBE logo, 23.11.2026. Two orbs merged like the Mastercard mark: Vio's portrait (brand/vio-logo.png) on the
// left, the 3DBE orb on the right, the overlap is the third colour (orange) with a keyframe star. The 3DBE orb is drawn in the
// style of Vio's "Steel & Stardust" mission patch: navy field, cream thread ring, steel rim, orange four-point stars; the
// camera rides on the orbit (the camera path), the big orange star is a keyframe. The tab icon is Vio's portrait alone.
// node tools\logo-orb.mjs  -> brand/3dbe-orb.svg, brand/3dbe-orbs.svg, brand/3dbe-orbs-96.png, brand/favicon-16/32.png, brand/logo/*
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), BRAND = path.join(ROOT, 'brand'), OUT = path.join(BRAND, 'logo');
fs.mkdirSync(OUT, { recursive: true });
const VIO = 'data:image/png;base64,' + fs.readFileSync(path.join(BRAND, 'vio-logo.png')).toString('base64');

// patch palette (Steel & Stardust v017/v018)
const NAVY0 = '#070b16', NAVY1 = '#1b2c55', CREAM = '#ece4d2', STEEL = '#9a9894', ORANGE = '#f08a24';
const star = (x, y, r, c = CREAM) => `<path d="M${x} ${y - r}Q${x + r * .16} ${y - r * .16} ${x + r} ${y}Q${x + r * .16} ${y + r * .16} ${x} ${y + r}Q${x - r * .16} ${y + r * .16} ${x - r} ${y}Q${x - r * .16} ${y - r * .16} ${x} ${y - r}Z" fill="${c}"/>`;
/** the 3DBE orb centred on 0,0, radius 120; id keeps the gradient ids apart when two orbs share a page */
export function orb(id) {
  return `<defs>
  <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NAVY0}"/><stop offset="1" stop-color="${NAVY1}"/></linearGradient>
  <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#c9c6bf"/><stop offset="1" stop-color="#6f6d69"/></linearGradient>
  <clipPath id="${id}c"><circle r="104"/></clipPath></defs>
  <circle r="120" fill="${STEEL}"/><circle r="117" fill="none" stroke="#5c5a57" stroke-width="2" stroke-dasharray="2 3"/>
  <circle r="110" fill="url(#${id}f)"/><circle r="104" fill="none" stroke="${CREAM}" stroke-width="4"/>
  <g clip-path="url(#${id}c)">
    <ellipse cy="118" rx="150" ry="40" fill="#2a3450" stroke="${CREAM}" stroke-width="3.5"/>
    ${star(-58, -52, 7)}${star(-30, -70, 5)}${star(46, -64, 6)}${star(66, -36, 5)}${star(-70, -18, 5)}${star(20, -84, 5, ORANGE)}
  </g>
  <ellipse cy="8" rx="86" ry="30" transform="rotate(-18)" fill="none" stroke="${CREAM}" stroke-width="5"/>
  <g transform="translate(-6 22)">
    <rect x="-34" y="-20" width="44" height="40" rx="7" fill="url(#${id}s)" stroke="${NAVY0}" stroke-width="3"/>
    <rect x="-27" y="-30" width="16" height="11" rx="3" fill="url(#${id}s)" stroke="${NAVY0}" stroke-width="3"/>
    <path d="M10 -11 L28 -19 V19 L10 11 Z" fill="#cfccc4" stroke="${NAVY0}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="-12" r="9" fill="${NAVY1}" stroke="${CREAM}" stroke-width="3"/>
  </g>
  ${star(62, -28, 15, ORANGE)}`;
}
const D = 84, H = Math.sqrt(120 * 120 - D * D);   // half the distance of the centres (overlap about 30 %), half the lens height
const lens = `<path d="M0 ${-H}A120 120 0 0 1 0 ${H}A120 120 0 0 1 0 ${-H}Z"/>`;
export const ORB = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-128 -128 256 256" width="256" height="256">${orb('o')}</svg>`;
export const ORBS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-216 -128 432 256" width="432" height="256">
  <clipPath id="vc"><circle cx="${-D}" r="120"/></clipPath>
  <image href="${VIO}" x="${-D - 120}" y="-120" width="240" height="240" clip-path="url(#vc)" preserveAspectRatio="xMidYMid slice"/>
  <circle cx="${-D}" r="118" fill="none" stroke="${STEEL}" stroke-width="4"/>
  <g transform="translate(${D} 0)">${orb('m')}</g>
  <g fill="${ORANGE}" fill-opacity=".92">${lens}</g>${star(0, 0, 26, '#fff4e4')}</svg>`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(BRAND, '3dbe-orb.svg'), ORB);
  fs.writeFileSync(path.join(BRAND, '3dbe-orbs.svg'), ORBS);
  const b64 = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
  const img = (s, w, h) => `<img src="${b64(s)}" width="${w}" height="${h}" style="display:block">`;
  const FONT = `'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif`, MONO = `'Cascadia Mono',ui-monospace,Consolas,monospace`;
  const word = (size, sub) => `<div style="display:flex;flex-direction:column;line-height:1"><b style="font:800 ${size}px/1 ${FONT};letter-spacing:-.02em;color:#f4f4f6">3DBE</b>
    <i style="font:600 ${Math.round(size * .2)}px/1 ${MONO};font-style:normal;letter-spacing:.16em;text-transform:uppercase;color:#ff8a3c;margin-top:${Math.round(size * .14)}px">${sub}</i></div>`;
  const grid = `background-color:#0f1326;background-image:radial-gradient(ellipse at 25% 15%,rgb(255 138 60 / .13),transparent 55%),radial-gradient(ellipse at 85% 90%,rgb(74 156 255 / .16),transparent 55%),radial-gradient(rgb(255 255 255 / .09) 1.2px,transparent 1.3px);background-size:auto,auto,22px 22px`;
  const row = (mark, size, sub, gap) => `<div style="display:flex;align-items:center;gap:${gap}px">${mark}${word(size, sub)}</div>`;
  const VIO_SUB = '3D Blockout Editor · vio edition', NEUTRAL_SUB = '3D Blockout Editor';
  const round = (px) => `<img src="${VIO}" width="${px}" height="${px}" style="display:block;border-radius:50%">`;
  // [file, w, h, body, background]; Ko-fi stays without Vio (money page, ATLAS 07.10.2026)
  const JOBS = [
    [path.join(BRAND, '3dbe-orbs-96.png'), 162, 96, img(ORBS, 162, 96), 'transparent'],
    [path.join(BRAND, 'favicon-32.png'), 32, 32, round(32), 'transparent'],
    [path.join(BRAND, 'favicon-16.png'), 16, 16, round(16), 'transparent'],
    [path.join(OUT, '3dbe-orb-512.png'), 512, 512, img(ORB, 512, 512), 'transparent'],
    [path.join(OUT, '3dbe-orbs-864x512.png'), 864, 512, img(ORBS, 864, 512), 'transparent'],
    [path.join(OUT, 'kofi-profile-400.png'), 400, 400, img(ORB, 400, 400), 'background:#0f1326'],
    [path.join(OUT, 'kofi-cover-1500x500-neutral.png'), 1500, 500, row(img(ORB, 300, 300), 150, NEUTRAL_SUB, 52), grid],
    [path.join(OUT, 'github-social-1280x640.png'), 1280, 640, `<div style="display:flex;flex-direction:column;align-items:center;gap:36px">${row(img(ORBS, 405, 240), 130, VIO_SUB, 40)}<p style="margin:0;font:400 29px/1.3 ${FONT};color:#c7ccd6">Block the scene. Set the camera. Send it to the video model.</p></div>`, grid],
    [path.join(OUT, '3dbe-logo-dark-1200x360.png'), 1200, 360, row(img(ORBS, 405, 240), 120, VIO_SUB, 36), 'transparent'],
  ];
  const { launchBrowser } = await import(pathToFileURL(path.join(ROOT, 'browser.mjs')).href);
  const browser = await launchBrowser();
  try {
    for (const [file, w, h, body, bg] of JOBS) {
      const p = await browser.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await p.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;width:${w}px;height:${h}px;${bg === 'transparent' ? 'background:transparent' : bg};display:flex;align-items:center;justify-content:center;overflow:hidden">${body}</body>`, { waitUntil: 'load' });
      await p.screenshot({ path: file, omitBackground: bg === 'transparent' }); await p.close(); console.log('ok', path.relative(ROOT, file));
    }
  } finally { await browser.close(); }
  // favicon.ico for the server root: the two PNGs in one icon file (PNG entries, Vista and later)
  const pngs = [32, 16].map((n) => fs.readFileSync(path.join(BRAND, `favicon-${n}.png`))), head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length; pngs.forEach((b, i) => { const e = 6 + 16 * i, n = [32, 16][i]; head.writeUInt8(n, e); head.writeUInt8(n, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(b.length, e + 8); head.writeUInt32LE(off, e + 12); off += b.length; });
  fs.writeFileSync(path.join(ROOT, 'favicon.ico'), Buffer.concat([head, ...pngs])); console.log('ok favicon.ico');
}
