import * as library from "../../src";

describe("Public API", () => {
  test("Exposes every decorator, factory, storage and util", () => {
    const expectedFunctions = [
      "cachefy",
      "cachefyObject",
      "cacheWithDefaultOptions",
      "RedisCacheStorage",
      "batchfy",
      "batchfyObject",
      "batchWithDefaultOptions",
      "parallelify",
      "parallelifyObject",
      "parallelWithDefaultOptions",
      "buildOnce",
      "executeInBatch",
      "executeInParallel",
    ];
    for (const name of expectedFunctions) {
      expect(typeof library[name as keyof typeof library]).toBe("function");
    }
  });
});
