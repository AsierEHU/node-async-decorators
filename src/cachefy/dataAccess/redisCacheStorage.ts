import { randomUUID } from "node:crypto";
import { serialize, deserialize } from "node:v8";
import { CacheOutput, CacheStorage } from "../business/interfaces";
import { Key, StorageResult } from "../../common";

/**
 * Minimal subset of a Redis client used by `RedisCacheStorage`.
 * Declared here so the published types do not depend on the `redis` package.
 * Clients created with `createClient()` or `createCluster()` from `redis` match it.
 */
export interface RedisCacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { PX: number }): Promise<unknown>;
  del(key: string): Promise<unknown>;
}

/**
 * Redis cache storage. Values are serialized with `node:v8` (structured clone)
 * and stored as base64 strings. `Cacheable<T>` describes the accepted types.
 */
export class RedisCacheStorage implements CacheStorage {
  private readonly client: RedisCacheClient;
  private readonly spaceId: string;

  constructor({
    redisClient,
    spaceId,
  }: {
    redisClient: RedisCacheClient;
    spaceId?: string;
  }) {
    this.client = redisClient;
    this.spaceId = spaceId || randomUUID();
  }

  async get(key: Key): Promise<StorageResult<CacheOutput>> {
    const value = await this.client.get(this.getSpacedKey(key));
    if (value === null) return { value: undefined, found: false };
    return {
      value: deserialize(Buffer.from(value, "base64")) as unknown,
      found: true,
    };
  }

  /**
   * A `ttl` of 0 (or less) stores the value without expiration,
   * as `LocalCacheStorage` does.
   */
  async set(key: Key, value: CacheOutput, ttl: number) {
    const spacedKey = this.getSpacedKey(key);
    const serialized = serialize(value).toString("base64");
    if (ttl > 0) await this.client.set(spacedKey, serialized, { PX: ttl });
    else await this.client.set(spacedKey, serialized);
  }

  async delete(key: Key) {
    await this.client.del(this.getSpacedKey(key));
  }

  private getSpacedKey(key: Key) {
    return `${this.spaceId}_${key}`;
  }
}
