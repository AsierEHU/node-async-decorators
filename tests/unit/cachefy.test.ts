import { cachefy } from "../../src/cachefy";
import { LocalCacheStorage } from "../../src/cachefy/dataAccess/localCacheStorage";
import { runCacheTestsSuite } from "../suites/cachefy.suite";
import { uniqueNumber, asyncSum, wait } from "../utils";

describe("Cache Test (Local storage)", () => {
  runCacheTestsSuite(() => new LocalCacheStorage());
});

describe("Local cache storage", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Storage remove all it's results when TTL has been expired", async () => {
    const cacheStorage = new LocalCacheStorage();
    const spyedFunc = jest.spyOn(cacheStorage, "delete");
    const func = cachefy(asyncSum, {
      ttl: 1000,
      storage: () => {
        return cacheStorage;
      },
    });
    await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    await wait(2000);
    expect(spyedFunc).toHaveBeenCalledTimes(2);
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
