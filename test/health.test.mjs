import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('a legacy launcher cannot revive Akhlaq after a Hub Stop', async () => {
  const state = await mkdtemp(join(tmpdir(), 'akhlaq-off-'));
  try {
    await mkdir(join(state, 'hub-updates'));
    await writeFile(join(state, 'hub-updates/akhlaq.off'), '');
    const child = spawn(process.execPath, ['server.mjs'], {env: {...process.env, AYCF_STATE_DIR: state}, stdio: 'pipe'});
    const [code] = await once(child, 'exit');
    assert.equal(code, 0);
  } finally {
    await rm(state, {recursive: true, force: true});
  }
});

test('Hub health identifies Akhlaq on the configured port', async () => {
  const reserve = createServer();
  reserve.listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise(resolve => reserve.close(resolve));
  const child = spawn(process.execPath, ['server.mjs'], {env: {...process.env, PORT: String(port)}, stdio: ['ignore', 'pipe', 'pipe']});
  try {
    const ready = await Promise.race([once(child.stdout, 'data'), new Promise((_, reject) => {
      const timer = setTimeout(() => reject(new Error('Server did not become ready')), 5000);
      timer.unref();
    })]);
    const address = ready[0].toString().match(/http:\/\/127\.0\.0\.1:(\d+)/);
    assert.ok(address);
    const response = await fetch(address[0] + '/health');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {ok: true, service: 'akhlaq'});
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
  }
});
