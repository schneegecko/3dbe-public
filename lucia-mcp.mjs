// Lucia-SI's scene tools as a small MCP server over stdio (ADR 0013). Claude Code starts it for one chat turn through
// --mcp-config; it offers exactly the tools in lucia/tools.mjs and answers each call by asking the local helper
// (bridge.mjs) on 127.0.0.1 with the turn's random key (LUCIA_TOKEN). It only ever calls /api/lucia-tool/<tool>; the
// helper refuses that key on every other route. No dependencies: newline-delimited JSON-RPC 2.0 by hand.
//   env: LUCIA_BRIDGE=http://127.0.0.1:5812  LUCIA_TOKEN=<per turn>
import { TOOLS, toolByName, toolInfo } from './lucia/tools.mjs';

const BRIDGE = String(process.env.LUCIA_BRIDGE || ''), TOKEN = String(process.env.LUCIA_TOKEN || '');
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const out = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const reply = (id, result) => out({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => out({ jsonrpc: '2.0', id, error: { code, message } });
const text = (t, isError = false) => ({ content: [{ type: 'text', text: String(t) }], ...(isError ? { isError: true } : {}) });

async function call(name, args) {
  const t = toolByName(name); if (!t || t.name !== name) return text(`There is no tool "${name}".`, true);
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(BRIDGE) || !TOKEN) return text('Lucia\'s scene tools are not connected to the editor\'s helper.', true);
  try {
    const r = await fetch(`${BRIDGE}/api/lucia-tool/${t.name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lucia-token': TOKEN }, body: JSON.stringify(args || {}), signal: AbortSignal.timeout(170000) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j) return text((j && j.error) || `The editor's helper answered ${r.status}.`, true);
    const body = [j.text, j.data != null ? JSON.stringify(j.data) : ''].filter(Boolean).join('\n');
    return text(body || (j.ok ? 'Done.' : j.error || 'It did not work.'), !j.ok);
  } catch (e) { return text('The editor\'s helper did not answer (' + String(e && e.message || e).slice(0, 120) + ').', true); }
}

async function handle(m) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') { if (m && m.id != null) fail(m.id, -32600, 'invalid request'); return; }
  const id = m.id, isCall = id !== undefined && id !== null;
  switch (m.method) {
    case 'initialize': { const v = m.params && m.params.protocolVersion; return reply(id, { protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'lucia', title: 'Lucia-SI scene tools', version: '1.0.0' } }); }
    case 'ping': return isCall && reply(id, {});
    case 'tools/list': return reply(id, { tools: TOOLS.map(toolInfo) });
    case 'tools/call': { const p = m.params || {}; return reply(id, await call(String(p.name || ''), p.arguments)); }
    default: if (isCall) fail(id, -32601, 'method not found: ' + m.method);   // notifications (initialized, cancelled) need no answer
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
  let m; try { m = JSON.parse(line); } catch (e) { fail(null, -32700, 'parse error'); continue; } handle(m).catch((e) => m && m.id != null && fail(m.id, -32603, String(e && e.message || e))); } });
process.stdin.on('end', () => process.exit(0));   // Claude Code closed the pipe (the turn ended or was stopped)
