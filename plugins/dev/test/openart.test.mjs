// D118: OpenArt's sign-in against two local stand-ins (its MCP server and, on another host as in reality, its sign-in server).
// OpenArt is connected only: sign in, check (reads the tool list, free), sign out. It stays an export provider: no price,
// no upload, no generate. No real OpenArt call. Fork file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { standIn } from '../../../test/helpers.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-oa-')), S = { challenge: null, rpcs: [], drop: null };
const NAMES = ['openart_model_list', 'openart_model_form_get', 'openart_model_cost', 'openart_upload_sign', 'openart_upload_metadata_get', 'openart_generate_video', 'openart_creation_get', 'openart_generate_image', 'openart_project_list'];
const as = await standIn((c) => {
  if (c.path === '/.well-known/oauth-authorization-server') return { json: { issuer: as.url, authorization_endpoint: as.url + '/suite/api/auth/oauth/authorize', token_endpoint: as.url + '/suite/api/auth/oauth/token', registration_endpoint: as.url + '/suite/api/auth/oauth/register', code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['full_access'] } };
  if (c.path === '/suite/api/auth/oauth/register') return { status: 201, json: { client_id: 'client-oa' } };
  if (c.path === '/suite/api/auth/oauth/token') { const f = new URLSearchParams(c.text); const ok = f.get('grant_type') === 'authorization_code' && crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') === S.challenge && f.get('client_id') === 'client-oa' && f.get('resource') === oa.url + '/mcp'; return ok ? { json: { access_token: 'oa-at-1-SECRET', refresh_token: 'oa-rt-1-SECRET', expires_in: 3600 } } : { status: 400, json: { error: 'invalid_grant' } }; }
});
const oa = await standIn((c) => {
  if (c.path === '/.well-known/oauth-protected-resource/mcp') return { json: { resource: oa.url + '/mcp', authorization_servers: [as.url], bearer_methods_supported: ['header'], scopes_supported: ['full_access'] } };
  if (c.path === '/mcp') { const tok = (c.headers.authorization || '').replace('Bearer ', ''); if (tok !== 'oa-at-1-SECRET') return { status: 401, headers: { 'www-authenticate': 'Bearer error="invalid_token"' }, json: { error: 'invalid_token', error_description: 'Missing or malformed Authorization header' } };
    const m = c.json; S.rpcs.push(m.method + (m.params && m.params.name ? ':' + m.params.name : ''));
    if (m.method === 'initialize') return { status: 200, headers: { 'mcp-session-id': 'ses-oa' }, json: { jsonrpc: '2.0', id: m.id, result: {} } }; if (m.method === 'notifications/initialized') return { status: 202, json: {} };
    if (m.method === 'tools/list') { const all = NAMES.filter((n) => n !== S.drop).map((n) => ({ name: n, description: 'stand-in ' + n, inputSchema: { type: 'object', properties: {} } })), page2 = m.params && m.params.cursor === 'p2'; return { json: { jsonrpc: '2.0', id: m.id, result: page2 ? { tools: all.slice(5) } : { tools: all.slice(0, 5), nextCursor: 'p2' } } }; }
    return { status: 200, json: { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'no such method' } } }; }
});
process.env.S3DBE_TEST = '1'; process.env.OPENART_MCP_BASE = oa.url; process.env.KEY_STORE = 'plain'; process.env.STREET_POV_CONFIG_DIR = dir; process.env.TOPVIEW_CRED_FILE = path.join(dir, 'none.json'); process.env.TOPVIEW_UID = ''; process.env.TOPVIEW_API_KEY = ''; process.env.TEIN_API_KEY = ''; process.env.TEIN_PRICING = '0';
const O = await import('../providers/openart.mjs'), { providerOf, describe } = await import('../../../providers/index.mjs'), _pro = await (await import('../../../test/helpers.mjs')).loadDev(), P = providerOf('openart'), REDIRECT = 'http://127.0.0.1:5999/oauth/openart/callback';
test.after(async () => { await oa.close(); await as.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('OpenArt stays an export provider: no price, no send, the export package as before; its sign-in state is an OAuth state', async () => {
  assert.deepEqual([P.mode, P.unit, typeof P.submit, typeof P.poll], ['export', null, 'undefined', 'undefined']);
  assert.deepEqual(await P.auth(), { set: false, kind: 'oauth', how: 'Sign in to OpenArt in your browser. The editor only keeps the sign-in token, outside this project folder. Sending stays by export package for now.' });
  const q = await P.price({ secs: 12 }); assert.equal(q.amount, null); assert.match(q.source, /Not sent from the editor/); assert.match(describe(P).hint, /Sign-in only for now: sending is still by export package/);
  const c = await P.check(); assert.equal(c.ok, false); assert.match(c.reason, /OpenArt is not connected\. Sign in to it in Settings first/); assert.deepEqual(S.rpcs, [], 'nothing was asked without a sign-in');
});
test('sign-in: the sign-in server is the one the MCP server names (another host), registration, PKCE, scope and resource as published', async () => {
  const { url } = await O.connectStart(REDIRECT), u = new URL(url); S.challenge = u.searchParams.get('code_challenge');
  assert.equal(u.origin + u.pathname, as.url + '/suite/api/auth/oauth/authorize'); assert.deepEqual([u.searchParams.get('client_id'), u.searchParams.get('redirect_uri'), u.searchParams.get('code_challenge_method'), u.searchParams.get('scope'), u.searchParams.get('resource')], ['client-oa', REDIRECT, 'S256', 'full_access', oa.url + '/mcp']);
  assert.deepEqual(as.calls.find((c) => c.path.endsWith('/register')).json.redirect_uris, [REDIRECT]);
  await O.connectFinish('the-code', u.searchParams.get('state')); const a = await P.auth(); assert.equal(a.set, true); assert.ok(!/SECRET/.test(JSON.stringify(a)), 'no token is handed to the page');
});
test('check reads the tool list (all pages), counts the tools a send needs and keeps the list outside the project; it calls no tool', async () => {
  const c = await P.check(); assert.deepEqual(c, { ok: true, tools: 9, needed: 7, found: 7, missing: [], saved: 'openart-tools.json' });
  assert.deepEqual(S.rpcs, ['initialize', 'notifications/initialized', 'tools/list', 'tools/list'], 'only protocol methods: no tools/call');
  const f = JSON.parse(fs.readFileSync(path.join(dir, 'openart-tools.json'), 'utf8')); assert.deepEqual(f.tools.map((t) => t.name), NAMES); assert.equal(f.endpoint, oa.url + '/mcp'); assert.ok(!/SECRET/.test(JSON.stringify(f)));
  S.drop = 'openart_model_cost'; const d = await P.check(); S.drop = null; assert.deepEqual([d.found, d.missing], [6, ['openart_model_cost']], 'a tool of the send path that the account does not list is named');
});
test('sign-out removes the sign-in from this computer', async () => { await O.disconnect(); assert.equal((await P.auth()).set, false); assert.ok(!fs.existsSync(path.join(dir, 'openart'))); assert.equal((await P.check()).ok, false); });
