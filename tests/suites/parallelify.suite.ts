import { parallelWithDefaultOptions } from "../../src/parallelify";
import { TaskQueueRunnerStorage } from "../../src/parallelify/business/interfaces";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  SampleObject,
  ParallelCounter,
  flushPromises,
  wait,
  syncThrowing,
  notReturningPromise,
} from "../utils";

/**
 * Storage-agnostic parallel test suite. Every storage implementation must pass it.
 */
export const runParallelTestsSuite = (
  storageFactory: () => TaskQueueRunnerStorage
) => {
  const { parallelify, parallelifyObject } = parallelWithDefaultOptions({
    concurrency: 1,
    storage: storageFactory,
  });
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("[AI] Every call runs the original function with its own params", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = parallelify(spyedFunction);
    const results = await Promise.all([
      func(rn1, rn2),
      func(rn1, rn2),
      func(rn1, rn3),
    ]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2, rn1 + rn3]);
    expect(spyedFunction).toHaveBeenCalledTimes(3);
  });

  test("[AI] Rejections are returned to their call", async () => {
    const func = parallelify(asyncRejected);
    await expect(func(rn1, rn2)).rejects.toThrow("expected error");
  });

  test("[AI] Without params' functions use the same context by default", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncUniqueNumber);
    const func = parallelify(wrappedFunction);
    await Promise.all([func(), func(), func(), func()]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] Original function is being called one by one (concurrency 1, same context)", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const func = parallelify(wrappedFunction, { contextKey: () => "test" });
    await Promise.all([func(0, 0), func(1, 1), func(2, 2), func(3, 3)]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] Original function is being called two by two (concurrency 2, same context)", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const func = parallelify(wrappedFunction, {
      contextKey: () => "test",
      concurrency: 2,
    });
    await Promise.all([func(0, 0), func(1, 1), func(2, 2), func(3, 3)]);
    expect(parallelCounter.getParallelCount()).toBe(2);
    expect(parallelCounter.getParallelFlow()).toStrictEqual([
      1, 2, 1, 2, 1, 2, 1, 0,
    ]);
  });

  test("[AI] Original function is being called one by one for each context (concurrency 1, 2 contexts)", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const func = parallelify(wrappedFunction, {
      context: (params) => params[0],
    });
    await Promise.all([
      func(0, 1),
      func(0, 2),
      func(0, 3),
      func(1, 0),
      func(1, 1),
    ]);
    expect(parallelCounter.getParallelCount()).toBe(2);
    expect(parallelCounter.getParallelFlow()).toStrictEqual([
      1, 2, 1, 2, 1, 2, 1, 2, 1, 0,
    ]);
  });

  test("[AI] All the functions work in parallel in the same context if concurrency >= the number of functions", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const func = parallelify(wrappedFunction, {
      contextKey: () => "test",
      concurrency: 3,
    });
    await Promise.all([func(0, 0), func(1, 1), func(2, 2)]);
    expect(parallelCounter.getParallelCount()).toBe(3);
    expect(parallelCounter.getParallelFlow()).toStrictEqual([1, 2, 3, 2, 1, 0]);
  });

  test("[AI] Storage remove all it's taskRunners when the queue has been finalished", async () => {
    const parallelStorage = storageFactory();
    const spyedFunc = jest.spyOn(parallelStorage, "delete");
    const func = parallelify(asyncSum, {
      storage: () => {
        return parallelStorage;
      },
    });
    void func(rn1, rn2);
    void func(rn1, rn3);
    await Promise.all([
      func(rn1, rn2),
      func(rn1, rn2),
      func(rn1, rn3),
      func(rn1, rn3),
      func(rn1, rn3),
      func(rn2, rn3),
    ]);
    expect(spyedFunc).toHaveBeenCalledTimes(3);
  });

  test("[AI] Proxy object with parallelify works -> Original function is being called one by one (concurrency 1, same context)", async () => {
    const parallelCounter = new ParallelCounter();
    const sampleObject = new SampleObject();
    parallelCounter.wrapObject(sampleObject, "asyncSum");
    parallelifyObject(sampleObject, "asyncSum", { contextKey: () => "test" });
    await Promise.all([
      sampleObject.asyncSum(rn1),
      sampleObject.asyncSum(rn2),
      sampleObject.asyncSum(rn1),
    ]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] Concurrency is respected when a task finishes while others are still running (same context)", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(
      parallelCounter.wrapFunction((time: number) => wait(time)),
      { contextKey: () => "test", concurrency: 2 }
    );
    const promises = [func(100), func(10)];
    await wait(30); // the short task has finished, the long one is running
    promises.push(func(50), func(50), func(50));
    await Promise.all(promises);
    expect(parallelCounter.getParallelCount()).toBe(2);
  });

  test("[AI] Errors of the original function reject only their call and the queue goes on", async () => {
    const spyedFunction = jest
      .fn(asyncSum)
      .mockImplementationOnce(syncThrowing)
      .mockImplementationOnce(asyncRejected);
    const func = parallelify(spyedFunction, { contextKey: () => "test" });
    const results = await Promise.allSettled([
      func(rn1, rn2),
      func(rn1, rn2),
      func(rn1, rn2),
    ]);
    expect(results).toEqual([
      { status: "rejected", reason: new Error("sync error") },
      { status: "rejected", reason: new Error("expected error") },
      { status: "fulfilled", value: rn1 + rn2 },
    ]);
  });

  test("[AI] Calls start in order and each one gets its own result, whatever they take", async () => {
    const started: number[] = [];
    const func = parallelify(
      async (id: number, time: number) => {
        started.push(id);
        await wait(time);
        return id;
      },
      { contextKey: () => "test", concurrency: 2 }
    );
    const times = [30, 1, 20, 1, 10];
    const results = await Promise.all(times.map((time, id) => func(id, time)));
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(results).toEqual([0, 1, 2, 3, 4]);
  });

  test("[AI] Infinity concurrency runs every call at the same time", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      contextKey: () => "test",
      concurrency: Infinity,
    });
    await Promise.all(Array.from({ length: 20 }, (_, i) => func(i, i)));
    expect(parallelCounter.getParallelCount()).toBe(20);
  });

  test("[AI] Functions and instances decorated separately have their own queues", async () => {
    const parallelCounter = new ParallelCounter();
    const objects = [new SampleObject(), new SampleObject()];
    for (const object of objects) {
      parallelCounter.wrapObject(object, "asyncSum");
      parallelifyObject(object, "asyncSum");
    }
    await Promise.all(objects.map((object) => object.asyncSum(rn1)));
    expect(parallelCounter.getParallelCount()).toBe(2);
  });

  test("[AI] Functions that use the same storage share the queue for the same context", async () => {
    const parallelCounter = new ParallelCounter();
    const parallelStorage = storageFactory();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const func1 = parallelify(wrappedFunction, {
      storage: () => parallelStorage,
    });
    const func2 = parallelify(wrappedFunction, {
      storage: () => parallelStorage,
    });
    await Promise.all([func1(rn1, rn2), func2(rn1, rn2)]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] Functions that do not return a promise work as async functions", async () => {
    const func = parallelify(notReturningPromise);
    const results = await Promise.all([func(rn1, rn2), func(rn1, rn2)]);
    expect(results).toEqual([rn1 + rn2, rn1 + rn2]);
    const promise = func(rn1, rn2);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(rn1 + rn2);
  });

  test("[AI] A class can decorate its own methods in the constructor", async () => {
    class Counter {
      constructor(private readonly base: number) {
        parallelifyObject(this, "add", { context: ([number]) => number });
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
      parallelify(asyncSum, { context: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
    await expect(
      parallelify(asyncSum, { contextKey: throwing })(rn1, rn2)
    ).rejects.toThrow(error);
  });

  test("[AI] Synchronous storage errors reject the call", async () => {
    const error = new Error("storage error");
    const func = parallelify(asyncSum, {
      storage: () => {
        const storage = storageFactory();
        jest.spyOn(storage, "getOrCreate").mockImplementation(() => {
          throw error;
        });
        return storage;
      },
    });
    await expect(func(rn1, rn2)).rejects.toThrow(error);
  });

  test("[AI] Keeps `this` when the decorated function is used as a method", async () => {
    const object = {
      number: rn1,
      getNumber: parallelify(async function (this: { number: number }) {
        return this.number;
      }),
    };
    await expect(object.getNumber()).resolves.toBe(rn1);
  });

  test("[AI] Invalid concurrency values throw when decorating", () => {
    for (const concurrency of [0, -1, 1.5, NaN]) {
      expect(() => parallelify(asyncSum, { concurrency })).toThrow(
        "concurrency"
      );
    }
    expect(() =>
      parallelify(asyncSum, { concurrency: Infinity })
    ).not.toThrow();
  });

  test("[AI] Options set to undefined keep the default values", async () => {
    const func = parallelify(asyncSum, {
      concurrency: undefined,
      storage: undefined,
    });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
  });

  test("[AI] Context keys named like Object.prototype properties work as any other key", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      contextKey: () => "constructor",
    });
    await expect(
      Promise.all([func(rn1, rn2), func(rn1, rn3)])
    ).resolves.toEqual([rn1 + rn2, rn1 + rn3]);
    expect(parallelCounter.getParallelCount()).toBe(1);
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
    const func = parallelify(asyncSum, { storage: failingDeleteStorage });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("[AI] Custom onError receives storage errors", async () => {
    const onError = jest.fn();
    const func = parallelify(asyncSum, {
      storage: failingDeleteStorage,
      onError,
    });
    await expect(func(rn1, rn2)).resolves.toBe(rn1 + rn2);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(storageError);
  });

  test("[AI] The queue keeps working after a storage delete error", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      storage: failingDeleteStorage,
      onError: () => undefined,
    });
    await func(rn1, rn2);
    await flushPromises();
    await expect(
      Promise.all([func(rn1, rn2), func(rn1, rn2)])
    ).resolves.toEqual([rn1 + rn2, rn1 + rn2]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] Custom context shares the queue between different params", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      context: () => [],
    });
    await Promise.all([func(rn1, rn2), func(rn1, rn3), func(rn2, rn3)]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] parallelWithDefaultOptions applies its concurrency and lets each call override it", async () => {
    const { parallelify } = parallelWithDefaultOptions({
      concurrency: 1,
      storage: storageFactory,
    });
    const defaultCounter = new ParallelCounter();
    const overrideCounter = new ParallelCounter();
    const defaultFunc = parallelify(defaultCounter.wrapFunction(asyncSum));
    const overrideFunc = parallelify(overrideCounter.wrapFunction(asyncSum), {
      concurrency: 3,
    });
    await Promise.all([
      defaultFunc(1, 1),
      defaultFunc(1, 1),
      defaultFunc(1, 1),
    ]);
    await Promise.all([
      overrideFunc(1, 1),
      overrideFunc(1, 1),
      overrideFunc(1, 1),
    ]);
    expect(defaultCounter.getParallelCount()).toBe(1);
    expect(overrideCounter.getParallelCount()).toBe(3);
  });
};
