import {
  batchfy,
  batchfyObject,
  batchWithDefaultOptions,
} from "../../src/batchfy";
import { LocalBatchStorage } from "../../src/batchfy/dataAccess/localBatchStorage";
import { asyncSum, flushPromises, SampleObject } from "../utils";

const storageError = new Error("storage error");

class FailingDeleteBatchStorage extends LocalBatchStorage {
  delete(): void {
    throw storageError;
  }
}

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
