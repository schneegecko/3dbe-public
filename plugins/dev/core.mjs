// The core's own module instances for 3DBE dev (ADR 0021). A plugin must use the same instances as the helper (the
// send switch, the secret list for redact(), the key store locks), so it never imports a copy. Where the core is:
//   1. the URL the plugin loader set before it imported plugin.mjs (globalThis.S3DBE_CORE_URL),
//   2. S3DBE_CORE, the path of a core checkout (a plugin checkout outside the core, named in S3DBE_PLUGIN_DIRS),
//   3. the checkout this folder sits in (plugins/dev/ of the core).
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const base = globalThis.S3DBE_CORE_URL
  || (process.env.S3DBE_CORE ? pathToFileURL(path.resolve(process.env.S3DBE_CORE) + path.sep).href : new URL('../../', import.meta.url).href);
const at = (f) => import(new URL(f, base).href);

export const CORE_URL = base;
/** a core module loaded on demand (the browser of the ComfyUI conversion) */
export const coreImport = at;
export const [keystore, runtime, outcome, mcpClient, castCore, takewin, providers] = await Promise.all([
  at('keystore.mjs'), at('providers/runtime.mjs'), at('providers/outcome.mjs'), at('providers/mcp-client.mjs'),
  at('cast-core.js'), at('takewin.mjs'), at('providers/index.mjs'),
]);
