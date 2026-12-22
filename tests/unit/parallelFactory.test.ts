import { parallelify, parallelifyObject } from "../../src/parallelify";
import { ParallelCounter, SampleObject, asyncSum } from "../utils";

// Storage-agnostic behaviour is covered by tests/suites/parallelify.suite.ts.
describe("parallelify factory", () => {
  test("[AI] parallelify works with the given concurrency", async () => {
    const parallelCounter = new ParallelCounter();
    const func = parallelify(parallelCounter.wrapFunction(asyncSum), {
      concurrency: 1,
    });
    const results = await Promise.all([func(1, 2), func(1, 2)]);
    expect(results).toEqual([3, 3]);
    expect(parallelCounter.getParallelCount()).toBe(1);
  });

  test("[AI] parallelifyObject works with the given concurrency", async () => {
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
});
