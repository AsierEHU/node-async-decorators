import { cachefy } from "../../cachefy";
import { CacheStorage } from "../../cachefy/business/interfaces";
import { GenericAsyncFunction, BasicArrayType, Key } from "../../common";

/**
 * In-memory storage that keeps results by reference (no serialization),
 * so `buildOnce` can return any value, e.g. clients or class instances.
 */
export class ReferenceCacheStorage implements CacheStorage {
  private readonly storage = new Map<Key, unknown>();

  async get(key: Key) {
    if (!this.storage.has(key)) return { value: undefined, found: false };
    return { value: this.storage.get(key), found: true };
  }

  async set(key: Key, value: unknown) {
    this.storage.set(key, value);
  }

  async delete(key: Key) {
    this.storage.delete(key);
  }
}

function buildOnceAdapter(
  asyncFunction: GenericAsyncFunction<void, any>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  context: BasicArrayType
) {
  return asyncFunction();
}

export function buildOnce() {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    context: (params) => params[1],
    storage: () => new ReferenceCacheStorage(),
  });
}
