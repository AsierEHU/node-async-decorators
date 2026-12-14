import { cachefy, RedisCacheStorage } from "../../src/cachefy";
import { runCacheTestsSuite } from "../suites/cachefy.suite";
import { asyncSum, createRedisClient } from "../utils";

// Requires a running Redis instance (see .env.example).
describe("Cache Test (Redis storage)", () => {
  const redisClient = createRedisClient();

  beforeAll(async () => {
    await redisClient.connect();
  });

  afterAll(async () => {
    await redisClient.disconnect();
  });

  runCacheTestsSuite(() => new RedisCacheStorage({ redisClient }));

  test("Entries in an unreadable format (e.g. old JSON entries) count as a miss and call onError", async () => {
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
    await redisClient.set(`${spaceId}_legacy`, JSON.stringify(99), {
      PX: 1000,
    });
    await expect(func(1, 2)).resolves.toBe(3);
    expect(onError).toHaveBeenCalled();
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });
});
