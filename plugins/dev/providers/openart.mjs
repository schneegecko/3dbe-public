// OpenArt (fork, D118, 2026-11-22): the sign-in to OpenArt's MCP server https://mcp.openart.ai/mcp, like Higgsfield
// (providers/mcp-oauth.mjs). Connected only: sign in, check, sign out. NOTHING is generated, uploaded or priced here and
// the provider stays mode 'export' (providers/index.mjs).
//
// Why no send path yet: the server answers nothing without a sign-in (401 on every request, checked 2026-11-22), so
// its tool schemas could not be read. OpenArt's public skills (github.com/OpenArt-AI/skills, "Execute through OpenArt
// MCP") name the tools of the path (NEEDED below) and its order, but not their arguments: the model id of
// "Seedance 2.5 Draft", the mode for a video reference and the fields of the form are only in the live answers of
// openart_model_list and openart_model_form_get. Guessing them could spend credits on the wrong request.
// check() therefore reads the server's tool list with the user's sign-in (protocol method tools/list, free) and keeps
// it next to the secret store, outside the project: with that file the send path can be built without guessing.
import fs from 'node:fs';
import path from 'node:path';
import { keystore, runtime } from '../core.mjs';   // ADR 0021: the core's own module instances
const { configDir } = keystore;
import { mcpOAuth } from './mcp-oauth.mjs';
const { testBase } = runtime;

const BASE = testBase('OPENART_MCP_BASE', 'https://mcp.openart.ai'), ENDPOINT = BASE + '/mcp';
// the tools of a send as OpenArt's public skills name them: model and mode, form, price, upload (sign, PUT, metadata), generate, result
export const NEEDED = ['openart_model_list', 'openart_model_form_get', 'openart_model_cost', 'openart_upload_sign', 'openart_upload_metadata_get', 'openart_generate_video', 'openart_creation_get'];
export const TOOLS_FILE = 'openart-tools.json';
const O = mcpOAuth({ id: 'openart', label: 'OpenArt', endpoint: ENDPOINT });
export const { connectStart, connectFinish, disconnect } = O;

export const auth = () => O.auth('Sign in to OpenArt in your browser. The editor only keeps the sign-in token, outside this project folder. Sending stays by export package for now.');
/** Is the sign-in accepted? Reads the tool list (free), counts the tools a send will need and saves the list for building that path. */
export async function check() {
  try { const tools = await O.listTools(), names = new Set(tools.map((t) => t && t.name).filter((n) => typeof n === 'string'));
    let saved = false; try { fs.mkdirSync(configDir(), { recursive: true }); fs.writeFileSync(path.join(configDir(), TOOLS_FILE), JSON.stringify({ read: new Date().toISOString(), endpoint: ENDPOINT, tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) }, null, 1)); saved = true; } catch (e) {}
    return { ok: true, tools: names.size, needed: NEEDED.length, found: NEEDED.filter((n) => names.has(n)).length, missing: NEEDED.filter((n) => !names.has(n)), saved: saved ? TOOLS_FILE : null };
  } catch (e) { return { ok: false, reason: String(e.message || e) }; }
}
