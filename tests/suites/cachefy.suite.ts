import { LocalBatchStorage } from "../../src/batchfy";
import { cacheWithDefaultOptions, CacheStorage } from "../../src/cachefy";
import { defaultContextKey } from "../../src/common";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  SampleObject,
  wait,
  flushPromises,
  syncThrowing,
  notReturningPromise,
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

  test("[AI] Calls with the same context share one execution and its result", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    const results = await Promise.all([
      func(rn1, rn2),
      func(rn1, rn2),
      func(rn1, rn2),
    ]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2, rn1 + rn2]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Rejections are returned and not cached", async () => {
    const spyedFunction = jest.fn(asyncRejected);
    const func = cachefy(spyedFunction);
    await expect(func(rn1, rn2)).rejects.toThrow("expected error");
    await flushPromises();
    await expect(func(rn1, rn2)).rejects.toThrow("expected error");
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Calls with different contexts run separately", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn3]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Original function is only called once (for the same context) until the TTL has expired", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    //Batch finished but not TTL
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Original function (for the same context) is called more times if promise and TTL has expired", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { ttl: 200 });
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    //Batch finished but not TTL
    await wait(300);
    //TTL finished
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Without params' functions use the same context by default", async () => {
    const spyedFunction = jest.fn(asyncUniqueNumber);
    const func = cachefy(spyedFunction);
    const promise1 = func();
    const promise2 = func();
    const promise3 = func();
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("[AI] Storage is only called twice (for the same context) until the TTL has expired", async () => {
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

  test("[AI] Proxy object with cache works -> Original function is only called once (for the same context) until the TTL has expired", async () => {
    const sampleObject = new SampleObject();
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

  test("[AI] Rich values survive the cache round trip (same result on miss and hit)", async () => {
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

  test("[AI] Synchronous errors of the original function reject the call", async () => {
    const func = cachefy(syncThrowing);
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
    // Not batched/cached: the next call runs again.
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
  });

  test("[AI] Functions that do not return a promise work as async functions", async () => {
    const func = cachefy(notReturningPromise);
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn2)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2]);
    const promise = func(rn1, rn2);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(rn1 + rn2);
  });

  test("[AI] A class can decorate its own methods in the constructor", async () => {
    class Counter {
      constructor(private readonly base: number) {
        cachefyObject(this as Counter, "add", {
          context: ([number]) => number,
        });
      }
      async add(number: number) {
        return this.base + number;
      }
    }
    await expect(new Counter(rn1).add(rn2)).resolves.toBe(rn1 + rn2);
  });

  test("[AI] Errors thrown by context or contextKey reject the call", async () => {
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

  test("[AI] Non-integer TTLs are accepted", async () => {
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { ttl: 100.5, onError });
    await func(rn1, rn2);
    await flushPromises();
    await func(rn1, rn2);
    expect(onError).not.toHaveBeenCalled();
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Calls with circular params are cached", async () => {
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

  test("[AI] Keeps `this` when the decorated function is used as a method", async () => {
    const object = {
      number: rn1,
      getNumber: cachefy(async function (this: { number: number }) {
        return this.number;
      }),
    };
    await expect(object.getNumber()).resolves.toBe(rn1);
  });

  test("[AI] Invalid ttl values throw when decorating", () => {
    for (const ttl of [NaN, Infinity, -Infinity]) {
      expect(() => cachefy(asyncSum, { ttl })).toThrow("ttl");
    }
  });

  test("[AI] Options set to undefined keep the default values", async () => {
    const func = cachefy(asyncSum, { ttl: undefined, storage: undefined });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
  });

  test("[AI] Context keys named like Object.prototype properties work as any other key", async () => {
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

  test("[AI] Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = cachefy(asyncSum, { storage: failingStorage("set") });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("[AI] Storage write errors are reported with onError and the result is not cached", async () => {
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

  test("[AI] Storage read errors are reported with onError and count as a cache miss", async () => {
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

  test("[AI] Class instances with different content are different contexts", async () => {
    class User {
      constructor(public id: number) {}
    }
    const spyedFunction = jest.fn(async (user: User) => user.id);
    const func = cachefy(spyedFunction);
    await expect(func(new User(rn1))).resolves.toBe(rn1);
    await flushPromises();
    await expect(func(new User(rn2))).resolves.toBe(rn2);
    await expect(func(new User(rn1))).resolves.toBe(rn1);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] The function still works when the storage cannot be read or written", async () => {
    const onError = jest.fn();
    const func = cachefy(asyncSum, {
      storage: () => {
        const storage = failingStorage("get")();
        // Custom storages may also throw synchronously.
        jest.spyOn(storage, "set").mockImplementation(() => {
          throw storageError;
        });
        return storage;
      },
      onError,
    });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(onError.mock.calls).toEqual([[storageError], [storageError]]);
  });

  test("[AI] Errors releasing a shared execution are reported with onError", async () => {
    const error = new Error("batch delete error");
    jest.spyOn(LocalBatchStorage.prototype, "delete").mockImplementation(() => {
      throw error;
    });
    const onError = jest.fn();
    const func = cachefy(asyncSum, { onError });
    expect(await func(rn1, rn2)).toBe(rn1 + rn2);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(error);
  });

  test("[AI] Custom context is used to cache calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      context: (params) => [params[0]],
    });
    expect(await func(rn1, rn2)).toBe(rn1 + rn2);
    await flushPromises();
    expect(await func(rn1, rn3)).toBe(rn1 + rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Results never expire when ttl is 0", async () => {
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
    const [key] = spyedSet.mock.calls[0] ?? [];
    if (key !== undefined) await cacheStorage.delete(key);
  });

  test("[AI] Results never expire when ttl is negative", async () => {
    const cacheStorage = storageFactory();
    const onError = jest.fn();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      ttl: -1,
      storage: () => cacheStorage,
      contextKey: () => "negative-ttl",
      onError,
    });
    await func(rn1, rn2);
    await wait(50);
    await func(rn1, rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    await cacheStorage.delete("negative-ttl");
  });

  test("[AI] Cache hits do not extend the TTL", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, { ttl: 200 });
    await func(rn1, rn2);
    await wait(100);
    await func(rn1, rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
    await wait(150);
    await func(rn1, rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Falsy results are cached like any other", async () => {
    for (const value of [undefined, null, false, 0, ""]) {
      const spyedFunction = jest.fn(async () => value);
      const func = cachefy(spyedFunction);
      await expect(func()).resolves.toBe(value);
      await flushPromises();
      await expect(func()).resolves.toBe(value);
      expect(spyedFunction).toHaveBeenCalledTimes(1);
    }
  });

  test("[AI] Concurrent calls share the rejection", async () => {
    const spyedFunction = jest.fn(asyncRejected);
    const func = cachefy(spyedFunction);
    const results = await Promise.allSettled([func(rn1, rn2), func(rn1, rn2)]);
    expect(results.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Functions and instances decorated separately do not share results", async () => {
    const sum = cachefy(asyncSum);
    const subtract = cachefy(async (a: number, b: number) => a - b);
    await expect(sum(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    await expect(subtract(rn1, rn2)).resolves.toBe(rn1 - rn2);

    const cached = new SampleObject();
    const other = new SampleObject();
    const spyedOther = jest.spyOn(other, "asyncSum");
    cachefyObject(cached, "asyncSum");
    cachefyObject(other, "asyncSum");
    await cached.asyncSum(rn1);
    await flushPromises();
    await other.asyncSum(rn1);
    expect(spyedOther).toHaveBeenCalledTimes(1);
  });

  test("[AI] Functions that use the same storage share results for the same context", async () => {
    const cacheStorage = storageFactory();
    const spyedFunction = jest.fn(asyncSum);
    const func1 = cachefy(asyncSum, { storage: () => cacheStorage });
    const func2 = cachefy(spyedFunction, { storage: () => cacheStorage });
    await func1(rn1, rn2);
    await flushPromises();
    await expect(func2(rn1, rn2)).resolves.toBe(rn1 + rn2);
    expect(spyedFunction).not.toHaveBeenCalled();
  });

  test("[AI] Deleting a key from the storage only invalidates that context", async () => {
    const cacheStorage = storageFactory();
    const spyedFunction = jest.fn(asyncSum);
    const func = cachefy(spyedFunction, {
      storage: () => cacheStorage,
      contextKey: String,
    });
    await Promise.all([func(1, 1), func(2, 2)]);
    await flushPromises();
    await cacheStorage.delete("1,1");
    await Promise.all([func(1, 1), func(2, 2)]);
    expect(spyedFunction.mock.calls).toEqual([
      [1, 1],
      [2, 2],
      [1, 1],
    ]);
  });

  test("[AI] context and contextKey run once per call (hit or miss)", async () => {
    const context = jest.fn((params: number[]) => params);
    const contextKey = jest.fn(defaultContextKey);
    const func = cachefy(asyncSum, { context, contextKey });
    await func(rn1, rn2);
    await func(rn1, rn2);
    expect(context).toHaveBeenCalledTimes(2);
    expect(contextKey).toHaveBeenCalledTimes(2);
  });

  test("[AI] Storage: missing keys are not found and deleting them is not an error", async () => {
    const cacheStorage = storageFactory();
    expect((await cacheStorage.get("missing")).found).toBe(false);
    await expect(cacheStorage.delete("missing")).resolves.toBeUndefined();
  });

  test("[AI] Storage: setting a key again replaces its value and its TTL", async () => {
    const cacheStorage = storageFactory();
    await cacheStorage.set("key", 1, 50);
    await cacheStorage.set("key", 2, 0);
    await wait(100);
    expect(await cacheStorage.get("key")).toEqual({ value: 2, found: true });
    await cacheStorage.set("key", 3, 50);
    await wait(100);
    expect((await cacheStorage.get("key")).found).toBe(false);
  });

  test("[AI] cacheWithDefaultOptions applies its ttl and lets each call override it", async () => {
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
