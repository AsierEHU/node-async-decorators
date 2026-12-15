import { Key, Context, ContextParams, AsyncFunction } from "../../common/";

export type BatchOutput = unknown;
export interface BatchStorage {
  get(key: Key): { value: Promise<BatchOutput> | undefined; found: boolean };
  set(key: Key, value: Promise<BatchOutput>): void;
  delete(key: Key): void;
}
export interface BatchConfiguration {
  storage(): BatchStorage;
  onError(error: unknown): void;
  context(params: ContextParams): Context;
  contextKey(context: Context): Key;
}
export type BatchFunc = AsyncFunction;
