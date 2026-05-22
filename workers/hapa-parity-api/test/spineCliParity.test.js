import test from 'node:test';
import assert from 'node:assert/strict';

import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { startServer } from '../dist/index.js';

const execFileAsync = promisify(execFile);

const SPINE_CLI_PATH = fileURLToPath(new URL('../../../packages/spine-protocol/dist/cli.js', import.meta.url));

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

test('hapa-parity-api: spine CLI JSON matches HTTP JSON (file store)', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_spine_cli_parity_'));

  const httpStorePath = path.join(tmpDir, 'store_http.json');
  const cliStorePath = path.join(tmpDir, 'store_cli.json');

  const now = 1_700_000_000_000;

  try {
    const httpCreate = await postJson(instance.url, '/v1/spine/job-create', {
      storePath: httpStorePath,
      spineId: 'job_1',
      nowMs: now,
    });

    assert.equal(httpCreate.status, 200);

    const cliCreateRes = await execFileAsync(
      process.execPath,
      [SPINE_CLI_PATH, 'job-create', '--store', cliStorePath, '--spineId', 'job_1', '--now', String(now)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliCreate = JSON.parse(cliCreateRes.stdout);

    assert.deepEqual(httpCreate.json, cliCreate);

    const httpClaim = await postJson(instance.url, '/v1/spine/job-claim', {
      storePath: httpStorePath,
      spineId: 'job_1',
      workerId: 'worker_a',
      ttlMs: 1000,
      nowMs: now + 1,
    });

    assert.equal(httpClaim.status, 200);

    const cliClaimRes = await execFileAsync(
      process.execPath,
      [
        SPINE_CLI_PATH,
        'job-claim',
        '--store',
        cliStorePath,
        '--spineId',
        'job_1',
        '--workerId',
        'worker_a',
        '--ttlMs',
        '1000',
        '--now',
        String(now + 1),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliClaim = JSON.parse(cliClaimRes.stdout);

    assert.deepEqual(httpClaim.json, cliClaim);

    const httpProgress = await postJson(instance.url, '/v1/spine/job-progress', {
      storePath: httpStorePath,
      spineId: 'job_1',
      progress: 0.5,
      nowMs: now + 2,
    });

    assert.equal(httpProgress.status, 200);

    const cliProgressRes = await execFileAsync(
      process.execPath,
      [
        SPINE_CLI_PATH,
        'job-progress',
        '--store',
        cliStorePath,
        '--spineId',
        'job_1',
        '--progress',
        '0.5',
        '--now',
        String(now + 2),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliProgress = JSON.parse(cliProgressRes.stdout);

    assert.deepEqual(httpProgress.json, cliProgress);

    const httpComplete = await postJson(instance.url, '/v1/spine/job-complete', {
      storePath: httpStorePath,
      spineId: 'job_1',
      outputs: { result: 123 },
      nowMs: now + 3,
    });

    assert.equal(httpComplete.status, 200);

    const cliCompleteRes = await execFileAsync(
      process.execPath,
      [
        SPINE_CLI_PATH,
        'job-complete',
        '--store',
        cliStorePath,
        '--spineId',
        'job_1',
        '--outputs',
        '{"result":123}',
        '--now',
        String(now + 3),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliComplete = JSON.parse(cliCompleteRes.stdout);

    assert.deepEqual(httpComplete.json, cliComplete);

    const httpState = await postJson(instance.url, '/v1/spine/job-state', {
      storePath: httpStorePath,
      spineId: 'job_1',
      nowMs: now + 4,
    });

    assert.equal(httpState.status, 200);

    const cliStateRes = await execFileAsync(
      process.execPath,
      [SPINE_CLI_PATH, 'job-state', '--store', cliStorePath, '--spineId', 'job_1', '--now', String(now + 4)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliState = JSON.parse(cliStateRes.stdout);

    assert.deepEqual(httpState.json, cliState);

    const httpEvents = await postJson(instance.url, '/v1/spine/job-events', {
      storePath: httpStorePath,
      spineId: 'job_1',
    });

    assert.equal(httpEvents.status, 200);

    const cliEventsRes = await execFileAsync(
      process.execPath,
      [SPINE_CLI_PATH, 'job-events', '--store', cliStorePath, '--spineId', 'job_1'],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliEvents = JSON.parse(cliEventsRes.stdout);

    assert.deepEqual(httpEvents.json, cliEvents);
  } finally {
    await instance.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('hapa-parity-api: spine redirect makes job terminal (CLI vs HTTP)', async () => {
  const instance = await startServer({ host: '127.0.0.1', port: 0 });
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_spine_cli_parity_'));

  const httpStorePath = path.join(tmpDir, 'store_http.json');
  const cliStorePath = path.join(tmpDir, 'store_cli.json');

  const now = 1_700_000_000_000;

  try {
    await postJson(instance.url, '/v1/spine/job-create', {
      storePath: httpStorePath,
      spineId: 'job_a',
      nowMs: now,
    });
    await postJson(instance.url, '/v1/spine/job-create', {
      storePath: httpStorePath,
      spineId: 'job_b',
      nowMs: now + 1,
    });

    await execFileAsync(
      process.execPath,
      [SPINE_CLI_PATH, 'job-create', '--store', cliStorePath, '--spineId', 'job_a', '--now', String(now)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    await execFileAsync(
      process.execPath,
      [SPINE_CLI_PATH, 'job-create', '--store', cliStorePath, '--spineId', 'job_b', '--now', String(now + 1)],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const httpRedirect = await postJson(instance.url, '/v1/spine/job-redirect', {
      storePath: httpStorePath,
      spineId: 'job_a',
      targetSpineId: 'job_b',
      reason: 'moved',
      nowMs: now + 2,
    });

    assert.equal(httpRedirect.status, 200);

    const cliRedirectRes = await execFileAsync(
      process.execPath,
      [
        SPINE_CLI_PATH,
        'job-redirect',
        '--store',
        cliStorePath,
        '--spineId',
        'job_a',
        '--targetSpineId',
        'job_b',
        '--reason',
        'moved',
        '--now',
        String(now + 2),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliRedirect = JSON.parse(cliRedirectRes.stdout);

    assert.deepEqual(httpRedirect.json, cliRedirect);

    const httpClaim = await postJson(instance.url, '/v1/spine/job-claim', {
      storePath: httpStorePath,
      spineId: 'job_a',
      workerId: 'worker_x',
      ttlMs: 1000,
      nowMs: now + 3,
    });

    assert.equal(httpClaim.status, 200);

    const cliClaimRes = await execFileAsync(
      process.execPath,
      [
        SPINE_CLI_PATH,
        'job-claim',
        '--store',
        cliStorePath,
        '--spineId',
        'job_a',
        '--workerId',
        'worker_x',
        '--ttlMs',
        '1000',
        '--now',
        String(now + 3),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const cliClaim = JSON.parse(cliClaimRes.stdout);

    assert.deepEqual(httpClaim.json, cliClaim);
  } finally {
    await instance.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
});
