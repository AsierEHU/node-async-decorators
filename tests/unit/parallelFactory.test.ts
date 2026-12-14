import {
  parallelify,
  parallelifyObject,
  parallelWithDefaultOptions,
} from "../../src/parallelify";
import { LocalTaskQueueRunnerStorage } from "../../src/parallelify/dataAccess/localTaskQueueRunnerStorage";
import {
  asyncSum,
  flushPromises,
  ParallelCounter,
  SampleObject,
} from "../utils";

const storageError = new Error("storage error");

class FailingDeleteTaskQueueRunnerStorage extends LocalTaskQueueRunnerStorage {
  delete(): void {
    throw storageError;
  }
}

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
