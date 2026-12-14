import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
} from "../../src/cachefy";
import {
  asyncSum,
  asyncUniqueNumber,
  flushPromises,
  SampleObject,
  wait,
} from "../utils";

// Short TTL so LocalCacheStorage expiration timers finish before the test file ends.
const CACHE_TTL = 300;

describe("cachefy factory", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => wait(CACHE_TTL + 50));

  test("cachefyObject works with the default configuration", async () => {
    const object = new SampleObject();
    const spyedFunction = jest.spyOn(object, "asyncSum");
    cachefyObject(object, "asyncSum", { ttl: CACHE_TTL });
    expect(await object.asyncSum(1)).toBe(4);
    expect(await object.asyncSum(1)).toBe(4);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Custom context is used to cache calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      ttl: CACHE_TTL,
      context: (params) => [params[0]],
    });
    expect(await func(1, 2)).toBe(3);
    await flushPromises();
    expect(await func(1, 3)).toBe(3);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("cacheWithDefaultOptions applies its ttl and lets each call override it", async () => {
    const { cachefy } = cacheWithDefaultOptions({ ttl: CACHE_TTL });
    const longTtl = cachefy(asyncUniqueNumber);
    const shortTtl = cachefy(asyncUniqueNumber, { ttl: 50 });
    const [long1, short1] = await Promise.all([longTtl(), shortTtl()]);
    await wait(100);
    const [long2, short2] = await Promise.all([longTtl(), shortTtl()]);
    expect(long2).toBe(long1);
    expect(short2).not.toBe(short1);
  });
});
