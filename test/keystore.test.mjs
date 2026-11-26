// The secret store: nothing in the project folder, and on Windows nothing readable in the file.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's3dbe-keys-'));
process.env.STREET_POV_CONFIG_DIR = dir; delete process.env.TEIN_API_KEY;
const ks = await import('../keystore.mjs');
const SECRET = 'sk_test_' + 'ab12'.repeat(16);
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('plain store: set, get, delete', async () => {
  process.env.KEY_STORE = 'plain'; ks._resetCacheForTests();
  assert.equal(await ks.getSecret('tein'), null);
  assert.equal(await ks.setSecret('tein', SECRET), 'file'); ks._resetCacheForTests();
  assert.deepEqual(await ks.getSecret('tein'), { value: SECRET, store: 'file' });
  assert.equal(fs.readFileSync(path.join(dir, 'tein-key'), 'utf8').trim(), SECRET);   // the upstream file name
  await ks.delSecret('tein'); ks._resetCacheForTests(); assert.equal(await ks.getSecret('tein'), null);
});
test('an environment variable wins and is never written', async () => {
  process.env.KEY_STORE = 'plain'; ks._resetCacheForTests(); process.env.TEIN_API_KEY = SECRET;
  assert.deepEqual(await ks.getSecret('tein'), { value: SECRET, store: 'env' }); assert.equal(fs.existsSync(path.join(dir, 'tein-key')), false); delete process.env.TEIN_API_KEY;
});
test('bad names are refused', async () => { await assert.rejects(ks.getSecret('../x'), /bad secret name/); await assert.rejects(ks.setSecret('tein', ''), /empty secret/); });

test('Windows: the file is DPAPI-encrypted and an old plain-text key is moved into it', { skip: process.platform !== 'win32' }, async () => {
  delete process.env.KEY_STORE; ks._resetCacheForTests();
  assert.equal(await ks.setSecret('tein', SECRET), 'dpapi');
  const raw = fs.readFileSync(path.join(dir, 'tein.dpapi'), 'utf8'); assert.ok(!raw.includes('sk_test_') && !raw.includes(SECRET.slice(8)) && raw.length > 100);
  assert.ok(!Buffer.from(raw, 'base64').toString('latin1').includes(SECRET.slice(8)), 'the secret must not be readable in the decoded file');
  ks._resetCacheForTests(); assert.deepEqual(await ks.getSecret('tein'), { value: SECRET, store: 'dpapi' });
  await ks.delSecret('tein'); assert.equal(fs.existsSync(path.join(dir, 'tein.dpapi')), false);
  // migration of the plain-text file the upstream version wrote
  fs.writeFileSync(path.join(dir, 'tein-key'), SECRET + '\n'); ks._resetCacheForTests();
  assert.deepEqual(await ks.getSecret('tein'), { value: SECRET, store: 'dpapi' });
  assert.equal(fs.existsSync(path.join(dir, 'tein-key')), false, 'the plain-text file is removed'); assert.equal(fs.existsSync(path.join(dir, 'tein.dpapi')), true);
  await ks.delSecret('tein');
});
