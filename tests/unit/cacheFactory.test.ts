import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
} from "../../src/cachefy";
import { LocalCacheStorage } from "../../src/cachefy/dataAccess/localCacheStorage";
import {
  asyncSum,
  asyncUniqueNumber,
  flushPromises,
  SampleObject,
  wait,
} from "../utils";

const storageError = new Error("storage error");

class FailingSetCacheStorage extends LocalCacheStorage {
  async set(): Promise<void> {
    throw storageError;
  }
}

class FailingGetCacheStorage extends LocalCacheStorage {
  async get(): Promise<{ value: undefined; found: boolean }> {
    throw storageError;
  }
}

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

  test("Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = cachefy(asyncSum, {
      ttl: CACHE_TTL,
      storage: () => new FailingSetCacheStorage(),
    });
    await expect(func(1, 2)).resolves.toBe(3);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("Custom onError receives storage errors and the result is not cached", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      ttl: CACHE_TTL,
      storage: () => new FailingSetCacheStorage(),
      onError,
    });
    await func(1, 2);
    await flushPromises();
    await func(1, 2);
    expect(onError).toHaveBeenCalledWith(storageError);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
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

  test("Storage read errors are reported with onError and count as a cache miss", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      ttl: CACHE_TTL,
      storage: () => new FailingGetCacheStorage(),
      onError,
    });
    await expect(func(1, 2)).resolves.toBe(3);
    expect(onError).toHaveBeenCalledWith(storageError);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });
});
