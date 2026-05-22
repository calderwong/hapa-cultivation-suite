export const HSJP_EVENT_TYPES = {
  JOB_CREATED: "JOB/CREATED",
  JOB_REQUESTED: "JOB/REQUESTED",
  JOB_CLAIMED: "JOB/CLAIMED",
  JOB_HEARTBEAT: "JOB/HEARTBEAT",
  JOB_PROGRESS: "JOB/PROGRESS",
  JOB_COMPLETED: "JOB/COMPLETED",
  JOB_FAILED: "JOB/FAILED",
  JOB_PAUSED: "JOB/PAUSED",
  JOB_RESUMED: "JOB/RESUMED",
  JOB_CANCELED: "JOB/CANCELED",
  JOB_REDIRECTED: "JOB/REDIRECTED",
  JOB_REPLAYED: "JOB/REPLAYED",
  JOB_REPLACED_OUTPUT: "JOB/REPLACED_OUTPUT"
} as const;

export type HSJPEventType = (typeof HSJP_EVENT_TYPES)[keyof typeof HSJP_EVENT_TYPES];

export type JobStatus =
  | "created"
  | "requested"
  | "claimed"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "canceled"
  | "redirected";

export type JobState = {
  status: JobStatus;
  workerId?: string;
  leaseExpiresAt?: number;
  isLeaseExpired?: boolean;
  progress?: number;
  outputs?: unknown;
  error?: unknown;
  redirectedTo?: string;
  redirectReason?: string;
};
