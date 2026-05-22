import type { AppendableSpineEvent, SpineId, SpineStore, StoredSpineEvent } from "./spineStore.js";

type Listener = (event: StoredSpineEvent) => void;

type SpineData = {
  events: StoredSpineEvent[];
  listeners: Set<Listener>;
};

function randomId(prefix: string): string {
  const rnd = Math.random().toString(16).slice(2);
  return `${prefix}_${Date.now().toString(16)}_${rnd}`;
}

export class InMemorySpineStore implements SpineStore {
  private spines = new Map<SpineId, SpineData>();

  async createSpine(params?: { spineId?: SpineId }): Promise<{ spineId: SpineId }> {
    const spineId = params?.spineId ?? randomId("spine");
    if (this.spines.has(spineId)) {
      throw new Error(`spine already exists: ${spineId}`);
    }
    this.spines.set(spineId, { events: [], listeners: new Set() });
    return { spineId };
  }

  async appendEvent<TType extends string, TData>(
    spineId: SpineId,
    event: AppendableSpineEvent<TType, TData>
  ): Promise<StoredSpineEvent<TType, TData>> {
    const spine = this.spines.get(spineId);
    if (!spine) {
      throw new Error(`spine not found: ${spineId}`);
    }

    const stored: StoredSpineEvent<TType, TData> = {
      type: event.type,
      ts: event.ts,
      data: event.data,
      seq: spine.events.length,
    };

    spine.events.push(stored);

    for (const listener of spine.listeners) {
      listener(stored);
    }

    return stored;
  }

  async readEvents(spineId: SpineId): Promise<StoredSpineEvent[]> {
    const spine = this.spines.get(spineId);
    if (!spine) {
      throw new Error(`spine not found: ${spineId}`);
    }
    return [...spine.events];
  }

  subscribe(spineId: SpineId, onEvent: (event: StoredSpineEvent) => void): () => void {
    const spine = this.spines.get(spineId);
    if (!spine) {
      throw new Error(`spine not found: ${spineId}`);
    }
    spine.listeners.add(onEvent);
    return () => {
      spine.listeners.delete(onEvent);
    };
  }
}
