import { CacheOutput, CacheStorage } from "../business/interfaces";
import {
  deserializeCacheValue,
  serializeCacheValue,
} from "../business/serializer";
import { Key } from "../../common";

/**
 * In-memory cache storage. Values are stored serialized, so they behave
 * exactly like in `RedisCacheStorage` and every hit returns a fresh copy.
 */
export class LocalCacheStorage implements CacheStorage {
  private readonly storage: Record<Key, Buffer>;

  constructor() {
    this.storage = {};
  }

  async get(key: Key) {
    if (!(key in this.storage)) return { value: undefined, found: false };
    return { value: deserializeCacheValue(this.storage[key]), found: true };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    this.storage[key] = serializeCacheValue(value);
    if (ttl > 0)
      setTimeout(() => {
        this.delete(key);
      }, ttl);
  }

  async delete(key: Key) {
    delete this.storage[key];
  }
}
