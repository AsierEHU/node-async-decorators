import { cachefy, RedisCacheStorage } from "../../src/cachefy";
import { runCacheTestsSuite } from "../suites/cachefy.suite";
import { asyncSum, createRedisClient, flushPromises } from "../utils";

// Requires a running Redis instance (see .env.example).
describe("Cache Test (Redis storage)", () => {
  const redisClient = createRedisClient();

  beforeAll(async () => {
    await redisClient.connect();
  });

  afterAll(async () => {
    await redisClient.close();
  });

  runCacheTestsSuite(() => new RedisCacheStorage({ redisClient }));

  const redisCachefy = <T extends (n: number) => Promise<unknown>>(
    func: T,
    onError = jest.fn()
  ) =>
    cachefy(func as (n: number) => Promise<unknown>, {
      ttl: 1000,
      storage: () => new RedisCacheStorage({ redisClient }),
      onError,
    }) as T;

  test("[AI] Space ids and keys cannot collide through the separator", async () => {
    const id = Date.now();
    for (const separator of ["_", ":"]) {
      const storageA = new RedisCacheStorage({
        redisClient,
        spaceId: `${id}${separator}a`,
      });
      const storageB = new RedisCacheStorage({ redisClient, spaceId: `${id}` });
      await storageA.set("b", "from A", 1000);
      expect((await storageB.get(`a${separator}b`)).found).toBe(false);
      await storageA.delete("b");
    }
  });

  test("[AI] Cache hits return a copy, so mutating a result does not change the cache", async () => {
    const func = redisCachefy(async (n: number) => ({ list: [n] }));
    await func(1);
    await flushPromises();
    const hit1 = await func(1);
    hit1.list.push(-1);
    const hit2 = await func(1);
    expect(hit2).toEqual({ list: [1] });
    expect(hit2).not.toBe(hit1);
  });

  test("[AI] Results that cannot be serialized are returned but not cached, and onError is called", async () => {
    const onError = jest.fn();
    // Runtime path: the compile-time Cacheable check is bypassed on purpose.
    const spyedFunction = jest.fn(async (n: number) => ({ n, fn: () => n }));
    const func = redisCachefy(spyedFunction, onError);
    const result1 = await func(2);
    await flushPromises();
    const result2 = await func(2);
    expect(result1.fn()).toBe(2);
    expect(result2.fn()).toBe(2);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalled();
  });

  test("[AI] Entries in an unreadable format (e.g. old JSON entries) count as a miss and call onError", async () => {
    const spaceId = `legacy-${Date.now()}`;
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      ttl: 1000,
      storage: () => new RedisCacheStorage({ redisClient, spaceId }),
      context: () => "legacy",
      contextKey: () => "legacy",
      onError,
    });
    await redisClient.set(`${spaceId}:legacy`, JSON.stringify(99), {
      PX: 1000,
    });
    await expect(func(1, 2)).resolves.toBe(3);
    expect(onError).toHaveBeenCalled();
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });
});
