import { batchfyObject } from "../../src/batchfy";
import { SampleObject } from "../utils";

// Storage-agnostic behaviour is covered by tests/suites/batchfy.suite.ts.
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
});
