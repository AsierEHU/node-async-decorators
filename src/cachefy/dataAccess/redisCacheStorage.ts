import { randomUUID } from "node:crypto";
import { CacheOutput, CacheStorage } from "../business/interfaces";
import {
  deserializeCacheValue,
  serializeCacheValue,
} from "../business/serializer";
import { Key } from "../../common";

/**
 * Minimal subset of a Redis client used by `RedisCacheStorage`.
 * Declared here so the published types do not depend on the `redis` package.
 * Clients created with `createClient()` or `createCluster()` from `redis` match it.
 */
export interface RedisCacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options: { PX: number }): Promise<unknown>;
  del(key: string): Promise<unknown>;
}

/**
 * Redis cache storage. Values are serialized with the same format as
 * `LocalCacheStorage` and stored as base64 strings.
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

  async get(key: Key) {
    const value = await this.client.get(this.getSpacedKey(key));
    if (value === null) return { value: undefined, found: false };
    return {
      value: deserializeCacheValue(Buffer.from(value, "base64")),
      found: true,
    };
  }

  async set(key: Key, value: CacheOutput, ttl: number) {
    await this.client.set(
      this.getSpacedKey(key),
      serializeCacheValue(value).toString("base64"),
      {
        PX: ttl,
      }
    );
  }

  async delete(key: Key) {
    await this.client.del(this.getSpacedKey(key));
  }

  private getSpacedKey(key: Key) {
    return `${this.spaceId}_${key}`;
  }
}
