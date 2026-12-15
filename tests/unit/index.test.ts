import * as library from "../../src";

describe("Public API", () => {
  test("Exposes every decorator, factory, storage and util", () => {
    const expectedFunctions = [
      "cachefy",
      "cachefyObject",
      "cacheWithDefaultOptions",
      "RedisCacheStorage",
      "LocalCacheStorage",
      "batchfy",
      "batchfyObject",
      "batchWithDefaultOptions",
      "LocalBatchStorage",
      "parallelify",
      "parallelifyObject",
      "parallelWithDefaultOptions",
      "LocalTaskQueueRunnerStorage",
      "TaskQueueRunner",
      "buildOnce",
      "executeInBatch",
      "executeInParallel",
    ];
    for (const name of expectedFunctions) {
      expect(typeof library[name as keyof typeof library]).toBe("function");
    }
  });
});
