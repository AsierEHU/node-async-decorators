import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient, createCluster } from "redis";
import { RedisCacheClient, RedisCacheStorage } from "../../src/cachefy";
import { runCacheTestsSuite } from "../suites/cachefy.suite";

/**
 * In-memory fake that honours the RedisCacheClient contract (including PX expiry),
 * so RedisCacheStorage logic can be tested without a Redis server.
 */
class FakeRedisClient implements RedisCacheClient {
  private readonly data = new Map<
    string,
    { value: string; expiresAt: number }
  >();

  async get(key: string) {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.data.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, options: { PX: number }) {
    this.data.set(key, { value, expiresAt: Date.now() + options.PX });
    return "OK";
  }

  async del(key: string) {
    return this.data.delete(key) ? 1 : 0;
  }

  keys() {
    return [...this.data.keys()];
  }
}

describe("Cache Test (Redis storage with fake client)", () => {
  const redisClient = new FakeRedisClient();
  runCacheTestsSuite(() => new RedisCacheStorage({ redisClient }));
});

describe("RedisCacheStorage", () => {
  test("Stores JSON values under the space id and reads them back", async () => {
    const redisClient = new FakeRedisClient();
    const storage = new RedisCacheStorage({ redisClient, spaceId: "space" });
    await storage.set("key", { a: 1 }, 1000);
    expect(redisClient.keys()).toEqual(["space_key"]);
    expect(await storage.get("key")).toEqual({ value: { a: 1 }, found: true });
  });

  test("Returns not found for missing, expired or deleted keys", async () => {
    const redisClient = new FakeRedisClient();
    const storage = new RedisCacheStorage({ redisClient });
    expect(await storage.get("missing")).toEqual({
      value: undefined,
      found: false,
    });
    await storage.set("expired", 1, 0);
    expect((await storage.get("expired")).found).toBe(false);
    await storage.set("deleted", 1, 1000);
    await storage.delete("deleted");
    expect((await storage.get("deleted")).found).toBe(false);
  });

  test("Isolates storages with different space ids", async () => {
    const redisClient = new FakeRedisClient();
    const storage1 = new RedisCacheStorage({ redisClient });
    const storage2 = new RedisCacheStorage({ redisClient });
    await storage1.set("key", 1, 1000);
    expect((await storage2.get("key")).found).toBe(false);
  });

  test("Accepts clients from the redis package (type check)", () => {
    // Clients are never connected: this only checks type compatibility.
    const clients: RedisCacheClient[] = [
      createClient(),
      createClient({ RESP: 3 }),
      createCluster({ rootNodes: [] }),
    ];
    clients.forEach((redisClient) =>
      expect(new RedisCacheStorage({ redisClient })).toBeInstanceOf(
        RedisCacheStorage
      )
    );
  });

  test("Library sources do not import redis, so published types do not need it", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
      });
    const offenders = files(join(__dirname, "../../src")).filter((file) =>
      /from\s+["']redis["']|require\(["']redis["']\)/.test(
        readFileSync(file, "utf8")
      )
    );
    expect(offenders).toEqual([]);
  });
});
