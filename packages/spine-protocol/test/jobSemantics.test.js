import test from 'node:test';
import assert from 'node:assert/strict';

import {
  InMemorySpineStore,
  claimJob,
  completeJob,
  createJobSpine,
  progressJob,
  redirectJob,
  reduceJobState,
  replayJob,
  replaceJobOutput,
} from '../dist/index.js';

test('reduceJobState: redirected is terminal and includes target', async () => {
  const store = new InMemorySpineStore();
  const spineId = 'job_redirect_source';

  await createJobSpine(store, { spineId, nowMs: 0 });
  await claimJob(store, spineId, 'worker_a', 50, 10);
  await progressJob(store, spineId, { progress: 0.5, nowMs: 20 });
  await redirectJob(store, spineId, {
    targetSpineId: 'job_redirect_target',
    reason: 'replay',
    nowMs: 30,
  });

  const events = await store.readEvents(spineId);
  const st = reduceJobState(events, 10_000);

  assert.equal(st.status, 'redirected');
  assert.equal(st.redirectedTo, 'job_redirect_target');
  assert.equal(st.redirectReason, 'replay');
  assert.equal(st.isLeaseExpired, false);
});

test('claimJob: redirected jobs are terminal', async () => {
  const store = new InMemorySpineStore();
  const spineId = 'job_redirect_claim';

  await createJobSpine(store, { spineId, nowMs: 0 });
  await claimJob(store, spineId, 'worker_a', 50, 10);
  await redirectJob(store, spineId, { targetSpineId: 'new_job', reason: 'replay', nowMs: 20 });

  const res = await claimJob(store, spineId, 'worker_b', 50, 30);
  assert.deepEqual(res, { ok: false, reason: 'terminal' });
});

test('replaceJobOutput: overwrites outputs without changing terminal status', async () => {
  const store = new InMemorySpineStore();
  const spineId = 'job_replace_output';

  await createJobSpine(store, { spineId, nowMs: 0 });
  await completeJob(store, spineId, { outputs: { a: 1 }, nowMs: 10 });
  await replaceJobOutput(store, spineId, { outputs: { a: 2 }, reason: 'patch', nowMs: 20 });

  const events = await store.readEvents(spineId);
  const st = reduceJobState(events, 30);

  assert.equal(st.status, 'completed');
  assert.deepEqual(st.outputs, { a: 2 });
});

test('replayJob: resets derived state so job can be re-claimed', async () => {
  const store = new InMemorySpineStore();
  const spineId = 'job_replay';

  await createJobSpine(store, { spineId, nowMs: 0 });
  await claimJob(store, spineId, 'worker_a', 50, 10);
  await completeJob(store, spineId, { outputs: { ok: true }, nowMs: 20 });
  await replayJob(store, spineId, { reason: 'user', nowMs: 30 });

  const st = reduceJobState(await store.readEvents(spineId), 40);

  assert.equal(st.status, 'requested');
  assert.equal(st.outputs, undefined);
  assert.equal(st.workerId, undefined);

  const res = await claimJob(store, spineId, 'worker_b', 50, 50);
  assert.equal(res.ok, true);
});
