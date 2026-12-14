import { RedisCacheStorage } from "../../src/cachefy";
import { runCacheTestsSuite } from "../suites/cacheTestsSuite";
import { createRedisClient } from "../utils";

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
});
