import { cachefy, cachefyObject } from "../../src/cachefy";
import { SampleObject, asyncSum, wait } from "../utils";

// Short TTL so LocalCacheStorage expiration timers finish before the test file ends.
const CACHE_TTL = 300;

// Storage-agnostic behaviour is covered by tests/suites/cachefy.suite.ts.
describe("cachefy factory", () => {
  afterAll(() => wait(CACHE_TTL + 50));

  test("[AI] cachefy works with the default configuration", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { ttl: CACHE_TTL });
    expect(await func(1, 2)).toBe(3);
    expect(await func(1, 2)).toBe(3);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] cachefyObject works with the default configuration", async () => {
    const object = new SampleObject();
    const spyedFunction = jest.spyOn(object, "asyncSum");
    cachefyObject(object, "asyncSum", { ttl: CACHE_TTL });
    expect(await object.asyncSum(1)).toBe(4);
    expect(await object.asyncSum(1)).toBe(4);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });
});
