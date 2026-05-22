import type { AppendableSpineEvent, SpineId, SpineStore, StoredSpineEvent } from "./spineStore.js";
import { HSJP_EVENT_TYPES } from "./hsjp.js";
import { reduceJobState } from "./jobState.js";

export type ClaimResult =
  | { ok: true; event: StoredSpineEvent }
  | { ok: false; reason: "not_found" | "terminal" | "paused" | "claimed" };

export async function createJobSpine(
  store: SpineStore,
  params: {
    spineId?: SpineId;
    createdData?: unknown;
    requestedData?: unknown;
    nowMs: number;
  }
): Promise<{ spineId: SpineId }> {
  const { spineId } = await store.createSpine({ spineId: params.spineId });

  const created: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_CREATED, unknown> = {
    type: HSJP_EVENT_TYPES.JOB_CREATED,
    ts: params.nowMs,
    data: params.createdData,
  };
  await store.appendEvent(spineId, created);

  const requested: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_REQUESTED, unknown> = {
    type: HSJP_EVENT_TYPES.JOB_REQUESTED,
    ts: params.nowMs,
    data: params.requestedData,
  };
  await store.appendEvent(spineId, requested);

  return { spineId };
}

export async function claimJob(
  store: SpineStore,
  spineId: SpineId,
  workerId: string,
  ttlMs: number,
  nowMs: number
): Promise<ClaimResult> {
  let events: StoredSpineEvent[];
  try {
    events = await store.readEvents(spineId);
  } catch {
    return { ok: false, reason: "not_found" };
  }

  const state = reduceJobState(events, nowMs);

  if (
    state.status === "completed" ||
    state.status === "failed" ||
    state.status === "canceled" ||
    state.status === "redirected"
  ) {
    return { ok: false, reason: "terminal" };
  }

  if (state.status === "paused") {
    return { ok: false, reason: "paused" };
  }

  if (state.workerId && !state.isLeaseExpired) {
    return { ok: false, reason: "claimed" };
  }

  const leaseExpiresAt = nowMs + ttlMs;

  const event: AppendableSpineEvent<
    typeof HSJP_EVENT_TYPES.JOB_CLAIMED,
    { workerId: string; leaseExpiresAt: number }
  > = {
    type: HSJP_EVENT_TYPES.JOB_CLAIMED,
    ts: nowMs,
    data: { workerId, leaseExpiresAt },
  };

  const stored = await store.appendEvent(spineId, event);
  return { ok: true, event: stored };
}

export async function heartbeatJob(
  store: SpineStore,
  spineId: SpineId,
  params: { leaseExpiresAt: number; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_HEARTBEAT, { leaseExpiresAt: number }> = {
    type: HSJP_EVENT_TYPES.JOB_HEARTBEAT,
    ts: params.nowMs,
    data: { leaseExpiresAt: params.leaseExpiresAt },
  };

  return store.appendEvent(spineId, event);
}

export async function progressJob(
  store: SpineStore,
  spineId: SpineId,
  params: { progress: number; message?: string; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<
    typeof HSJP_EVENT_TYPES.JOB_PROGRESS,
    { progress: number; message?: string }
  > = {
    type: HSJP_EVENT_TYPES.JOB_PROGRESS,
    ts: params.nowMs,
    data: { progress: params.progress, message: params.message },
  };

  return store.appendEvent(spineId, event);
}

export async function completeJob(
  store: SpineStore,
  spineId: SpineId,
  params: { outputs?: unknown; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_COMPLETED, { outputs?: unknown }> = {
    type: HSJP_EVENT_TYPES.JOB_COMPLETED,
    ts: params.nowMs,
    data: { outputs: params.outputs },
  };

  return store.appendEvent(spineId, event);
}

export async function failJob(
  store: SpineStore,
  spineId: SpineId,
  params: { error?: unknown; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_FAILED, { error?: unknown }> = {
    type: HSJP_EVENT_TYPES.JOB_FAILED,
    ts: params.nowMs,
    data: { error: params.error },
  };

  return store.appendEvent(spineId, event);
}

export async function pauseJob(store: SpineStore, spineId: SpineId, nowMs: number): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_PAUSED, {}> = {
    type: HSJP_EVENT_TYPES.JOB_PAUSED,
    ts: nowMs,
    data: {},
  };

  return store.appendEvent(spineId, event);
}

export async function resumeJob(store: SpineStore, spineId: SpineId, nowMs: number): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_RESUMED, {}> = {
    type: HSJP_EVENT_TYPES.JOB_RESUMED,
    ts: nowMs,
    data: {},
  };

  return store.appendEvent(spineId, event);
}

export async function cancelJob(store: SpineStore, spineId: SpineId, nowMs: number): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_CANCELED, {}> = {
    type: HSJP_EVENT_TYPES.JOB_CANCELED,
    ts: nowMs,
    data: {},
  };

  return store.appendEvent(spineId, event);
}

export async function replayJob(
  store: SpineStore,
  spineId: SpineId,
  params: { reason?: string; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<typeof HSJP_EVENT_TYPES.JOB_REPLAYED, { reason?: string }> = {
    type: HSJP_EVENT_TYPES.JOB_REPLAYED,
    ts: params.nowMs,
    data: { reason: params.reason },
  };

  return store.appendEvent(spineId, event);
}

export async function redirectJob(
  store: SpineStore,
  spineId: SpineId,
  params: { targetSpineId: SpineId; reason?: string; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<
    typeof HSJP_EVENT_TYPES.JOB_REDIRECTED,
    { targetSpineId: SpineId; reason?: string }
  > = {
    type: HSJP_EVENT_TYPES.JOB_REDIRECTED,
    ts: params.nowMs,
    data: { targetSpineId: params.targetSpineId, reason: params.reason },
  };

  return store.appendEvent(spineId, event);
}

export async function replaceJobOutput(
  store: SpineStore,
  spineId: SpineId,
  params: { outputs: unknown; reason?: string; nowMs: number }
): Promise<StoredSpineEvent> {
  const event: AppendableSpineEvent<
    typeof HSJP_EVENT_TYPES.JOB_REPLACED_OUTPUT,
    { outputs: unknown; reason?: string }
  > = {
    type: HSJP_EVENT_TYPES.JOB_REPLACED_OUTPUT,
    ts: params.nowMs,
    data: { outputs: params.outputs, reason: params.reason },
  };

  return store.appendEvent(spineId, event);
}
