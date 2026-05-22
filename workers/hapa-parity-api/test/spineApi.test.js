import test from 'node:test';
import assert from 'node:assert/strict';

import { mkdtemp, rm } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { reduceJobState } from '@hapa/spine-protocol';

import { startServer } from '../dist/index.js';

async function postJson(url, pathname, body) {
  const res = await fetch(`${url}${pathname}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await res.text();
  const json = text.length ? JSON.parse(text) : null;
  return { status: res.status, json };
}

test('hapa-parity-api: spine lifecycle + state matches reduceJobState (file store)', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_spine_api_test_'));
  const storePath = path.join(tmpDir, 'store.json');

  const now = 1_700_000_000_000;

  try {
    const createRes = await postJson(instance.url, '/v1/spine/job-create', {
      storePath,
      spineId: 'job_1',
      nowMs: now,
    });
    assert.equal(createRes.status, 200);
    assert.equal(createRes.json?.ok, true);
    assert.equal(createRes.json?.spineId, 'job_1');

    const claimRes = await postJson(instance.url, '/v1/spine/job-claim', {
      storePath,
      spineId: 'job_1',
      workerId: 'worker_a',
      ttlMs: 1000,
      nowMs: now + 1,
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.json?.ok, true);

    await postJson(instance.url, '/v1/spine/job-progress', {
      storePath,
      spineId: 'job_1',
      progress: 0.5,
      nowMs: now + 2,
    });

    await postJson(instance.url, '/v1/spine/job-complete', {
      storePath,
      spineId: 'job_1',
      outputs: { result: 123 },
      nowMs: now + 3,
    });

    const stateRes = await postJson(instance.url, '/v1/spine/job-state', {
      storePath,
      spineId: 'job_1',
      nowMs: now + 4,
    });
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.json?.ok, true);
    assert.equal(stateRes.json?.state?.status, 'completed');
    assert.deepEqual(stateRes.json?.state?.outputs, { result: 123 });

    const eventsRes = await postJson(instance.url, '/v1/spine/job-events', {
      storePath,
      spineId: 'job_1',
    });
    assert.equal(eventsRes.status, 200);
    assert.equal(eventsRes.json?.ok, true);
    assert.ok(Array.isArray(eventsRes.json?.events));

    const libState = reduceJobState(eventsRes.json.events, now + 4);
    assert.deepEqual(stateRes.json.state, libState);
  } finally {
    await instance.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('hapa-parity-api: spine redirect makes job terminal (memory store)', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  const now = 1_700_000_000_000;

  try {
    await postJson(instance.url, '/v1/spine/store-reset', { storeId: 's1' });

    await postJson(instance.url, '/v1/spine/job-create', { storeId: 's1', spineId: 'job_a', nowMs: now });
    await postJson(instance.url, '/v1/spine/job-create', { storeId: 's1', spineId: 'job_b', nowMs: now + 1 });

    const redirectRes = await postJson(instance.url, '/v1/spine/job-redirect', {
      storeId: 's1',
      spineId: 'job_a',
      targetSpineId: 'job_b',
      reason: 'moved',
      nowMs: now + 2,
    });

    assert.equal(redirectRes.status, 200);
    assert.equal(redirectRes.json?.ok, true);

    const stateRes = await postJson(instance.url, '/v1/spine/job-state', {
      storeId: 's1',
      spineId: 'job_a',
      nowMs: now + 3,
    });

    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.json?.ok, true);
    assert.equal(stateRes.json?.state?.status, 'redirected');
    assert.equal(stateRes.json?.state?.redirectedTo, 'job_b');
    assert.equal(stateRes.json?.state?.redirectReason, 'moved');

    const claimRes = await postJson(instance.url, '/v1/spine/job-claim', {
      storeId: 's1',
      spineId: 'job_a',
      workerId: 'worker_x',
      ttlMs: 1000,
      nowMs: now + 4,
    });

    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.json?.ok, false);
    assert.equal(claimRes.json?.reason, 'terminal');
  } finally {
    await instance.close();
  }
});
