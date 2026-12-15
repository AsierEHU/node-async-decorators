import { CacheOutput, CacheStorage } from "../business/interfaces";
import { Key, StorageResult } from "../../common";

/**
 * In-memory cache storage. Results are kept by reference (no serialization)
 * for performance; `Cacheable<T>` restricts the accepted types at compile time
 * so they match what `RedisCacheStorage` can store.
 */
export class LocalCacheStorage implements CacheStorage {
  private readonly storage: Record<Key, CacheOutput>;

  constructor() {
    this.storage = {};
  }

  async get(key: Key): Promise<StorageResult<CacheOutput>> {
    if (!(key in this.storage)) return { value: undefined, found: false };
    return { value: this.storage[key], found: true };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    this.storage[key] = value;
    if (ttl > 0)
      setTimeout(() => {
        this.delete(key);
      }, ttl);
  }

  async delete(key: Key) {
    delete this.storage[key];
  }
}
