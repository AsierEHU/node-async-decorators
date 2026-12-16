import { cacheWithDefaultOptions, CacheStorage } from "../../src/cachefy";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  sampleObject,
  wait,
  flushPromises,
  syncThrowing,
} from "../utils";

/**
 * Storage-agnostic cache test suite. Every storage implementation
 * (local, Redis, custom...) must pass it.
 */
export const runCacheTestsSuite = (storageFactory: () => CacheStorage) => {
  const { cachefy, cachefyObject } = cacheWithDefaultOptions({
    ttl: 1000,
    storage: storageFactory,
  });
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Cached function returns expected right results", async () => {
    const resultReal = await asyncSum(rn1, rn2);
    const func = cachefy(asyncSum);
    const resultCached = await func(rn1, rn2);
    expect(resultCached).toEqual(resultReal);
  });

  test("Cached function returns expected exception results", async () => {
    expect.assertions(1);
    const cachefiedFunc = cachefy(asyncRejected);
    try {
      await asyncRejected(rn1, rn2);
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(cachefiedFunc(rn1, rn2)).rejects.toThrow(e);
    }
  });

  test("Original function is only called once (for the same context) until the promise has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Cached function returns the same result after the batching process finished in every call (for the same context)", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    const promise1 = func(rn1, rn2);
    const promise2 = func(rn1, rn2);
    const promise3 = func(rn1, rn2);
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("Cached function returns different result after the batching process finished in every call (for different context)", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    const promise1 = func(rn1, rn2);
    const promise2 = func(rn1, rn3);
    expect(await promise1).not.toBe(await promise2);
  });

  test("Original function is only called once (for the same context) until the TTL has expired", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    //Batch finished but not TTL
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Original function (for the same context) is called more times if promise and TTL has expired", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    //Batch finished but not TTL
    await wait(2000);
    //TTL finished
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("Original function (for different context) is called more times before promise and TTL has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("Without params' functions use the same context by default", async () => {
    const spyedFunction = jest.fn(asyncUniqueNumber);
    const func = cachefy(spyedFunction);
    const promise1 = func();
    const promise2 = func();
    const promise3 = func();
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("Storage is only called twice (for the same context) until the TTL has expired", async () => {
    const cacheStorage = storageFactory();
    const spyedFunc = jest.spyOn(cacheStorage, "get");
    const func = cachefy(asyncSum, {
      storage: () => {
        return cacheStorage;
      },
    });
    await func(rn1, rn2);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunc).toHaveBeenCalledTimes(2);
  });

  test("Proxy object with cache works -> Original function is only called once (for the same context) until the TTL has expired", async () => {
    const spyedFunction = jest.spyOn(sampleObject, "asyncSum");
    cachefyObject(sampleObject, "asyncSum");
    await Promise.all([
      sampleObject.asyncSum(rn1),
      sampleObject.asyncSum(rn1),
      sampleObject.asyncSum(rn1),
    ]);
    //Batch finished but not TTL
    await Promise.all([
      sampleObject.asyncSum(rn1),
      sampleObject.asyncSum(rn1),
      sampleObject.asyncSum(rn1),
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Rich values survive the cache round trip (same result on miss and hit)", async () => {
    type Rich = {
      date: Date;
      map: Map<string, { nested: number[] }>;
      set: Set<number>;
      big: bigint;
      missing: undefined;
      nan: number;
      regexp: RegExp;
      buffer: Buffer;
      self?: Rich;
    };
    const build = (): Rich => {
      const rich: Rich = {
        date: new Date(0),
        map: new Map([["a", { nested: [1, 2] }]]),
        set: new Set([rn1]),
        big: BigInt("100000000000000000000"),
        missing: undefined,
        nan: NaN,
        regexp: /a+/g,
        buffer: Buffer.from("hello"),
      };
      rich.self = rich;
      return rich;
    };
    const spyedFunction = jest.fn(async (n: number) => {
      void n;
      return build();
    });
    const func = cachefy(spyedFunction);
    const miss = await func(rn1);
    await flushPromises();
    const hit = await func(rn1);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
    expect(hit).toEqual(build());
    // Not `toBeInstanceOf`: Jest runs tests in a separate realm, so values
    // deserialized by node:v8 (Redis) use the outer realm's constructors.
    expect(Object.prototype.toString.call(hit.date)).toBe("[object Date]");
    expect(hit.date.getTime()).toBe(0);
    expect(hit.map.get("a")).toEqual({ nested: [1, 2] });
    expect(hit.self).toBe(hit);
    expect("missing" in hit).toBe(true);
    expect(miss).toEqual(hit);
  });

  test("Synchronous errors of the original function reject the call", async () => {
    const func = cachefy(syncThrowing);
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
    // Not batched/cached: the next call runs again.
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
  });

  test("Errors thrown by context or contextKey reject the call", async () => {
    const error = new Error("context error");
    const throwing = () => {
      throw error;
    };
    await expect(
      cachefy(asyncSum, { context: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
    await expect(
      cachefy(asyncSum, { contextKey: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
  });

  test("A call right after the first one resolves is a hit even if the storage write is slow", async () => {
    const cacheStorage = storageFactory();
    const originalSet = cacheStorage.set.bind(cacheStorage);
    const spyedSet = jest
      .spyOn(cacheStorage, "set")
      .mockImplementation(async (key, value, ttl) => {
        await wait(50);
        await originalSet(key, value, ttl);
      });
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { storage: () => cacheStorage });
    await func(rn1, rn2);
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
    await wait(60);
    await cacheStorage.delete(spyedSet.mock.calls[0][0]);
  });

  test("Non-integer TTLs are accepted", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { ttl: 100.5, onError });
    await func(rn1, rn2);
    await flushPromises();
    await func(rn1, rn2);
    expect(onError).not.toHaveBeenCalled();
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Calls with circular params are cached", async () => {
    const spyedFunction = jest.fn(
      async (node: { value: number }) => node.value
    );
    const func = cachefy(spyedFunction);
    const build = () => {
      const node: { value: number; self?: unknown } = { value: rn1 };
      node.self = node;
      return node;
    };
    await expect(func(build())).resolves.toBe(rn1);
    await flushPromises();
    await expect(func(build())).resolves.toBe(rn1);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Context keys named like Object.prototype properties work as any other key", async () => {
    for (const key of ["constructor", "toString", "__proto__"]) {
      const cacheStorage = storageFactory();
      const spyedFunction = jest.fn(asyncSum);
      const func = cachefy(spyedFunction, {
        storage: () => cacheStorage,
        contextKey: () => key,
      });
      await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
      await flushPromises();
      await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
      expect(spyedFunction).toHaveBeenCalledTimes(1);
      await cacheStorage.delete(key);
    }
  });

  const storageError = new Error("storage error");
  const failingStorage = (method: "get" | "set") => () => {
    const storage = storageFactory();
    jest.spyOn(storage, method).mockRejectedValue(storageError);
    return storage;
  };

  test("Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = cachefy(asyncSum, { storage: failingStorage("set") });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
    consoleError.mockRestore();
  });

  test("Storage write errors are reported with onError and the result is not cached", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      storage: failingStorage("set"),
      onError,
    });
    await func(rn1, rn2);
    await flushPromises();
    await func(rn1, rn2);
    expect(onError).toHaveBeenCalledWith(storageError);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("Storage read errors are reported with onError and count as a cache miss", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      storage: failingStorage("get"),
      onError,
    });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    expect(onError).toHaveBeenCalledWith(storageError);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Custom context is used to cache calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      context: (params) => [params[0]],
    });
    expect(await func(rn1, rn2)).toBe(rn1 + rn2);
    await flushPromises();
    expect(await func(rn1, rn3)).toBe(rn1 + rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Results never expire when ttl is 0", async () => {
    const cacheStorage = storageFactory();
    const spyedSet = jest.spyOn(cacheStorage, "set");
    const spyedFunction = jest.fn(asyncSum);
    const onError = jest.fn();
    const func = cachefy(spyedFunction, {
      ttl: 0,
      storage: () => cacheStorage,
      onError,
    });
    await func(rn1, rn2);
    await flushPromises();
    await wait(50);
    expect(await func(rn1, rn2)).toBe(rn1 + rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    // Entries without expiration must be removed by hand.
    await cacheStorage.delete(spyedSet.mock.calls[0][0]);
  });

  test("cacheWithDefaultOptions applies its ttl and lets each call override it", async () => {
    const { cachefy } = cacheWithDefaultOptions({
      ttl: 300,
      storage: storageFactory,
    });
    const longTtl = cachefy(asyncUniqueNumber);
    const shortTtl = cachefy(asyncUniqueNumber, { ttl: 50 });
    const [long1, short1] = await Promise.all([longTtl(), shortTtl()]);
    await wait(100);
    const [long2, short2] = await Promise.all([longTtl(), shortTtl()]);
    expect(long2).toBe(long1);
    expect(short2).not.toBe(short1);
  });
};
