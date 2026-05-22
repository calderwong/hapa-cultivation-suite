import type { StoredSpineEvent } from "./spineStore.js";
import { HSJP_EVENT_TYPES, type JobState } from "./hsjp.js";

export function reduceJobState(events: StoredSpineEvent[], nowMs: number): JobState {
  let state: JobState = { status: "created" };

  for (const event of events) {
    switch (event.type) {
      case HSJP_EVENT_TYPES.JOB_CREATED:
        state = { status: "created" };
        break;
      case HSJP_EVENT_TYPES.JOB_REQUESTED:
        state = { ...state, status: "requested" };
        break;
      case HSJP_EVENT_TYPES.JOB_CLAIMED: {
        const data = event.data as { workerId?: string; leaseExpiresAt?: number };
        state = {
          ...state,
          status: "claimed",
          workerId: data.workerId,
          leaseExpiresAt: data.leaseExpiresAt,
        };
        break;
      }
      case HSJP_EVENT_TYPES.JOB_HEARTBEAT: {
        const data = event.data as { leaseExpiresAt?: number };
        state = {
          ...state,
          leaseExpiresAt: data.leaseExpiresAt ?? state.leaseExpiresAt,
        };
        break;
      }
      case HSJP_EVENT_TYPES.JOB_PROGRESS: {
        const data = event.data as { progress?: number };
        state = {
          ...state,
          status: state.status === "paused" ? "paused" : "running",
          progress: data.progress ?? state.progress,
        };
        break;
      }
      case HSJP_EVENT_TYPES.JOB_PAUSED:
        state = { ...state, status: "paused" };
        break;
      case HSJP_EVENT_TYPES.JOB_RESUMED:
        state = { ...state, status: "running" };
        break;
      case HSJP_EVENT_TYPES.JOB_COMPLETED:
        state = { ...state, status: "completed", outputs: (event.data as any)?.outputs ?? event.data };
        break;
      case HSJP_EVENT_TYPES.JOB_FAILED:
        state = { ...state, status: "failed", error: (event.data as any)?.error ?? event.data };
        break;
      case HSJP_EVENT_TYPES.JOB_CANCELED:
        state = { ...state, status: "canceled" };
        break;
      case HSJP_EVENT_TYPES.JOB_REDIRECTED: {
        const data = event.data as { targetSpineId?: string; reason?: string };
        state = {
          ...state,
          status: "redirected",
          redirectedTo: data.targetSpineId,
          redirectReason: data.reason,
        };
        break;
      }
      case HSJP_EVENT_TYPES.JOB_REPLAYED:
        state = { status: "requested" };
        break;
      case HSJP_EVENT_TYPES.JOB_REPLACED_OUTPUT: {
        const data = event.data as { outputs?: unknown };
        state = { ...state, outputs: data.outputs };
        break;
      }
      default:
        break;
    }
  }

  const isLeaseExpired =
    state.leaseExpiresAt !== undefined &&
    nowMs > state.leaseExpiresAt &&
    state.status !== "completed" &&
    state.status !== "failed" &&
    state.status !== "canceled" &&
    state.status !== "redirected";

  return { ...state, isLeaseExpired };
}
