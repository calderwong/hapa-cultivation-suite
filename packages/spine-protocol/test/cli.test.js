import test from 'node:test';
import assert from 'node:assert/strict';

import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { reduceJobState } from '../dist/index.js';

const execFileAsync = promisify(execFile);

test('hapa-spine CLI: lifecycle + state matches reduceJobState', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_spine_cli_test_'));
  const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const storePath = path.join(tmpDir, 'store.json');

  const now = 1_700_000_000_000;

  try {
    const createRes = await execFileAsync(
      process.execPath,
      [cliPath, 'job-create', '--store', storePath, '--spineId', 'job_1', '--now', String(now)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const createJson = JSON.parse(createRes.stdout);
    assert.equal(createJson.ok, true);
    assert.equal(createJson.spineId, 'job_1');

    const claimRes = await execFileAsync(
      process.execPath,
      [
        cliPath,
        'job-claim',
        '--store',
        storePath,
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
    const claimJson = JSON.parse(claimRes.stdout);
    assert.equal(claimJson.ok, true);
    assert.equal(claimJson.event?.type, 'JOB/CLAIMED');

    await execFileAsync(
      process.execPath,
      [cliPath, 'job-progress', '--store', storePath, '--spineId', 'job_1', '--progress', '0.5', '--now', String(now + 2)],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    await execFileAsync(
      process.execPath,
      [
        cliPath,
        'job-complete',
        '--store',
        storePath,
        '--spineId',
        'job_1',
        '--outputs',
        '{"result":123}',
        '--now',
        String(now + 3),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const stateRes = await execFileAsync(
      process.execPath,
      [cliPath, 'job-state', '--store', storePath, '--spineId', 'job_1', '--now', String(now + 4)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const stateJson = JSON.parse(stateRes.stdout);
    assert.equal(stateJson.ok, true);
    assert.equal(stateJson.state?.status, 'completed');
    assert.deepEqual(stateJson.state?.outputs, { result: 123 });

    const storeRaw = await readFile(storePath, 'utf8');
    const storeData = JSON.parse(storeRaw);
    const events = storeData.spines?.job_1;
    assert.ok(Array.isArray(events) && events.length >= 2);

    const libState = reduceJobState(events, now + 4);
    assert.deepEqual(stateJson.state, libState);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('hapa-spine CLI: redirect makes job terminal', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'hapa_spine_cli_test_'));
  const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const storePath = path.join(tmpDir, 'store.json');

  const now = 1_700_000_000_000;

  try {
    await execFileAsync(
      process.execPath,
      [cliPath, 'job-create', '--store', storePath, '--spineId', 'job_a', '--now', String(now)],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    await execFileAsync(
      process.execPath,
      [cliPath, 'job-create', '--store', storePath, '--spineId', 'job_b', '--now', String(now + 1)],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    await execFileAsync(
      process.execPath,
      [
        cliPath,
        'job-redirect',
        '--store',
        storePath,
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

    const stateRes = await execFileAsync(
      process.execPath,
      [cliPath, 'job-state', '--store', storePath, '--spineId', 'job_a', '--now', String(now + 3)],
      { maxBuffer: 10 * 1024 * 1024 }
    );
    const stateJson = JSON.parse(stateRes.stdout);
    assert.equal(stateJson.ok, true);
    assert.equal(stateJson.state?.status, 'redirected');
    assert.equal(stateJson.state?.redirectedTo, 'job_b');
    assert.equal(stateJson.state?.redirectReason, 'moved');

    const claimRes = await execFileAsync(
      process.execPath,
      [
        cliPath,
        'job-claim',
        '--store',
        storePath,
        '--spineId',
        'job_a',
        '--workerId',
        'worker_x',
        '--ttlMs',
        '1000',
        '--now',
        String(now + 4),
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    const claimJson = JSON.parse(claimRes.stdout);
    assert.equal(claimJson.ok, false);
    assert.equal(claimJson.reason, 'terminal');
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
