import { parallelifyObject } from "../../src/parallelify";
import { ParallelCounter, SampleObject } from "../utils";

// Storage-agnostic behaviour is covered by tests/suites/parallelify.suite.ts.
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
});
