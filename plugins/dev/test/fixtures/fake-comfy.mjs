// A stand-in for ComfyUI V52 (round 11 tests). Started either by the helper (as if it were ComfyUI's python.exe; then the
// arguments are the fixed ones from providers/comfyui.mjs) or by a test (as Christian's own ComfyUI). Listens only on
// 127.0.0.1 at --port. Its "frontend" is a tiny window.app with loadGraphData and graphToPrompt that turns every node in
// mode 0 (also inside subgraphs) into an API entry from the node's `api` field, and tries one POST to /api/settings, which
// the helper's browser must block. Every call is appended to FAKE_COMFY_LOG (one JSON line each).
//   FAKE_COMFY_MODE: ok (default) | hang (the run never finishes) | badname | fail | slowstart | die
import http from 'node:http';
import fs from 'node:fs';
const argv = process.argv.slice(2), port = Number(argv[argv.indexOf('--port') + 1] || 0), MODE = process.env.FAKE_COMFY_MODE || 'ok', LOG = process.env.FAKE_COMFY_LOG || '';
const note = (o) => { if (LOG) try { fs.appendFileSync(LOG, JSON.stringify({ pid: process.pid, ...o }) + '\n'); } catch (e) {} };
note({ start: true, argv, cwd: process.cwd(), env: { PYTORCH_CUDA_ALLOC_CONF: process.env.PYTORCH_CUDA_ALLOC_CONF, NVIDIA_TF32_OVERRIDE: process.env.NVIDIA_TF32_OVERRIDE, CUDA_MODULE_LOADING: process.env.CUDA_MODULE_LOADING } });
if (MODE === 'launcher') {   // like the venv python.exe: a starter that does not listen; its child is ComfyUI and holds the port
  const { spawn } = await import('node:child_process'); spawn(process.execPath, [process.argv[1], ...argv], { env: { ...process.env, FAKE_COMFY_MODE: 'ok' }, stdio: 'ignore', shell: false, detached: true }).unref(); setInterval(() => {}, 1e6);   // detached: libuv would otherwise end it with the starter
} else if (MODE === 'die') { console.error('Traceback: C:\\Users\\someone\\x.py failed to import torch'); process.exit(3); }
const prompts = new Map(); let polls = 0;
const OBS_URL = process.env.FAKE_OBSERVER || '';   // review F14: a second loopback server the page must never reach
const PAGE = `<!doctype html><meta charset="utf-8"><title>fake ComfyUI</title><script>
(function () { var OBS = ${JSON.stringify(OBS_URL)};
  function N(n) { return { id: n.id, type: n.type, title: n.title || '', mode: n.mode, api: n.api || {}, subgraph: null }; }
  var graph = { nodes: [], getNodeById: function (id) { return this.nodes.find(function (x) { return x.id === id; }) || null; } };
  window.app = { graph: graph,
    loadGraphData: async function (w) { var subs = {}; ((w.definitions && w.definitions.subgraphs) || []).forEach(function (s) { subs[s.id] = s; });
      graph.nodes = w.nodes.map(function (n) { var x = N(n); if (subs[n.type]) x.subgraph = { nodes: subs[n.type].nodes.map(N) }; return x; });
      try { await fetch('/api/settings/Comfy.Probe', { method: 'POST', body: '1' }); } catch (e) {}
      try { await fetch('http://example.invalid/track'); } catch (e) {}
      if (OBS) { try { await fetch(OBS + '/track-fetch'); } catch (e) {} try { await fetch(OBS + '/track-post', { method: 'POST', body: 'x' }); } catch (e) {} try { new Image().src = OBS + '/track-img'; } catch (e) {} try { const ws = new WebSocket(OBS.replace('http', 'ws') + '/track-ws'); ws.onerror = function () {}; } catch (e) {} await new Promise(function (ok) { setTimeout(ok, 300); }); } },
    graphToPrompt: async function () { var out = {};
      graph.nodes.forEach(function (n) { if (n.subgraph) { if (n.mode === 0) n.subgraph.nodes.forEach(function (c) { if (c.mode === 0) out[n.id + ':' + c.id] = { class_type: c.type, inputs: JSON.parse(JSON.stringify(c.api)), _meta: { title: c.title } }; }); return; }
        if (n.mode === 0) out[String(n.id)] = { class_type: n.type, inputs: JSON.parse(JSON.stringify(n.api)), _meta: { title: n.title } }; });
      return { output: out, workflow: {} }; } };
})();
</script>`;
const server = http.createServer(async (req, res) => {
  const ch = []; for await (const c of req) ch.push(c); const raw = Buffer.concat(ch), u = new URL(req.url, 'http://x');
  const form = (k) => { const m = new RegExp('name="' + k + '"\\r\\n\\r\\n([^\\r]*)\\r\\n').exec(raw.subarray(Math.max(0, raw.length - 2000)).toString('latin1')); return m ? m[1] : null; };   // round 12 review F3: the form fields after the file
  note({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), bytes: raw.length, body: raw.length < 20000 ? raw.toString('utf8') : null, filename: (/filename="([^"]+)"/.exec(raw.subarray(0, 2000).toString('latin1')) || [])[1] || null, subfolder: form('subfolder'), overwrite: form('overwrite') });
  const json = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/system_stats') return json({ system: { os: 'nt', comfyui_version: '0.45.0-fake', python_version: '3.12' }, devices: [{ name: 'cuda:0 fake', type: 'cuda', vram_total: 1, vram_free: 1 }] });
  if (req.method === 'GET' && u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE); }
  if (req.method === 'POST' && u.pathname === '/upload/image') { const t = raw.toString('latin1'), m = /filename="([^"]+)"/.exec(t);
    if (m && process.env.FAKE_UPLOAD_DIR && /^[\w.-]+$/.test(m[1])) { const a = t.indexOf('\r\n\r\n', m.index) + 4, bd = t.slice(0, t.indexOf('\r\n')), b = t.indexOf('\r\n' + bd, a); fs.mkdirSync(process.env.FAKE_UPLOAD_DIR, { recursive: true }); fs.writeFileSync(process.env.FAKE_UPLOAD_DIR + '/' + m[1], raw.subarray(a, b)); }   // round 11b: the test looks at what arrived
    return json({ name: m ? m[1] : 'x', subfolder: form('subfolder') || '', type: 'input' }); }   // like ComfyUI: the subfolder as it was sent
  if (req.method === 'POST' && u.pathname === '/prompt') { let b = {}; try { b = JSON.parse(raw.toString('utf8')); } catch (e) {} if (MODE === 'refuse') return json({ error: { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed validation' }, node_errors: { 4032: { errors: [{ message: 'bad media' }] } } }, 400);
    const id = 'p-' + (prompts.size + 1) + '-' + process.pid; prompts.set(id, { b, at: Date.now() }); return json({ prompt_id: id, number: prompts.size, node_errors: {} }); }
  const h = /^\/history\/(.+)$/.exec(u.pathname); if (h) { const p = prompts.get(h[1]); if (!p || MODE === 'hang' || MODE === 'pending' || MODE === 'ghost') return json({}); if (++polls < 2) return json({});
    const save = Object.keys(p.b.prompt || {}).find((k) => (p.b.prompt[k].inputs || {}).filename_prefix && !/preview/.test(p.b.prompt[k].inputs.filename_prefix)) || '0';
    if (MODE === 'fail') return json({ [h[1]]: { status: { status_str: 'error', completed: false, messages: [['execution_error', { node_id: '4082', exception_message: 'CUDA out of memory at C:\\Users\\someone\\x' }]] }, outputs: {} } });
    const name = process.env.FAKE_OUT_NAME || '3dbe-out_00001-audio.mp4', sub = process.env.FAKE_OUT_SUB != null ? process.env.FAKE_OUT_SUB : '3dbe';
    return json({ [h[1]]: { status: { status_str: 'success', completed: true }, outputs: { [save]: { gifs: [{ filename: name, subfolder: sub, type: 'output', format: 'video/h264-mp4' }] } } } }); }
  if (u.pathname === '/queue' && req.method === 'GET') { const L = [...prompts.keys()].map((id, i) => [i, id, {}, {}, []]); return json({ queue_running: MODE === 'hang' ? L : [], queue_pending: MODE === 'pending' ? L : [] }); }
  if (u.pathname === '/queue' && req.method === 'POST') return json({});
  if (u.pathname === '/interrupt' && req.method === 'POST') return json({});
  if (u.pathname === '/free' && req.method === 'POST') return json({});
  if (u.pathname === '/view') { res.writeHead(200, { 'content-type': 'video/mp4' }); return res.end(Buffer.from('FAKE-MP4-' + u.searchParams.get('filename'))); }
  if (u.pathname.startsWith('/api/settings')) return json({});
  json({ error: 'not found' }, 404);
});
if (MODE === 'mute' || MODE === 'launcher') setInterval(() => {}, 1e6);   // runs, never listens (a start that never finishes)
else setTimeout(() => server.listen(port, '127.0.0.1', () => { console.log('To see the GUI go to: http://127.0.0.1:' + port); note({ listening: port }); }), MODE === 'slowstart' ? 1500 : 50);
