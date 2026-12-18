// OAuth sign-in to a provider's remote MCP server, shared by the Magnific and OpenArt adapters (fork, D118, 2026-11-22).
// The same way Higgsfield is signed in (providers/higgsfield.mjs, ADR 0001), written once: OAuth 2.1 authorization code
// with PKCE (S256), a loopback redirect to this helper, dynamic client registration, refresh tokens. The user signs in on
// the provider's own page in their browser; this helper only ever holds the resulting tokens, in the secret store
// (keystore.mjs), never in the project folder, a log or an answer to the page.
//
// Nothing here is invented: the sign-in addresses come from what the server publishes (RFC 9728 protected-resource
// metadata, then RFC 8414 / OpenID metadata of the authorization server it names). No fallback addresses, no built-in
// client ID. A server that offers no client registration cannot be signed in to and the error says so.
import crypto from 'node:crypto';
import { keystore, mcpClient, outcome, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { getJson, setJson, setJsonIf, delSecret, generation, bumpGeneration, withLock } = keystore;
const { mcpOpen, mcpCall, mcpRpc } = mcpClient;
const { Refused, paidSignal } = outcome;   // fork (D120, ADR 0018 R3)
const { needNet, noteSecret } = runtime;

const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const form = (o) => new URLSearchParams(o).toString();

/**
 * @param id        name of the provider and of its entry in the secret store ('magnific')
 * @param label     what the user reads ('Magnific')
 * @param endpoint  the MCP endpoint (streamable HTTP)
 * @param ms        deadline of one MCP request in milliseconds
 */
export function mcpOAuth({ id, label, endpoint, clientName = '3DBE 3D Blockout Editor (local helper)', ms = 60000 }) {
  const EP = new URL(endpoint), plainOk = EP.protocol === 'http:';   // http only for a test stand-in (runtime.testBase needs S3DBE_TEST=1)
  const okUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || (plainOk && x.protocol === 'http:'); } catch (e) { return false; } };
  let meta = null, session = null;
  const pending = new Map();   // state -> { verifier, redirect, client, at, gen }
  const getJ = async (url) => { try { const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };

  // what the server publishes: which authorization server protects it, and that server's addresses
  async function metadata() {
    if (meta) return meta; needNet();
    const pth = EP.pathname.replace(/\/+$/, ''); let prm = null;
    for (const u of [...(pth ? [EP.origin + '/.well-known/oauth-protected-resource' + pth] : []), EP.origin + '/.well-known/oauth-protected-resource']) { const j = await getJ(u); if (j && Array.isArray(j.authorization_servers)) { prm = j; break; } }
    const issuer = prm ? prm.authorization_servers.find(okUrl) : null, cand = [EP.origin + '/.well-known/oauth-authorization-server'];
    if (issuer) { const i = new URL(issuer), ip = i.pathname.replace(/\/+$/, ''); cand.push(i.origin + '/.well-known/oauth-authorization-server' + ip, i.origin + ip + '/.well-known/openid-configuration'); }
    for (const u of cand) { const j = await getJ(u); if (!j || !okUrl(j.authorization_endpoint) || !okUrl(j.token_endpoint)) continue;
      if (Array.isArray(j.code_challenge_methods_supported) && !j.code_challenge_methods_supported.includes('S256')) continue;
      return (meta = { authorization_endpoint: j.authorization_endpoint, token_endpoint: j.token_endpoint, registration_endpoint: okUrl(j.registration_endpoint) ? j.registration_endpoint : null,
        resource: prm && typeof prm.resource === 'string' && okUrl(prm.resource) ? prm.resource : endpoint,
        scope: prm && Array.isArray(prm.scopes_supported) ? prm.scopes_supported.filter((s) => typeof s === 'string' && /^[\x21\x23-\x5b\x5d-\x7e]+$/.test(s)).join(' ') : '' }); }
    throw new Error(label + ' could not be asked for its sign-in addresses, so the helper cannot sign in. Nothing was charged.');
  }
  async function tokenCall(body, client) {
    const m = await metadata(); if (client && client.secret) noteSecret(client.secret);
    const r = await fetch(m.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: form({ ...body, ...(client && client.secret ? { client_secret: client.secret } : {}) }), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({})); if (!r.ok || typeof j.access_token !== 'string' || !j.access_token) { const e = new Error(label + ' did not accept the sign-in' + (typeof j.error === 'string' ? ' (' + j.error.slice(0, 60) + ')' : '') + '.'); e.oauth = j.error || r.status; throw e; }
    noteSecret(j.access_token); noteSecret(j.refresh_token); return j;
  }
  // tokens are written only while no sign-out happened since the sign-in or refresh began (gen), as for Higgsfield (review M4)
  const store = (tok, old = {}, gen = generation(id)) => setJsonIf(id, { ...old, access_token: tok.access_token, refresh_token: tok.refresh_token || old.refresh_token || null, expires_at: tok.expires_in ? Date.now() + tok.expires_in * 1000 : null, saved: new Date().toISOString() }, gen);

  /** Step 1 of the sign-in: returns the URL the user opens in their browser. `redirect` is this helper's callback. */
  async function connectStart(redirect) {
    const m = await metadata(), saved = (await getJson(id)) || {};
    let client = saved.client && saved.client.id && saved.client.redirect === redirect ? saved.client : null;
    if (!client) {
      if (!m.registration_endpoint) throw new Error(label + ' offers no client registration, so the helper cannot sign in by itself. It would need a client ID from ' + label + '; the editor has no field for one. Nothing was charged.');
      const r = await fetch(m.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ client_name: clientName, redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) });
      const j = await r.json().catch(() => ({})); if (!r.ok || typeof j.client_id !== 'string' || !j.client_id) throw new Error(label + ' refused to register this helper as a sign-in client (' + (typeof j.error === 'string' ? j.error.slice(0, 60) : r.status) + '). Nothing was charged.');
      client = { id: j.client_id, redirect, ...(typeof j.client_secret === 'string' && j.client_secret ? { secret: j.client_secret } : {}) }; noteSecret(client.secret);
      await setJson(id, { ...saved, client });
    }
    const verifier = b64u(crypto.randomBytes(48)), state = b64u(crypto.randomBytes(24)), challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
    for (const [k, v] of pending) if (Date.now() - v.at > 15 * 60e3) pending.delete(k);
    pending.set(state, { verifier, redirect, client, at: Date.now(), gen: generation(id) });
    const u = new URL(m.authorization_endpoint); for (const [k, v] of Object.entries({ response_type: 'code', client_id: client.id, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', state, ...(m.scope ? { scope: m.scope } : {}), resource: m.resource })) u.searchParams.set(k, v);
    return { url: u.toString() };
  }
  /** Step 2: the browser came back to the helper with ?code=&state=. */
  async function connectFinish(code, state) {
    const p = pending.get(state); if (!p || !code) throw new Error('This sign-in link is not valid any more. Start again from the editor.'); pending.delete(state);
    const m = await metadata(), tok = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: p.redirect, client_id: p.client.id, code_verifier: p.verifier, resource: m.resource }, p.client);
    try { await withLock(id, async () => store(tok, { ...((await getJson(id)) || {}), client: p.client }, p.gen)); } catch (e) { if (e.removed) throw new Error('You signed out of ' + label + ' while this sign-in was on its way, so it was not kept. Sign in again if you want to.'); throw e; }
    session = null;
  }
  /** Sign out: open sign-ins and refreshes lose, the tokens and the registered client leave this computer. */
  async function disconnect() { bumpGeneration(id); pending.clear(); session = null; await withLock(id, () => delSecret(id)); }

  async function token(force) {
    const gen = generation(id), s = await getJson(id); if (!s || !s.access_token) throw new Error(label + ' is not connected. Sign in to it in Settings first. Nothing was charged.');
    if (!force && (!s.expires_at || s.expires_at - Date.now() > 60e3)) return s.access_token;
    if (!s.refresh_token || !s.client) throw new Error('The ' + label + ' sign-in has expired. Sign in again in Settings. Nothing was charged.');
    let tok; try { tok = await tokenCall({ grant_type: 'refresh_token', refresh_token: s.refresh_token, client_id: s.client.id, resource: (await metadata()).resource }, s.client); } catch (e) { throw new Error('The ' + label + ' sign-in has expired. Sign in again in Settings. Nothing was charged.'); }
    try { await withLock(id, () => store(tok, s, gen)); } catch (e) { if (e.removed) throw new Error(label + ' is not connected: you signed out. Nothing was charged.'); throw e; }
    session = null; return tok.access_token;
  }
  // one request with the token; a refused token is refreshed once and the request repeated. `paid` only changes the words of a timeout.
  async function withToken(fn, paid) {
    needNet();
    for (let attempt = 0; ; attempt++) {
      const t = await token(attempt > 0);
      try { if (!session) session = await mcpOpen(endpoint, t, 'blockout-editor-bridge', ms); return await fn(t, session); }
      catch (e) { session = null; if (e instanceof Refused) throw e;
        // fork (D120, ADR 0018 R3): a paid call is never repeated; a 401 or a JSON-RPC "unknown method" / "invalid params" is its definitive refusal
        if (paid && e.status === 401) { let renewed = false; try { await token(true); renewed = true; } catch (e2) {} throw new Refused(renewed ? 'The ' + label + ' sign-in had run out and was renewed. Nothing was sent or charged: send again.' : label + ' did not accept the sign-in. Sign in again in Settings. Nothing was charged.', { code: 401 }); } if (paid && [-32601, -32602].includes(e.rpc)) throw new Refused(label + ' refused the request (' + String(e.message || '').slice(0, 160) + '). Nothing was charged.', { code: e.rpc });
        if (e.status === 401 && attempt === 0) continue;
        if (e.name === 'TimeoutError' || e.name === 'AbortError') { const x = new Error(label + ' did not answer in time.' + (paid ? ' Check ' + label + ' before sending again: a video may already be in the making there.' : '')); x.timeout = true; throw x; }
        if (/fetch failed/i.test(String(e.message))) throw new Error(label + ' could not be reached (' + ((e.cause && e.cause.code) || 'network') + ').');
        if (e.status === 401) throw new Error(label + ' did not accept the sign-in. Sign in again in Settings. Nothing was charged.'); throw e; }
    }
  }
  /** Call one tool. opt.paid: the call can cost credits (a timeout then says that a job may exist); opt.ms: its own deadline. */
  const call = (tool, args, opt = {}) => withToken(async (t, ses) => { const sig = opt.guard ? await opt.guard() : null; /* fork (D120): the guard directly before the paid request; round 4 (F4): the request ends with the attempt's deadline */ return mcpCall(endpoint, tool, args, t, ses, opt.guard ? paidSignal(sig, opt.ms || ms || 120000) : opt.ms || ms); }, !!opt.paid);
  /** The tools the server lists for this account (protocol method tools/list, follows the cursor, at most 20 pages). */
  const listTools = () => withToken(async (t, ses) => { const all = []; let cursor; for (let i = 0; i < 20; i++) { const r = await mcpRpc(endpoint, 'tools/list', cursor ? { cursor } : {}, t, ses, ms); if (Array.isArray(r.tools)) all.push(...r.tools); cursor = r.nextCursor; if (!cursor) break; } return all; });
  /** The sign-in state for the page. Never the token. */
  async function auth(how) { const s = await getJson(id); return s && s.access_token ? { set: true, kind: 'oauth', label: 'Signed in', since: s.saved || null, how: '' } : { set: false, kind: 'oauth', how }; }

  return { connectStart, connectFinish, disconnect, call, listTools, auth };
}
