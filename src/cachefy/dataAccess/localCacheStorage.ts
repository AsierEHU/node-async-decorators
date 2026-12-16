import {
  CacheOutput,
  CacheStorage,
  LocalCacheEntry,
} from "../business/interfaces";
import { Key, StorageResult } from "../../common";

/**
 * In-memory cache storage. Results are kept by reference (no serialization)
 * for performance; `Cacheable<T>` restricts the accepted types at compile time
 * so they match what `RedisCacheStorage` can store.
 */
export class LocalCacheStorage implements CacheStorage {
  private readonly storage = new Map<Key, LocalCacheEntry>();

  async get(key: Key): Promise<StorageResult<CacheOutput>> {
    const entry = this.storage.get(key);
    if (!entry) return { value: undefined, found: false };
    return { value: entry.value, found: true };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    // Replacing an entry also replaces its expiration.
    this.clearTimer(key);
    const entry: LocalCacheEntry = { value };
    if (ttl > 0) {
      entry.timer = setTimeout(() => {
        void this.delete(key);
      }, ttl);
      // Pending expirations must not keep the process alive.
      entry.timer.unref();
    }
    this.storage.set(key, entry);
  }

  async delete(key: Key) {
    this.clearTimer(key);
    this.storage.delete(key);
  }

  private clearTimer(key: Key) {
    clearTimeout(this.storage.get(key)?.timer);
  }
}
