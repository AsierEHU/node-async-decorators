import {
  CacheOutput,
  CacheStorage,
  LocalCacheEntry,
} from "../business/interfaces";
import { Key, StorageResult } from "../../common";

/** Longest delay `setTimeout` supports (~24.8 days); longer ones fire at once. */
const MAX_TIMER_DELAY = 2 ** 31 - 1;

/**
 * In-memory cache storage. Results are kept by reference (no serialization)
 * for performance; `Cacheable<T>` restricts the accepted types at compile time
 * so they match what `RedisCacheStorage` can store.
 */
export class LocalCacheStorage implements CacheStorage {
  private readonly storage = new Map<Key, LocalCacheEntry<NodeJS.Timeout>>();

  async get(key: Key): Promise<StorageResult<CacheOutput>> {
    const entry = this.storage.get(key);
    if (!entry) return { value: undefined, found: false };
    return { value: entry.value, found: true };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    // Replacing an entry also replaces its expiration.
    this.clearTimer(key);
    const entry: LocalCacheEntry<NodeJS.Timeout> = { value };
    this.storage.set(key, entry);
    if (ttl > 0) this.scheduleExpiration(key, entry, Date.now() + ttl);
  }

  async delete(key: Key) {
    this.clearTimer(key);
    this.storage.delete(key);
  }

  /**
   * Deletes the entry at `expiresAt`, chaining timers when the TTL is longer
   * than the maximum timer delay.
   */
  private scheduleExpiration(
    key: Key,
    entry: LocalCacheEntry<NodeJS.Timeout>,
    expiresAt: number
  ) {
    const delay = Math.min(expiresAt - Date.now(), MAX_TIMER_DELAY);
    entry.timer = setTimeout(() => {
      if (Date.now() < expiresAt)
        this.scheduleExpiration(key, entry, expiresAt);
      else void this.delete(key);
    }, delay);
    // Pending expirations must not keep the process alive.
    entry.timer.unref();
  }

  private clearTimer(key: Key) {
    clearTimeout(this.storage.get(key)?.timer);
  }
}
