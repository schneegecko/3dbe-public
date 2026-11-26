// The test helper must only ever talk to the helper process it started itself. Test files run at the same time,
// so a port picked at random could already belong to another file's helper (or to TeamViewer on 5939), and a
// readiness check that accepts any answer then tests the wrong process.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startBridge } from './helpers.mjs';

test('startBridge refuses a port that something else already answers on', async () => {
  const other = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"default":"tein","providers":[]}'); });
  await new Promise((ok) => other.listen(0, '127.0.0.1', ok));
  try {
    await assert.rejects(startBridge({}, { port: other.address().port }), /did not start/);
  } finally { await new Promise((ok) => other.close(ok)); }
});

test('startBridge picks a free port of its own and reaches its own helper', async (t) => {
  const a = await startBridge({ TEIN_NETWORK: '0' }); t.after(a.stop);
  const b = await startBridge({ TEIN_NETWORK: '0' }); t.after(b.stop);
  assert.notEqual(a.port, b.port);
  assert.match(a.log(), new RegExp('draft bridge on http://127\\.0\\.0\\.1:' + a.port));
  assert.equal((await a.api('/api/info')).status, 200);
});
