import { Key, AsyncFunction, StorageResult } from "../../common/";

export type BatchOutput = unknown;
export interface BatchStorage {
  get(key: Key): StorageResult<Promise<BatchOutput>>;
  set(key: Key, value: Promise<BatchOutput>): void;
  delete(key: Key): void;
}
export interface BatchConfiguration<
  P extends unknown[] = unknown[],
  C = unknown,
> {
  storage(): BatchStorage;
  onError(error: unknown): void;
  context(params: P): C;
  contextKey(context: C): Key;
}
export type BatchFunc = AsyncFunction;
