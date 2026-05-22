import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import * as path from "node:path";

import type { AppendableSpineEvent, SpineId, SpineStore, StoredSpineEvent } from "./spineStore.js";

type Listener = (event: StoredSpineEvent) => void;

type JsonFileSpineStoreData = {
  spines: Record<string, StoredSpineEvent[]>;
};

function randomId(prefix: string): string {
  const rnd = Math.random().toString(16).slice(2);
  return `${prefix}_${Date.now().toString(16)}_${rnd}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export class JsonFileSpineStore implements SpineStore {
  private listenersBySpine = new Map<SpineId, Set<Listener>>();

  constructor(private filePath: string) {}

  private async readAll(): Promise<JsonFileSpineStoreData> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as unknown;

      if (!isRecord(parsed)) {
        return { spines: {} };
      }

      const spines = parsed.spines;
      if (!isRecord(spines)) {
        return { spines: {} };
      }

      return { spines: spines as Record<string, StoredSpineEvent[]> };
    } catch (err) {
      if (err && typeof err === "object" && (err as { code?: string }).code === "ENOENT") {
        return { spines: {} };
      }
      throw err;
    }
  }

  private async writeAll(data: JsonFileSpineStoreData): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });

    const tmpPath = `${this.filePath}.tmp_${process.pid}_${Date.now()}`;
    await writeFile(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
    await rename(tmpPath, this.filePath);
  }

  async createSpine(params?: { spineId?: SpineId }): Promise<{ spineId: SpineId }> {
    const spineId = params?.spineId ?? randomId("spine");

    const data = await this.readAll();
    if (data.spines[spineId]) {
      throw new Error(`spine already exists: ${spineId}`);
    }

    data.spines[spineId] = [];
    await this.writeAll(data);

    return { spineId };
  }

  async appendEvent<TType extends string, TData>(
    spineId: SpineId,
    event: AppendableSpineEvent<TType, TData>
  ): Promise<StoredSpineEvent<TType, TData>> {
    const data = await this.readAll();
    const events = data.spines[spineId];

    if (!events) {
      throw new Error(`spine not found: ${spineId}`);
    }

    const stored: StoredSpineEvent<TType, TData> = {
      type: event.type,
      ts: event.ts,
      data: event.data,
      seq: events.length,
    };

    events.push(stored as unknown as StoredSpineEvent);
    data.spines[spineId] = events;

    await this.writeAll(data);

    const listeners = this.listenersBySpine.get(spineId);
    if (listeners) {
      for (const listener of listeners) {
        listener(stored as unknown as StoredSpineEvent);
      }
    }

    return stored;
  }

  async readEvents(spineId: SpineId): Promise<StoredSpineEvent[]> {
    const data = await this.readAll();
    const events = data.spines[spineId];

    if (!events) {
      throw new Error(`spine not found: ${spineId}`);
    }

    return [...events];
  }

  subscribe(spineId: SpineId, onEvent: (event: StoredSpineEvent) => void): () => void {
    let listeners = this.listenersBySpine.get(spineId);
    if (!listeners) {
      listeners = new Set();
      this.listenersBySpine.set(spineId, listeners);
    }

    listeners.add(onEvent);

    return () => {
      listeners?.delete(onEvent);
    };
  }
}
