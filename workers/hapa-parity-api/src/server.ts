import { Buffer } from 'node:buffer';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import {
  buildHapaHandoffZip,
  exportLibraryItemsToHapaZip,
  prepareForgeExportContextFromZipBytes,
  validateForgeExportContext,
  type LibraryItem,
} from '@hapa/hapa-port-schema';

import {
  InMemorySpineStore,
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
  type SpineStore,
} from '@hapa/spine-protocol';

import { JsonFileSpineStore } from '@hapa/spine-protocol/jsonFileSpineStore';

type Json = Record<string, unknown>;

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MEMORY_STORES = new Map<string, InMemorySpineStore>();

function getNowMs(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim().length > 0) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return Date.now();
}

function resolveSpineStore(body: any): SpineStore {
  const storePath = body?.storePath;
  if (typeof storePath === 'string' && storePath.trim().length > 0) {
    return new JsonFileSpineStore(storePath);
  }

  const storeId = typeof body?.storeId === 'string' && body.storeId.trim().length > 0 ? body.storeId : 'default';
  let store = MEMORY_STORES.get(storeId);
  if (!store) {
    store = new InMemorySpineStore();
    MEMORY_STORES.set(storeId, store);
  }
  return store;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks as unknown as Uint8Array[]);
}

async function readJson(req: IncomingMessage): Promise<any> {
  const raw = await readBody(req);
  if (raw.length === 0) return {};
  try {
    return JSON.parse(raw.toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
}

function writeJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value, null, 2);
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('content-length', Buffer.byteLength(body));
  res.end(body);
}

function notFound(res: ServerResponse): void {
  writeJson(res, 404, { ok: false, error: 'not_found' });
}

function methodNotAllowed(res: ServerResponse): void {
  writeJson(res, 405, { ok: false, error: 'method_not_allowed' });
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function bytesFromBase64(s: string): Uint8Array {
  const buf = Buffer.from(s, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function base64FromBytes(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return base64FromBytes(bytes);
}

function ok(res: ServerResponse, value: Json): void {
  writeJson(res, 200, { ok: true, ...value });
}

function fail(res: ServerResponse, status: number, message: string): void {
  writeJson(res, status, { ok: false, error: message });
}

export function createParityApiServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/health') {
        ok(res, { service: '@hapa/hapa-parity-api' });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/hapa-port/export') {
        const body = await readJson(req);
        if (!isRecord(body) || !Array.isArray(body.items)) {
          fail(res, 400, 'invalid_body');
          return;
        }

        const items = body.items as LibraryItem[];
        const forgeBlob = await exportLibraryItemsToHapaZip(items);
        const forgeBytes = new Uint8Array(await forgeBlob.arrayBuffer());
        const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);

        ok(res, {
          forgeZipBase64: base64FromBytes(forgeBytes),
          wrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/hapa-port/validate-forge') {
        const body = await readJson(req);
        const b64 = body?.forgeZipBase64;
        if (typeof b64 !== 'string' || b64.length === 0) {
          fail(res, 400, 'missing_forgeZipBase64');
          return;
        }

        const forgeBytes = bytesFromBase64(b64);
        const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
        const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

        ok(res, {
          wrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
          validation,
          portableBundlesById,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/hapa-port/forge-to-handoff') {
        const body = await readJson(req);
        const b64 = body?.forgeZipBase64;
        if (typeof b64 !== 'string' || b64.length === 0) {
          fail(res, 400, 'missing_forgeZipBase64');
          return;
        }

        const computeSha256 = body?.computeSha256 === true || body?.computeSha256 === 'true';
        const forgeBytes = bytesFromBase64(b64);

        const ctx = prepareForgeExportContextFromZipBytes(forgeBytes);
        const { portableBundlesById, validation } = await validateForgeExportContext(ctx);

        const handoff = await buildHapaHandoffZip({
          exportFiles: ctx.exportFiles,
          exportWrapPrefix: ctx.wrapPrefix,
          exportManifest: ctx.exportManifest,
          portableBundlesById,
          computeSha256,
        });

        ok(res, {
          validation,
          manifest: handoff.manifest,
          handoffZipBase64: await blobToBase64(handoff.blob),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/store-reset') {
        const body = await readJson(req);
        const storeId = typeof body?.storeId === 'string' && body.storeId.trim().length > 0 ? body.storeId : 'default';
        MEMORY_STORES.delete(storeId);
        ok(res, { storeId });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-create') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = typeof body?.spineId === 'string' ? body.spineId : undefined;
        const createdData = body?.createdData;
        const requestedData = body?.requestedData;
        const nowMs = getNowMs(body?.nowMs);

        const result = await createJobSpine(store, { spineId, createdData, requestedData, nowMs });
        ok(res, { spineId: result.spineId });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-claim') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const workerId = body?.workerId;
        const ttlMs = body?.ttlMs;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }
        if (typeof workerId !== 'string' || workerId.length === 0) {
          fail(res, 400, 'missing_workerId');
          return;
        }
        if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs)) {
          fail(res, 400, 'missing_ttlMs');
          return;
        }

        const result = await claimJob(store, spineId, workerId, ttlMs, nowMs);
        writeJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-heartbeat') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const leaseExpiresAt = body?.leaseExpiresAt;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }
        if (typeof leaseExpiresAt !== 'number' || !Number.isFinite(leaseExpiresAt)) {
          fail(res, 400, 'missing_leaseExpiresAt');
          return;
        }

        const event = await heartbeatJob(store, spineId, { leaseExpiresAt, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-progress') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const progress = body?.progress;
        const message = typeof body?.message === 'string' ? body.message : undefined;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }
        if (typeof progress !== 'number' || !Number.isFinite(progress)) {
          fail(res, 400, 'missing_progress');
          return;
        }

        const event = await progressJob(store, spineId, { progress, message, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-complete') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const outputs = body?.outputs;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await completeJob(store, spineId, { outputs, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-fail') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const error = body?.error;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await failJob(store, spineId, { error, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-pause') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await pauseJob(store, spineId, nowMs);
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-resume') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await resumeJob(store, spineId, nowMs);
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-cancel') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await cancelJob(store, spineId, nowMs);
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-replay') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const reason = typeof body?.reason === 'string' ? body.reason : undefined;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        const event = await replayJob(store, spineId, { reason, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-redirect') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const targetSpineId = body?.targetSpineId;
        const reason = typeof body?.reason === 'string' ? body.reason : undefined;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }
        if (typeof targetSpineId !== 'string' || targetSpineId.length === 0) {
          fail(res, 400, 'missing_targetSpineId');
          return;
        }

        const event = await redirectJob(store, spineId, { targetSpineId, reason, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-replace-output') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const outputs = body?.outputs;
        const reason = typeof body?.reason === 'string' ? body.reason : undefined;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }
        if (outputs === undefined) {
          fail(res, 400, 'missing_outputs');
          return;
        }

        const event = await replaceJobOutput(store, spineId, { outputs, reason, nowMs });
        ok(res, { event });
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-state') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        const nowMs = getNowMs(body?.nowMs);

        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        try {
          const events = await store.readEvents(spineId);
          const state = reduceJobState(events, nowMs);
          ok(res, { state });
          return;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          fail(res, 404, message);
          return;
        }
      }

      if (req.method === 'POST' && pathname === '/v1/spine/job-events') {
        const body = await readJson(req);
        const store = resolveSpineStore(body);

        const spineId = body?.spineId;
        if (typeof spineId !== 'string' || spineId.length === 0) {
          fail(res, 400, 'missing_spineId');
          return;
        }

        try {
          const events = await store.readEvents(spineId);
          ok(res, { events });
          return;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          fail(res, 404, message);
          return;
        }
      }

      if (req.method === 'GET') {
        notFound(res);
        return;
      }

      if (req.method === 'POST') {
        notFound(res);
        return;
      }

      methodNotAllowed(res);
    } catch (err) {
      if (err instanceof HttpError) {
        fail(res, err.status, err.message);
        return;
      }

      const message = err instanceof Error ? err.message : String(err);
      fail(res, 500, message);
    }
  });
}
