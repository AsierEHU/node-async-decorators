import {
  CacheOutput,
  CacheStorage,
  LocalCacheEntry,
  LocalCacheStorageOptions,
} from "../business/interfaces";
import { Key, StorageResult } from "../../common";

const DEFAULT_SWEEP_INTERVAL = 60_000;
/** Longest delay `setInterval` supports (~24.8 days). */
const MAX_TIMER_DELAY = 2 ** 31 - 1;

/**
 * In-memory cache storage. Results are kept by reference (no serialization)
 * for performance; `Cacheable<T>` restricts the accepted types at compile time
 * so they match what `RedisCacheStorage` can store.
 *
 * Expiration is checked when reading, and a single periodic sweep (instead of
 * one timer per entry) removes expired entries from memory. `maxEntries`
 * bounds the memory used, removing the least recently used entries first.
 */
export class LocalCacheStorage implements CacheStorage {
  // A `Map` iterates in insertion order: re-inserting an entry when it is used
  // keeps the least recently used one first.
  private readonly storage = new Map<Key, LocalCacheEntry>();
  private readonly maxEntries: number;
  private readonly sweepInterval: number;
  private sweepTimer: NodeJS.Timeout | undefined;

  /**
   * @throws If `maxEntries` is not a positive integer or `Infinity`, or
   *   `sweepInterval` is not a positive number of milliseconds (up to ~24.8
   *   days).
   */
  constructor({
    maxEntries = Infinity,
    sweepInterval = DEFAULT_SWEEP_INTERVAL,
  }: LocalCacheStorageOptions = {}) {
    if (
      maxEntries !== Infinity &&
      !(Number.isInteger(maxEntries) && maxEntries >= 1)
    )
      throw new Error("maxEntries must be a positive integer or Infinity");
    if (!(sweepInterval > 0 && sweepInterval <= MAX_TIMER_DELAY))
      throw new Error(
        `sweepInterval must be a positive number of milliseconds up to ${MAX_TIMER_DELAY}`
      );
    this.maxEntries = maxEntries;
    this.sweepInterval = sweepInterval;
  }

  /**
   * Number of entries in memory, including expired ones that the next sweep
   * has not removed yet.
   */
  get size(): number {
    return this.storage.size;
  }

  async get(key: Key): Promise<StorageResult<CacheOutput>> {
    const entry = this.storage.get(key);
    if (!entry) return { value: undefined, found: false };
    if (entry.expiresAt <= Date.now()) {
      this.storage.delete(key);
      return { value: undefined, found: false };
    }
    if (this.maxEntries !== Infinity) {
      // Marks the entry as the most recently used.
      this.storage.delete(key);
      this.storage.set(key, entry);
    }
    return { value: entry.value, found: true };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    // Replacing an entry also replaces its expiration and makes it the most
    // recently used.
    this.storage.delete(key);
    const expiresAt = ttl > 0 ? Date.now() + ttl : Infinity;
    this.storage.set(key, { value, expiresAt });
    if (this.storage.size > this.maxEntries) this.removeLeastRecentlyUsed();
    if (expiresAt !== Infinity) this.startSweeping();
  }

  async delete(key: Key) {
    this.storage.delete(key);
  }

  private removeLeastRecentlyUsed() {
    // Only called when the storage is over `maxEntries`, so it is not empty.
    const oldestKey = this.storage.keys().next().value as Key;
    this.storage.delete(oldestKey);
  }

  private startSweeping() {
    if (this.sweepTimer) return;
    this.sweepTimer = setInterval(() => this.sweep(), this.sweepInterval);
    // Pending sweeps must not keep the process alive.
    this.sweepTimer.unref();
  }

  /**
   * Removes the expired entries. Stops sweeping when no entry can expire.
   */
  private sweep() {
    const now = Date.now();
    let canExpire = false;
    for (const [key, { expiresAt }] of this.storage) {
      if (expiresAt <= now) this.storage.delete(key);
      else if (expiresAt !== Infinity) canExpire = true;
    }
    if (!canExpire) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = undefined;
    }
  }
}
