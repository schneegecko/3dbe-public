// npm start: serves this folder on http://localhost:5811 and starts the local helper (bridge.mjs, port 5812). Both listen on this computer only.
//   PORT=5900 npm start                    -> another port for the page
//   BRIDGE_PORT=5822 npm start             -> another port for the helper (the pages are told through window.BRIDGE_URL)
//   TEIN_SEND=0 npm start                  -> tests only: paid sending is locked off for this run (normally it is off at the start and you turn it on with the switch in the editor)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = Number(process.env.PORT || 5811), BPORT = Number(process.env.BRIDGE_PORT || 5812);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
// A project page (projects/<id>/index.html, a copy of the Street POV page) that still asks for ./dof.js gets the shared one:
// pages made before v0.1.3 (and agents that keep that line) imported a file the project folder never had, so the whole
// page failed and the live preview stayed black (TEIN-354). Same rule in render.mjs.
// AK10 #4 (Codex 25.11.2026): under /plugins/ only the browser files of plugins the helper loaded (addUi), as the helper lists them in
// /api/info. A plugin left out, S3DBE_NO_PLUGINS=1, a file no addUi() named, or the helper not answering: 404. Asked again on a miss.
let UI = new Map();
async function pluginFile(rel) {
  if (!UI.has(rel)) { try { const r = await fetch(`http://127.0.0.1:${BPORT}/api/info`, { signal: AbortSignal.timeout(3000) }), I = r.ok ? await r.json() : {}; UI = new Map(((I && I.pluginFiles) || []).filter((f) => f && typeof f.url === 'string' && typeof f.file === 'string').map((f) => [f.url, f.file])); } catch (e) { UI = new Map(); } }
  return UI.get(rel) || null;
}
const SHARED = /^\/projects\/[a-z0-9][a-z0-9-]{1,60}\/(dof\.js)$/;
// The live preview while the user's agent builds (projects/<id>/index.html?editor=1&building=1): until the scene is ready it
// shows what is going on instead of a black page, and reloads by itself when the agent saves the page (TEIN-354).
const WAIT = (bport) => `<script>(function(){var B=window.BRIDGE_URL||'http://127.0.0.1:${bport}',id=location.pathname.split('/')[2],err='',t0=Date.now(),seen=null,box=null,esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
addEventListener('error',function(e){if(err)return;err=e.message||(e.target&&(e.target.src||e.target.href)?'could not load '+String(e.target.src||e.target.href).split('/').pop():'')},true);
addEventListener('unhandledrejection',function(e){if(!err)err=String((e.reason&&e.reason.message)||e.reason||'')});
function show(){if(window.boardReady){if(box){box.remove();box=null}return}if(Date.now()-t0<2500||!document.body)return;if(!box){box=document.createElement('div');box.id='bpWait';box.setAttribute('role','status');box.style.cssText='position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#0b0b0e;color:#f4f4f6;font:500 15px/1.5 system-ui,sans-serif;text-align:center;padding:24px';document.body.appendChild(box)}
box.innerHTML='<div style="max-width:520px"><div style="width:10px;height:10px;border-radius:3px;background:#2b55f0;margin:0 auto 14px;animation:bpw 1.4s ease-in-out infinite"></div><b style="font-size:18px">Your agent is building this project\\u2026</b><p style="color:#9b9ca6;margin:8px 0 0">The live preview shows the scene as soon as it loads. This page reloads by itself each time your agent saves.</p>'+(err?'<p style="color:#f4dca8;margin:12px 0 0;font-size:13px">The scene is not ready yet: '+esc(err)+'</p>':'')+'<p style="margin:16px 0 0"><a href="../../build.html?project='+encodeURIComponent(id)+'" style="color:#9b9ca6">Back to the build view</a></p></div><style>@keyframes bpw{50%{opacity:.3}}</style>'}
setInterval(show,800);setInterval(function(){if(window.boardReady)return;fetch(B+'/api/projects/'+encodeURIComponent(id)+'/build').then(function(r){return r.json()}).then(function(j){var m=j&&j.project&&j.project.pageModified;if(seen===null)seen=m||'';else if(m&&m!==seen)location.reload()}).catch(function(){})},3000)})();</script>`;
const server = http.createServer(async (req, res) => {
  let rel; try { rel = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  rel = path.posix.normalize(rel.replace(/\\/g, '/'));   // AK10 #4: a backslash is a slash on Windows; one spelling for every check below
  if (rel.endsWith('/')) rel += 'index.html'; if (rel === '/favicon.ico') { res.writeHead(204); return res.end(); }   // fork: no Tein mark as the page icon
  if (SHARED.test(rel) && !fs.existsSync(path.join(ROOT, rel))) rel = '/' + rel.match(SHARED)[1];
  let base = ROOT;   // ADR 0021, AK10 #4: /plugins/<id>/<file> only as the helper registered it, in this folder or outside it (S3DBE_PLUGIN_DIRS)
  // any case, and with trailing dots or spaces, which Windows drops from a folder name
  if (/^\/plugins[. ]*(\/|$)/i.test(rel)) { const f = await pluginFile(rel); if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); } base = path.dirname(f); rel = '/' + path.basename(f); }
  const file = path.join(base, rel), inside = file === base || file.startsWith(base + path.sep), hidden = rel.split('/').some((p) => p.startsWith('.') || p === 'node_modules');
  if (!inside || hidden || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
  const st = fs.statSync(file), type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range) { const a = range[1] ? +range[1] : 0, b = range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1; if (a > b || a >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1, 'cache-control': 'no-cache' }); return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start: a, end: b }).pipe(res); }
  const building = /^\/projects\/[a-z0-9][a-z0-9-]{1,60}\/index\.html$/.test(rel) && /[?&]building=1(&|$)/.test(req.url);
  if ((BPORT !== 5812 || building) && path.extname(file) === '.html') { const head = (BPORT !== 5812 ? `<script>window.BRIDGE_URL='http://127.0.0.1:${BPORT}'</script>` : '') + (building ? WAIT(BPORT) : ''); const html = fs.readFileSync(file, 'utf8').replace('<head>', '<head>' + head); res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }); return res.end(req.method === 'HEAD' ? undefined : html); }   // tell the pages where the helper is; the building wait state
  res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': st.size, 'cache-control': 'no-cache' }); if (req.method === 'HEAD') return res.end(); fs.createReadStream(file).pipe(res);
});
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Close the other server, or start with another port: PORT=5900 npm start` : String(e)); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Seedance 3D Blockout Editor:  http://localhost:${PORT}/\n`);
  // Fork: the network is on by default, paid sending is OFF at every start and is turned on with the switch in the editor (it never survives a restart).
  // TEIN_SEND=0 locks it off for this run (the switch cannot turn it on), TEIN_NETWORK=0 stops every provider call. PAGE_PORT tells the helper which page may call it.
  const send = process.env.TEIN_SEND !== '0', net = process.env.TEIN_NETWORK === '0' ? '0' : '1';
  const bridge = spawn(process.execPath, [path.join(ROOT, 'bridge.mjs')], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, BRIDGE_PORT: String(BPORT), PORT: String(BPORT), PAGE_PORT: String(PORT), TEIN_NETWORK: net, TEIN_SEND: send && net === '1' ? '1' : '0' } });
  bridge.on('exit', (code) => { if (code) console.error('The local helper stopped (code ' + code + '). Is port ' + BPORT + ' already in use? Try BRIDGE_PORT=5822 npm start. The page still opens, but projects and drafts are not saved.'); });
  const stop = () => { try { bridge.kill(); } catch (e) {} process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop);
});
