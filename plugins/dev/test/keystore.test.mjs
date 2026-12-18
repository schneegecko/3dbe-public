// The secret store: nothing in the project folder, and on Windows nothing readable in the file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-keys-'));
process.env.STREET_POV_CONFIG_DIR = dir; delete process.env.TEIN_API_KEY;
const ks = await import('../../../keystore.mjs');
const SECRET = 'sk_test_' + 'ab12'.repeat(16);
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('JSON blobs (sign-in tokens) round-trip', async () => {
  process.env.KEY_STORE = 'plain'; ks._resetCacheForTests();
  await ks.setJson('higgsfield', { access_token: 'a', client: { id: 'c' } }); ks._resetCacheForTests();
  assert.deepEqual(await ks.getJson('higgsfield'), { access_token: 'a', client: { id: 'c' } }); await ks.delSecret('higgsfield');
});

