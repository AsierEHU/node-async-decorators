import { randomUUID } from "node:crypto";
import { serialize, deserialize } from "node:v8";
import {
  CacheOutput,
  CacheStorage,
  RedisCacheClient,
} from "../business/interfaces";
import { Key, StorageResult } from "../../common";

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
    // Redis PX only accepts integers.
    if (ttl > 0)
      await this.client.set(spacedKey, serialized, { PX: Math.ceil(ttl) });
    else await this.client.set(spacedKey, serialized);
  }

  async delete(key: Key) {
    await this.client.del(this.getSpacedKey(key));
  }

  /**
   * `<spaceId>:<key>`, with `\\` and `:` escaped in the space id so that
   * different space ids and keys can never produce the same Redis key.
   */
  private getSpacedKey(key: Key) {
    const escapedSpaceId = this.spaceId.replace(/[\\:]/g, "\\$&");
    return `${escapedSpaceId}:${key}`;
  }
}
