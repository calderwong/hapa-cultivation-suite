export type SpineId = string;

export type VisibilityScope = "local" | "lan" | "remote";

export type AppendableSpineEvent<TType extends string = string, TData = unknown> = {
  type: TType;
  ts: number;
  data: TData;
};

export type StoredSpineEvent<TType extends string = string, TData = unknown> = AppendableSpineEvent<
  TType,
  TData
> & {
  seq: number;
};

export type SpineUnsubscribe = () => void;

export interface SpineStore {
  createSpine(params?: { spineId?: SpineId }): Promise<{ spineId: SpineId }>;
  appendEvent<TType extends string, TData>(
    spineId: SpineId,
    event: AppendableSpineEvent<TType, TData>
  ): Promise<StoredSpineEvent<TType, TData>>;
  readEvents(spineId: SpineId): Promise<StoredSpineEvent[]>;
  subscribe(spineId: SpineId, onEvent: (event: StoredSpineEvent) => void): SpineUnsubscribe;
}
