import test from 'node:test';
import assert from 'node:assert/strict';

import { startServer } from '../dist/index.js';

async function postRaw(url, pathname, body, headers) {
  const res = await fetch(`${url}${pathname}`, {
    method: 'POST',
    headers: headers ?? {},
    body,
  });
  const text = await res.text();
  const json = text.length ? JSON.parse(text) : null;
  return { status: res.status, json };
}

async function postJson(url, pathname, body) {
  return postRaw(url, pathname, JSON.stringify(body ?? {}), { 'content-type': 'application/json' });
}

test('hapa-parity-api: contract: /health returns ok + service', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await fetch(`${instance.url}/health`);
    const json = await res.json();

    assert.equal(res.status, 200);
    assert.equal(json?.ok, true);
    assert.equal(json?.service, '@hapa/hapa-parity-api');
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: more missing required fields return 400 w/ specific error', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const heartbeat = await postJson(instance.url, '/v1/spine/job-heartbeat', {
      storeId: 's1',
      spineId: 'job_1',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(heartbeat.status, 400);
    assert.deepEqual(heartbeat.json, { ok: false, error: 'missing_leaseExpiresAt' });

    const progress = await postJson(instance.url, '/v1/spine/job-progress', {
      storeId: 's1',
      spineId: 'job_1',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(progress.status, 400);
    assert.deepEqual(progress.json, { ok: false, error: 'missing_progress' });

    const redirect = await postJson(instance.url, '/v1/spine/job-redirect', {
      storeId: 's1',
      spineId: 'job_1',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(redirect.status, 400);
    assert.deepEqual(redirect.json, { ok: false, error: 'missing_targetSpineId' });

    const replaceOutput = await postJson(instance.url, '/v1/spine/job-replace-output', {
      storeId: 's1',
      spineId: 'job_1',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(replaceOutput.status, 400);
    assert.deepEqual(replaceOutput.json, { ok: false, error: 'missing_outputs' });

    const forgeToHandoff = await postJson(instance.url, '/v1/hapa-port/forge-to-handoff', {
      computeSha256: false,
    });

    assert.equal(forgeToHandoff.status, 400);
    assert.deepEqual(forgeToHandoff.json, { ok: false, error: 'missing_forgeZipBase64' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: GET unknown path returns 404 not_found', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await fetch(`${instance.url}/nope`);
    const json = await res.json();

    assert.equal(res.status, 404);
    assert.deepEqual(json, { ok: false, error: 'not_found' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: invalid JSON returns 400 invalid_json', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await postRaw(instance.url, '/v1/spine/job-create', '{', {
      'content-type': 'application/json',
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.json, { ok: false, error: 'invalid_json' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: wrong method returns 405 method_not_allowed', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await fetch(`${instance.url}/v1/spine/job-create`, { method: 'PUT' });
    const json = await res.json();

    assert.equal(res.status, 405);
    assert.deepEqual(json, { ok: false, error: 'method_not_allowed' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: missing required fields return 400 w/ specific error', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const claim = await postJson(instance.url, '/v1/spine/job-claim', {
      storeId: 's1',
      // spineId missing
      workerId: 'w1',
      ttlMs: 1000,
      nowMs: 1_700_000_000_000,
    });

    assert.equal(claim.status, 400);
    assert.deepEqual(claim.json, { ok: false, error: 'missing_spineId' });

    const validate = await postJson(instance.url, '/v1/hapa-port/validate-forge', {
      // forgeZipBase64 missing
    });

    assert.equal(validate.status, 400);
    assert.deepEqual(validate.json, { ok: false, error: 'missing_forgeZipBase64' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: POST unknown path returns 404 not_found', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await postJson(instance.url, '/v1/nope', { a: 1 });

    assert.equal(res.status, 404);
    assert.deepEqual(res.json, { ok: false, error: 'not_found' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: hapa-port export invalid body returns 400 invalid_body', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await postJson(instance.url, '/v1/hapa-port/export', {});

    assert.equal(res.status, 400);
    assert.deepEqual(res.json, { ok: false, error: 'invalid_body' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: spine job-claim missing workerId returns 400 missing_workerId', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await postJson(instance.url, '/v1/spine/job-claim', {
      storeId: 's1',
      spineId: 'job_1',
      ttlMs: 1000,
      nowMs: 1_700_000_000_000,
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.json, { ok: false, error: 'missing_workerId' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: spine job-claim missing ttlMs returns 400 missing_ttlMs', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    const res = await postJson(instance.url, '/v1/spine/job-claim', {
      storeId: 's1',
      spineId: 'job_1',
      workerId: 'w1',
      ttlMs: '1000',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(res.status, 400);
    assert.deepEqual(res.json, { ok: false, error: 'missing_ttlMs' });
  } finally {
    await instance.close();
  }
});

test('hapa-parity-api: contract: unknown spine state returns 404 spine not found error', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });

  try {
    await postJson(instance.url, '/v1/spine/store-reset', { storeId: 's1' });

    const res = await postJson(instance.url, '/v1/spine/job-state', {
      storeId: 's1',
      spineId: 'job_missing',
      nowMs: 1_700_000_000_000,
    });

    assert.equal(res.status, 404);
    assert.deepEqual(res.json, { ok: false, error: 'spine not found: job_missing' });
  } finally {
    await instance.close();
  }
});
