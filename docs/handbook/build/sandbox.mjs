// Starts 3DBE in a sandbox for the handbook pictures.
//   node docs/handbook/build/sandbox.mjs            -> page http://localhost:5821, helper :5822
//
// The sandbox never touches your own work or keys:
//   - drafts, assets (characters) and the key store live in a temporary folder (S3DBE_TEST=1 turns those folders on)
//   - paid sending is locked off (TEIN_SEND=0) and every provider call is switched off (TEIN_NETWORK=0)
//   - scenes come from projects/ of this copy; the picture script only reads them
//   - no plugin is loaded (S3DBE_NO_PLUGINS=1): the pictures show the core edition
// Stop it with Ctrl+C. The temporary folder is %TEMP%\3dbe-handbook (or SANDBOX_DIR).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BOX = process.env.SANDBOX_DIR || path.join(os.tmpdir(), '3dbe-handbook');
const PORT = process.env.PORT || '5821', BPORT = process.env.BRIDGE_PORT || '5822';
for (const d of ['drafts', 'characters', 'config']) fs.mkdirSync(path.join(BOX, d), { recursive: true });

const env = { ...process.env, PORT, BRIDGE_PORT: BPORT, TEIN_SEND: '0', TEIN_NETWORK: '0', KEY_STORE: 'file', S3DBE_TEST: '1',
  S3DBE_DRAFTS: path.join(BOX, 'drafts'), S3DBE_CHARACTERS: path.join(BOX, 'characters'), STREET_POV_CONFIG_DIR: path.join(BOX, 'config'),
  S3DBE_NO_PLUGINS: '1' };   // D152: the handbook of the core shows the core edition, without a plugin
delete env.TEIN_API_KEY;   // no key from the environment either
console.log('sandbox folder: ' + BOX + '\npage: http://localhost:' + PORT + '/');
const child = spawn(process.execPath, ['serve.mjs'], { cwd: ROOT, env, stdio: 'inherit' });
const stop = () => { try { child.kill(); } catch (e) {} };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
child.on('exit', (c) => process.exit(c || 0));
