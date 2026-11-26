// Minimal MCP client over Streamable HTTP (JSON-RPC: initialize, tools/call). Shared by the provider adapters.
// It carries a bearer token and nothing else; it never logs a request or an answer.
let rpcId = 1;

export async function mcpPost(endpoint, msg, token, session, ms = 0) {   // fork (D118): ms = an optional deadline for this one request
  const r = await fetch(endpoint, { method: 'POST', ...(ms && typeof ms === 'object' ? { signal: ms } /* fork (D120 round 4): a ready signal, for a paid call */ : ms ? { signal: AbortSignal.timeout(ms) } : {}), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(session ? { 'mcp-session-id': session } : {}) }, body: JSON.stringify(msg) });
  const text = await r.text(); let j = null;
  if ((r.headers.get('content-type') || '').includes('event-stream')) { for (const line of text.split('\n')) if (line.startsWith('data:')) { try { j = JSON.parse(line.slice(5)); } catch (e) {} } }
  else { try { j = JSON.parse(text); } catch (e) {} }
  return { status: r.status, json: j, session: r.headers.get('mcp-session-id') || session };
}

/** Open a session. Throws an error with .status on an HTTP failure (401 = the token was refused). */
export async function mcpOpen(endpoint, token, clientName = 'blockout-editor-bridge', ms = 0) {
  const r = await mcpPost(endpoint, { jsonrpc: '2.0', id: rpcId++, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: clientName, version: '1' } } }, token, null, ms);
  if (r.status >= 400) { const e = new Error('MCP answered ' + r.status); e.status = r.status; throw e; }
  await mcpPost(endpoint, { jsonrpc: '2.0', method: 'notifications/initialized' }, token, r.session, ms).catch(() => {});
  return r.session;
}

/** Call a tool. Returns the structured content, or parsed JSON text, or { text }. Throws with .status / .code / .data. */
export async function mcpCall(endpoint, tool, args, token, session, ms = 0) {
  const r = await mcpPost(endpoint, { jsonrpc: '2.0', id: rpcId++, method: 'tools/call', params: { name: tool, arguments: args } }, token, session, ms);
  if (r.status === 401) { const e = new Error('MCP answered 401'); e.status = 401; throw e; }
  if (!r.json) { const e = new Error('MCP answered ' + r.status); e.status = r.status; throw e; }
  if (r.json.error) { const e = new Error(r.json.error.message || 'MCP error'); e.code = r.json.error.data && r.json.error.data.code; e.data = r.json.error.data; e.rpc = r.json.error.code; /* fork (D120): the JSON-RPC number, for the typed refusal of a paid call */ throw e; }
  const res = r.json.result || {}; let out = res.structuredContent || null;
  if (!out && Array.isArray(res.content)) for (const c of res.content) if (c.type === 'text') { try { out = JSON.parse(c.text); } catch (e) { out = { text: c.text }; } break; }
  out = out || {};
  if (res.isError) { const d = out.error || out, e = new Error((d && (d.message || d.text)) || (typeof d === 'string' ? d : 'The tool reported an error.')); e.code = d && d.code; e.data = d; throw e; }
  return out;
}

/** fork (D118): a protocol method that is not a tool call (tools/list). Returns the result object. Throws like mcpCall. */
export async function mcpRpc(endpoint, method, params, token, session, ms = 0) {
  const r = await mcpPost(endpoint, { jsonrpc: '2.0', id: rpcId++, method, params: params || {} }, token, session, ms);
  if (r.status === 401) { const e = new Error('MCP answered 401'); e.status = 401; throw e; }
  if (!r.json) { const e = new Error('MCP answered ' + r.status); e.status = r.status; throw e; }
  if (r.json.error) throw new Error(r.json.error.message || 'MCP error');
  return r.json.result || {};
}

/** First non-empty string (or number) whose key matches, searched depth-first. */
export const dig = (o, re, depth = 0) => {
  if (!o || typeof o !== 'object' || depth > 6) return null;
  for (const k of Object.keys(o)) if (re.test(k) && (typeof o[k] === 'string' || typeof o[k] === 'number') && o[k] !== '') return o[k];
  for (const k of Object.keys(o)) { const v = dig(o[k], re, depth + 1); if (v != null) return v; }
  return null;
};
