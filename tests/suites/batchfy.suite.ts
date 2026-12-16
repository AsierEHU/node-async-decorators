import { batchWithDefaultOptions } from "../../src/batchfy";
import { BatchStorage } from "../../src/batchfy/business/interfaces";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  sampleObject,
  flushPromises,
  syncThrowing,
} from "../utils";

/**
 * Storage-agnostic batch test suite. Every storage implementation must pass it.
 */
export const runBatchTestsSuite = (storageFactory: () => BatchStorage) => {
  const { batchfy, batchfyObject } = batchWithDefaultOptions({
    storage: storageFactory,
  });
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Batched function returns expected right results", async () => {
    const resultReal = await asyncSum(rn1, rn2);
    const func = batchfy(asyncSum);
    const resultBatched = await func(rn1, rn2);
    expect(resultBatched).toEqual(resultReal);
  });

  test("Batched function returns expected exception results", async () => {
    expect.assertions(1);
    const batchfiedFunc = batchfy(asyncRejected);
    try {
      await asyncRejected(rn1, rn2);
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(batchfiedFunc(rn1, rn2)).rejects.toThrow(e);
    }
  });

  test("Original function is only called once (for the same context) until the promise has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Batched function returns the same result after the batching process finished in every call (for the same context)", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    const promise1 = func(rn1, rn2);
    const promise2 = func(rn1, rn2);
    const promise3 = func(rn1, rn2);
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("Batched function returns different result after the batching process finished in every call (for different context)", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    const promise1 = func(rn1, rn2);
    const promise2 = func(rn1, rn3);
    expect(await promise1).not.toBe(await promise2);
  });

  test("Original function (for the same context) is called more times if previous batch process has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("Original function (for different context) is called same times as contexts before previous batch process has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("Without params' functions use the same context by default", async () => {
    const spyedFunction = jest.fn(asyncUniqueNumber);
    const func = batchfy(spyedFunction);
    const promise1 = func();
    const promise2 = func();
    const promise3 = func();
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("Storage remove all it's promises when they have been resolved", async () => {
    const batchStorage = storageFactory();
    const spyedFunc = jest.spyOn(batchStorage, "delete");
    const func = batchfy(asyncSum, {
      storage: () => {
        return batchStorage;
      },
    });
    await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(spyedFunc).toHaveBeenCalledTimes(2);
  });

  test("Proxy object with batch works -> Original function is only called once (for the same context) until the promise has been resolved", async () => {
    const spyedFunction = jest.spyOn(sampleObject, "asyncSum");
    batchfyObject(sampleObject, "asyncSum");
    const promise1 = sampleObject.asyncSum(rn1);
    const promise2 = sampleObject.asyncSum(rn1);
    const promise3 = sampleObject.asyncSum(rn1);
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Synchronous errors of the original function reject the call", async () => {
    const func = batchfy(syncThrowing);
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
      batchfy(asyncSum, { context: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
    await expect(
      batchfy(asyncSum, { contextKey: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
  });

  test("Synchronous storage errors reject the call", async () => {
    const error = new Error("storage error");
    const func = batchfy(asyncSum, {
      storage: () => {
        const storage = storageFactory();
        jest.spyOn(storage, "get").mockImplementation(() => {
          throw error;
        });
        return storage;
      },
    });
    await expect(func(rn1, rn2)).rejects.toThrow(error);
  });

  test("Context keys named like Object.prototype properties work as any other key", async () => {
    for (const key of ["constructor", "toString", "__proto__"]) {
      const spyedFunction = jest.fn(asyncSum);
      const func = batchfy(spyedFunction, { contextKey: () => key });
      await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
      expect(spyedFunction).toHaveBeenCalledTimes(1);
    }
  });

  const storageError = new Error("storage error");
  const failingDeleteStorage = () => {
    const storage = storageFactory();
    jest.spyOn(storage, "delete").mockImplementation(() => {
      throw storageError;
    });
    return storage;
  };

  test("Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = batchfy(asyncSum, { storage: failingDeleteStorage });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
    consoleError.mockRestore();
  });

  test("Custom onError receives storage errors", async () => {
    const onError = jest.fn();
    const func = batchfy(asyncSum, { storage: failingDeleteStorage, onError });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(storageError);
  });

  test("Custom context is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, {
      context: (params) => [params[0]],
    });
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Custom contextKey is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, { contextKey: () => "same-key" });
    await Promise.all([func(rn1, rn2), func(rn2, rn3)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("batchWithDefaultOptions applies its defaults and lets each call override them", async () => {
    const onError = jest.fn();
    const overrideOnError = jest.fn();
    const { batchfy } = batchWithDefaultOptions({
      storage: failingDeleteStorage,
      onError,
    });
    await batchfy(asyncSum)(rn1, rn2);
    await batchfy(asyncSum, { onError: overrideOnError })(rn1, rn2);
    await flushPromises();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(overrideOnError).toHaveBeenCalledTimes(1);
  });
};
