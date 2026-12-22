import { batchWithDefaultOptions } from "../../src/batchfy";
import { BatchStorage } from "../../src/batchfy/business/interfaces";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  collectUnhandledRejections,
  SampleObject,
  flushPromises,
  syncThrowing,
  wait,
  notReturningPromise,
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

  test("[AI] Calls with the same context share one execution and its result", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    const results = await Promise.all([
      func(rn1, rn2),
      func(rn1, rn2),
      func(rn1, rn2),
    ]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2, rn1 + rn2]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Calls with the same context share the rejection", async () => {
    const spyedFunction = jest.fn(asyncRejected);
    const func = batchfy(spyedFunction);
    const results = await Promise.allSettled([func(rn1, rn2), func(rn1, rn2)]);
    expect(results.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Calls with different contexts run separately", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn3]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Original function (for the same context) is called more times if previous batch process has been resolved", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    await Promise.all([func(rn1, rn2), func(rn1, rn2), func(rn1, rn2)]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] Without params' functions use the same context by default", async () => {
    const spyedFunction = jest.fn(asyncUniqueNumber);
    const func = batchfy(spyedFunction);
    const promise1 = func();
    const promise2 = func();
    const promise3 = func();
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
  });

  test("[AI] Storage remove all it's promises when they have been resolved", async () => {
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

  test("[AI] Proxy object with batch works -> Original function is only called once (for the same context) until the promise has been resolved", async () => {
    const sampleObject = new SampleObject();
    const spyedFunction = jest.spyOn(sampleObject, "asyncSum");
    batchfyObject(sampleObject, "asyncSum");
    const promise1 = sampleObject.asyncSum(rn1);
    const promise2 = sampleObject.asyncSum(rn1);
    const promise3 = sampleObject.asyncSum(rn1);
    expect(await promise1).toBe(await promise2);
    expect(await promise2).toBe(await promise3);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Synchronous errors of the original function reject the call", async () => {
    const func = batchfy(syncThrowing);
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
    // Not batched/cached: the next call runs again.
    await expect(func(rn1, rn2)).rejects.toThrow("sync error");
  });

  test("[AI] Functions that do not return a promise work as async functions", async () => {
    const func = batchfy(notReturningPromise);
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn2)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2]);
    const promise = func(rn1, rn2);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(rn1 + rn2);
  });

  test("[AI] A class can decorate its own methods in the constructor", async () => {
    class Counter {
      constructor(private readonly base: number) {
        batchfyObject(this, "add", { context: ([number]) => number });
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
      batchfy(asyncSum, { context: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
    await expect(
      batchfy(asyncSum, { contextKey: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
  });

  test("[AI] Synchronous storage errors reject the call", async () => {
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

  test("[AI] A storage set error does not leave the rejection of the function unhandled", async () => {
    const error = new Error("storage error");
    const func = batchfy(asyncRejected, {
      storage: () => {
        const storage = storageFactory();
        jest.spyOn(storage, "set").mockImplementation(() => {
          throw error;
        });
        return storage;
      },
    });
    const unhandled = await collectUnhandledRejections(async () => {
      await expect(func(rn1, rn2)).rejects.toThrow(error);
    });
    expect(unhandled).toEqual([]);
  });

  test("[AI] Keeps `this` when the decorated function is used as a method", async () => {
    const object = {
      number: rn1,
      getNumber: batchfy(async function (this: { number: number }) {
        return this.number;
      }),
    };
    await expect(object.getNumber()).resolves.toBe(rn1);
  });

  test("[AI] Options set to undefined keep the default values", async () => {
    const func = batchfy(asyncSum, { storage: undefined, onError: undefined });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
  });

  test("[AI] Context keys named like Object.prototype properties work as any other key", async () => {
    for (const key of ["constructor", "toString", "__proto__"]) {
      const spyedFunction = jest.fn(asyncSum);
      const func = batchfy(spyedFunction, { contextKey: () => key });
      await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
      expect(spyedFunction).toHaveBeenCalledTimes(1);
    }
  });

  test("[AI] After a rejection the next call runs again", async () => {
    const spyedFunction = jest
      .fn(asyncSum)
      .mockImplementationOnce(() => asyncRejected(rn1, rn2));
    const func = batchfy(spyedFunction);
    await expect(func(rn1, rn2)).rejects.toThrow("expected error");
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
  });

  test("[AI] A finished context does not release the ones still running", async () => {
    const spyedFunction = jest.fn((time: number) => wait(time));
    const func = batchfy(spyedFunction);
    const slow = func(50);
    await func(1);
    await Promise.all([slow, func(50)]);
    expect(spyedFunction.mock.calls).toEqual([[50], [1]]);
  });

  test("[AI] Functions and instances decorated separately do not share executions", async () => {
    const sum = batchfy(asyncSum);
    const subtract = batchfy(async (a: number, b: number) => a - b);
    await expect(
      Promise.all([sum(rn1, rn2), subtract(rn1, rn2)])
    ).resolves.toEqual([rn1 + rn2, rn1 - rn2]);

    const objects = [new SampleObject(), new SampleObject()];
    const spies = objects.map((object) => jest.spyOn(object, "asyncSum"));
    objects.forEach((object) => batchfyObject(object, "asyncSum"));
    await Promise.all(objects.map((object) => object.asyncSum(rn1)));
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
  });

  test("[AI] Functions that use the same storage share executions for the same context", async () => {
    const batchStorage = storageFactory();
    const spyedFunction = jest.fn(asyncSum);
    const func1 = batchfy(asyncSum, { storage: () => batchStorage });
    const func2 = batchfy(spyedFunction, { storage: () => batchStorage });
    await Promise.all([func1(rn1, rn2), func2(rn1, rn2)]);
    expect(spyedFunction).not.toHaveBeenCalled();
  });

  test("[AI] A function can call itself with another context", async () => {
    const factorial: (n: number) => Promise<number> = batchfy(
      async (n: number) => (n <= 1 ? 1 : n * (await factorial(n - 1)))
    );
    await expect(factorial(5)).resolves.toBe(120);
  });

  const storageError = new Error("storage error");
  const failingDeleteStorage = () => {
    const storage = storageFactory();
    jest.spyOn(storage, "delete").mockImplementation(() => {
      throw storageError;
    });
    return storage;
  };

  test("[AI] Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = batchfy(asyncSum, { storage: failingDeleteStorage });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("[AI] Custom onError receives storage errors", async () => {
    const onError = jest.fn();
    const func = batchfy(asyncSum, { storage: failingDeleteStorage, onError });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(storageError);
  });

  test("[AI] Custom context is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, {
      context: (params) => [params[0]],
    });
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn3)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Custom contextKey is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, { contextKey: () => "same-key" });
    await Promise.all([func(rn1, rn2), func(rn2, rn3)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] batchWithDefaultOptions applies its defaults and lets each call override them", async () => {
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
