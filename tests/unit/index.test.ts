import * as library from "../../src";

describe("Public API", () => {
  test("[AI] Exposes every decorator, factory, storage and util, and nothing else", () => {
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
    expect(Object.keys(library).sort()).toEqual(expectedFunctions.sort());
    for (const value of Object.values(library)) {
      expect(typeof value).toBe("function");
    }
  });
});
