import { cachefy } from "../../src/cachefy";
import { LocalCacheStorage } from "../../src/cachefy/dataAccess/localCacheStorage";
import { LocalBatchStorage } from "../../src/batchfy/dataAccess/localBatchStorage";
import { defaultContextKey } from "../../src/common";
import { runCacheTestsSuite } from "../suites/cachefy.suite";
import { uniqueNumber, asyncSum, wait } from "../utils";

describe("Cache Test (Local storage)", () => {
  runCacheTestsSuite(() => new LocalCacheStorage());
});

describe("cachefy", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();

  test("context and contextKey run once per call (hit or miss)", async () => {
    const context = jest.fn((params: number[]) => params);
    const contextKey = jest.fn(defaultContextKey);
    const func = cachefy(asyncSum, { ttl: 100, context, contextKey });
    await func(rn1, rn2);
    await func(rn1, rn2);
    expect(context).toHaveBeenCalledTimes(2);
    expect(contextKey).toHaveBeenCalledTimes(2);
    await wait(150);
  });

  test("Errors releasing a shared execution are reported with onError", async () => {
    const error = new Error("batch delete error");
    jest.spyOn(LocalBatchStorage.prototype, "delete").mockImplementation(() => {
      throw error;
    });
    const onError = jest.fn();
    const func = cachefy(asyncSum, {
      ttl: 0,
      onError,
      storage: () => new LocalCacheStorage(),
    });
    expect(await func(rn1, rn2)).toBe(rn1 + rn2);
    await wait(0);
    expect(onError).toHaveBeenCalledWith(error);
  });
});

describe("Local cache storage", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Expired results are not returned and the sweep removes them from memory", async () => {
    const cacheStorage = new LocalCacheStorage({ sweepInterval: 50 });
    const func = cachefy(asyncSum, {
      ttl: 100,
      storage: () => cacheStorage,
    });
    await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(cacheStorage.size).toBe(2);
    await wait(200);
    expect(cacheStorage.size).toBe(0);
  });

  test("An expired entry is a miss even before the sweep removes it", async () => {
    jest.useFakeTimers();
    try {
      const cacheStorage = new LocalCacheStorage();
      await cacheStorage.set("key", 1, 100);
      jest.setSystemTime(Date.now() + 100);
      expect(cacheStorage.size).toBe(1);
      expect(await cacheStorage.get("key")).toEqual({
        value: undefined,
        found: false,
      });
      expect(cacheStorage.size).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  test("The sweep keeps unexpired entries and stops when no entry can expire", async () => {
    jest.useFakeTimers();
    try {
      const cacheStorage = new LocalCacheStorage({ sweepInterval: 100 });
      await cacheStorage.set("short", 1, 100);
      await cacheStorage.set("long", 2, 250);
      await cacheStorage.set("forever", 3, 0);
      expect(jest.getTimerCount()).toBe(1);
      jest.advanceTimersByTime(100);
      expect(cacheStorage.size).toBe(2);
      expect(jest.getTimerCount()).toBe(1);
      jest.advanceTimersByTime(200);
      expect(cacheStorage.size).toBe(1);
      expect(jest.getTimerCount()).toBe(0);
      expect((await cacheStorage.get("forever")).value).toBe(3);
      await cacheStorage.set("again", 4, 100);
      expect(jest.getTimerCount()).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });

  test("maxEntries removes the least recently used entry", async () => {
    const cacheStorage = new LocalCacheStorage({ maxEntries: 2 });
    await cacheStorage.set("a", 1, 0);
    await cacheStorage.set("b", 2, 0);
    // Reading "a" makes "b" the least recently used.
    await cacheStorage.get("a");
    await cacheStorage.set("c", 3, 0);
    expect(cacheStorage.size).toBe(2);
    expect((await cacheStorage.get("b")).found).toBe(false);
    expect((await cacheStorage.get("a")).value).toBe(1);
    expect((await cacheStorage.get("c")).value).toBe(3);
  });

  test("Setting an existing key with maxEntries replaces it without removing others", async () => {
    const cacheStorage = new LocalCacheStorage({ maxEntries: 2 });
    await cacheStorage.set("a", 1, 0);
    await cacheStorage.set("b", 2, 0);
    await cacheStorage.set("a", 3, 0);
    expect(cacheStorage.size).toBe(2);
    expect((await cacheStorage.get("a")).value).toBe(3);
    expect((await cacheStorage.get("b")).value).toBe(2);
  });

  test("Invalid options throw when creating the storage", () => {
    for (const maxEntries of [0, -1, 1.5, NaN])
      expect(() => new LocalCacheStorage({ maxEntries })).toThrow(
        "maxEntries must be a positive integer or Infinity"
      );
    for (const sweepInterval of [0, -1, NaN, Infinity, 2 ** 31])
      expect(() => new LocalCacheStorage({ sweepInterval })).toThrow(
        "sweepInterval must be a positive number"
      );
    expect(
      () => new LocalCacheStorage({ maxEntries: Infinity, sweepInterval: 1 })
    ).not.toThrow();
  });

  test("Storage keeps results by reference (no serialization)", async () => {
    const cacheStorage = new LocalCacheStorage();
    const value = { list: [rn1] };
    await cacheStorage.set("key", value, 0);
    expect((await cacheStorage.get("key")).value).toBe(value);
  });

  test("An expired timer of a previous value does not delete a newer value of the same key", async () => {
    const cacheStorage = new LocalCacheStorage();
    await cacheStorage.set("key", 1, 50);
    await cacheStorage.delete("key");
    await cacheStorage.set("key", 2, 300);
    await wait(100);
    expect(await cacheStorage.get("key")).toEqual({ value: 2, found: true });
    await cacheStorage.delete("key");
  });

  test("Setting a key again replaces its TTL", async () => {
    const cacheStorage = new LocalCacheStorage();
    await cacheStorage.set("key", 1, 50);
    await cacheStorage.set("key", 2, 0);
    await wait(100);
    expect(await cacheStorage.get("key")).toEqual({ value: 2, found: true });
    await cacheStorage.delete("key");
  });

  test("TTLs longer than the maximum timer delay (~24.8 days) do not expire early", async () => {
    jest.useFakeTimers();
    try {
      const cacheStorage = new LocalCacheStorage();
      const day = 24 * 3600 * 1000;
      await cacheStorage.set("key", 1, 30 * day);
      jest.advanceTimersByTime(25 * day);
      expect((await cacheStorage.get("key")).found).toBe(true);
      jest.advanceTimersByTime(5 * day);
      expect((await cacheStorage.get("key")).found).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
