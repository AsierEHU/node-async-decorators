import {
  batchfy,
  batchfyObject,
  batchWithDefaultOptions,
} from "../../src/batchfy";
import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
} from "../../src/cachefy";
import {
  parallelify,
  parallelifyObject,
  parallelWithDefaultOptions,
} from "../../src/parallelify";
import { LocalBatchStorage } from "../../src/batchfy/dataAccess/localBatchStorage";
import { LocalCacheStorage } from "../../src/cachefy/dataAccess/localCacheStorage";
import { LocalTaskQueueRunnerStorage } from "../../src/parallelify/dataAccess/localTaskQueueRunnerStorage";
import { asyncSum, asyncUniqueNumber, ParallelCounter, wait } from "../utils";

class SampleObject {
  private number = 3;
  async asyncSum(number: number) {
    return number + this.number;
  }
}

const storageError = new Error("storage error");

class FailingDeleteBatchStorage extends LocalBatchStorage {
  delete(): void {
    throw storageError;
  }
}

class FailingSetCacheStorage extends LocalCacheStorage {
  async set(): Promise<void> {
    throw storageError;
  }
}

class FailingDeleteTaskQueueRunnerStorage extends LocalTaskQueueRunnerStorage {
  delete(): void {
    throw storageError;
  }
}

/**
 * Lets pending `finally`/`then` callbacks run.
 */
function flushPromises() {
  return wait(0);
}

// Short TTL so LocalCacheStorage expiration timers finish before the test file ends.
const CACHE_TTL = 300;

describe("batchfy factory", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("batchfyObject works with the default configuration", async () => {
    const object = new SampleObject();
    const spyedFunction = jest.spyOn(object, "asyncSum");
    batchfyObject(object, "asyncSum");
    const results = await Promise.all([object.asyncSum(1), object.asyncSum(1)]);
    expect(results).toEqual([4, 4]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = batchfy(asyncSum, {
      storage: () => new FailingDeleteBatchStorage(),
    });
    await expect(func(1, 2)).resolves.toBe(3);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("Custom onError receives storage errors", async () => {
    const onError = jest.fn();
    const func = batchfy(asyncSum, {
      storage: () => new FailingDeleteBatchStorage(),
      onError,
    });
    await expect(func(1, 2)).resolves.toBe(3);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(storageError);
  });

  test("Custom context is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, {
      context: (params) => [params[0]],
    });
    const results = await Promise.all([func(1, 2), func(1, 3)]);
    expect(results).toEqual([3, 3]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Custom contextKey is used to batch calls", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction, { contextKey: () => "same-key" });
    await Promise.all([func(1, 2), func(5, 6)]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("batchWithDefaultOptions applies its defaults and lets each call override them", async () => {
    const onError = jest.fn();
    const overrideOnError = jest.fn();
    const { batchfy } = batchWithDefaultOptions({
      storage: () => new FailingDeleteBatchStorage(),
      onError,
    });
    await batchfy(asyncSum)(1, 2);
    await batchfy(asyncSum, { onError: overrideOnError })(1, 2);
    await flushPromises();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(overrideOnError).toHaveBeenCalledTimes(1);
  });
});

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
});

describe("parallelify factory", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("parallelifyObject works with the given concurrency", async () => {
    const object = new SampleObject();
    const parallelCounter = new ParallelCounter();
    parallelCounter.wrapObject(object, "asyncSum");
    parallelifyObject(object, "asyncSum", { concurrency: 1 });
    const results = await Promise.all([
      object.asyncSum(1),
      object.asyncSum(1),
      object.asyncSum(1),
    ]);
    expect(results).toEqual([4, 4, 4]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("Default onError logs storage errors with console.error", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const func = parallelify(asyncSum, {
      concurrency: 1,
      storage: () => new FailingDeleteTaskQueueRunnerStorage(),
    });
    await expect(func(1, 2)).resolves.toBe(3);
    await flushPromises();
    expect(consoleError).toHaveBeenCalledWith(storageError);
  });

  test("Custom onError receives storage errors", async () => {
    const onError = jest.fn();
    const func = parallelify(asyncSum, {
      concurrency: 1,
      storage: () => new FailingDeleteTaskQueueRunnerStorage(),
      onError,
    });
    await expect(func(1, 2)).resolves.toBe(3);
    await flushPromises();
    expect(onError).toHaveBeenCalledWith(storageError);
  });

  test("Custom context shares the queue between different params", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      concurrency: 1,
      context: () => [],
    });
    await Promise.all([func(1, 2), func(3, 4), func(5, 6)]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("parallelWithDefaultOptions applies its concurrency and lets each call override it", async () => {
    const { parallelify } = parallelWithDefaultOptions({ concurrency: 1 });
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
});
