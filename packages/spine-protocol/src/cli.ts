#!/usr/bin/env node
import { JsonFileSpineStore } from "./jsonFileSpineStore.js";
import {
  cancelJob,
  claimJob,
  completeJob,
  createJobSpine,
  failJob,
  heartbeatJob,
  pauseJob,
  progressJob,
  redirectJob,
  reduceJobState,
  replayJob,
  replaceJobOutput,
  resumeJob,
} from "./index.js";

type Args = Record<string, string | boolean>;

const parseArgs = (argv: string[]): Args => {
  const args: Args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a) continue;
    if (!a.startsWith("--")) continue;

    const [k, rawV] = a.slice(2).split("=", 2);
    if (!k) continue;

    if (rawV !== undefined) {
      args[k] = rawV;
      continue;
    }

    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[k] = next;
      i++;
      continue;
    }

    args[k] = true;
  }
  return args;
};

const requireString = (args: Args, key: string): string => {
  const v = args[key];
  if (typeof v !== "string" || v.length === 0) {
    throw new Error(`Missing required --${key}`);
  }
  return v;
};

const optionalNumber = (args: Args, key: string): number | undefined => {
  const v = args[key];
  if (v === undefined) return undefined;
  if (typeof v !== "string" || v.length === 0) {
    throw new Error(`Invalid --${key}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid --${key}`);
  }
  return n;
};

const requireNumber = (args: Args, key: string): number => {
  const n = optionalNumber(args, key);
  if (n === undefined) {
    throw new Error(`Missing required --${key}`);
  }
  return n;
};

const optionalJson = (args: Args, key: string): unknown => {
  const v = args[key];
  if (v === undefined) return undefined;
  if (typeof v !== "string") {
    throw new Error(`Invalid --${key}`);
  }
  return JSON.parse(v) as unknown;
};

const getNowMs = (args: Args): number => {
  return optionalNumber(args, "now") ?? Date.now();
};

const getStorePath = (args: Args): string => {
  const fromArgs = args.store;
  if (typeof fromArgs === "string" && fromArgs.length > 0) {
    return fromArgs;
  }

  const fromEnv = process.env.HAPA_SPINE_STORE;
  if (typeof fromEnv === "string" && fromEnv.length > 0) {
    return fromEnv;
  }

  throw new Error("Missing required --store (or set HAPA_SPINE_STORE)");
};

const writeJson = (value: unknown): void => {
  process.stdout.write(JSON.stringify(value, null, 2) + "\n");
};

export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const cmd = argv[0] || "";
  const args = parseArgs(argv.slice(1));

  if (args.help === true || cmd === "" || cmd === "help") {
    process.stdout.write(
      [
        "hapa-spine (spine-protocol)",
        "",
        "Commands:",
        "  job-create --store <store.json> [--spineId <id>] [--createdData <json>] [--requestedData <json>] [--now <ms>]",
        "  job-claim --store <store.json> --spineId <id> --workerId <id> --ttlMs <ms> [--now <ms>]",
        "  job-heartbeat --store <store.json> --spineId <id> --leaseExpiresAt <ms> [--now <ms>]",
        "  job-progress --store <store.json> --spineId <id> --progress <number> [--message <str>] [--now <ms>]",
        "  job-complete --store <store.json> --spineId <id> [--outputs <json>] [--now <ms>]",
        "  job-fail --store <store.json> --spineId <id> [--error <json>] [--now <ms>]",
        "  job-pause --store <store.json> --spineId <id> [--now <ms>]",
        "  job-resume --store <store.json> --spineId <id> [--now <ms>]",
        "  job-cancel --store <store.json> --spineId <id> [--now <ms>]",
        "  job-replay --store <store.json> --spineId <id> [--reason <str>] [--now <ms>]",
        "  job-redirect --store <store.json> --spineId <id> --targetSpineId <id> [--reason <str>] [--now <ms>]",
        "  job-replace-output --store <store.json> --spineId <id> --outputs <json> [--reason <str>] [--now <ms>]",
        "  job-state --store <store.json> --spineId <id> [--now <ms>]",
        "  job-events --store <store.json> --spineId <id>",
        "",
      ].join("\n")
    );
    return;
  }

  try {
    const store = new JsonFileSpineStore(getStorePath(args));

    if (cmd === "job-create") {
      const spineId = typeof args.spineId === "string" ? args.spineId : undefined;
      const createdData = optionalJson(args, "createdData");
      const requestedData = optionalJson(args, "requestedData");
      const nowMs = getNowMs(args);

      const res = await createJobSpine(store, { spineId, createdData, requestedData, nowMs });
      writeJson({ ok: true, spineId: res.spineId });
      return;
    }

    if (cmd === "job-claim") {
      const spineId = requireString(args, "spineId");
      const workerId = requireString(args, "workerId");
      const ttlMs = requireNumber(args, "ttlMs");
      const nowMs = getNowMs(args);

      const res = await claimJob(store, spineId, workerId, ttlMs, nowMs);
      writeJson(res);
      return;
    }

    if (cmd === "job-heartbeat") {
      const spineId = requireString(args, "spineId");
      const leaseExpiresAt = requireNumber(args, "leaseExpiresAt");
      const nowMs = getNowMs(args);

      const event = await heartbeatJob(store, spineId, { leaseExpiresAt, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-progress") {
      const spineId = requireString(args, "spineId");
      const progress = requireNumber(args, "progress");
      const message = typeof args.message === "string" ? args.message : undefined;
      const nowMs = getNowMs(args);

      const event = await progressJob(store, spineId, { progress, message, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-complete") {
      const spineId = requireString(args, "spineId");
      const outputs = optionalJson(args, "outputs");
      const nowMs = getNowMs(args);

      const event = await completeJob(store, spineId, { outputs, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-fail") {
      const spineId = requireString(args, "spineId");
      const error = optionalJson(args, "error");
      const nowMs = getNowMs(args);

      const event = await failJob(store, spineId, { error, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-pause") {
      const spineId = requireString(args, "spineId");
      const nowMs = getNowMs(args);

      const event = await pauseJob(store, spineId, nowMs);
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-resume") {
      const spineId = requireString(args, "spineId");
      const nowMs = getNowMs(args);

      const event = await resumeJob(store, spineId, nowMs);
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-cancel") {
      const spineId = requireString(args, "spineId");
      const nowMs = getNowMs(args);

      const event = await cancelJob(store, spineId, nowMs);
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-replay") {
      const spineId = requireString(args, "spineId");
      const reason = typeof args.reason === "string" ? args.reason : undefined;
      const nowMs = getNowMs(args);

      const event = await replayJob(store, spineId, { reason, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-redirect") {
      const spineId = requireString(args, "spineId");
      const targetSpineId = requireString(args, "targetSpineId");
      const reason = typeof args.reason === "string" ? args.reason : undefined;
      const nowMs = getNowMs(args);

      const event = await redirectJob(store, spineId, { targetSpineId, reason, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-replace-output") {
      const spineId = requireString(args, "spineId");
      const outputs = optionalJson(args, "outputs");
      if (outputs === undefined) {
        throw new Error("Missing required --outputs");
      }
      const reason = typeof args.reason === "string" ? args.reason : undefined;
      const nowMs = getNowMs(args);

      const event = await replaceJobOutput(store, spineId, { outputs, reason, nowMs });
      writeJson({ ok: true, event });
      return;
    }

    if (cmd === "job-state") {
      const spineId = requireString(args, "spineId");
      const nowMs = getNowMs(args);

      const events = await store.readEvents(spineId);
      const state = reduceJobState(events, nowMs);
      writeJson({ ok: true, state });
      return;
    }

    if (cmd === "job-events") {
      const spineId = requireString(args, "spineId");

      const events = await store.readEvents(spineId);
      writeJson({ ok: true, events });
      return;
    }

    throw new Error(`Unknown command: ${cmd}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    writeJson({ ok: false, error: message });
    process.exitCode = 1;
  }
}

await main();
