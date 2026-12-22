import { batchfy, batchfyObject } from "../../src/batchfy";
import { SampleObject, asyncSum } from "../utils";

// Storage-agnostic behaviour is covered by tests/suites/batchfy.suite.ts.
describe("batchfy factory", () => {
  test("[AI] batchfy works with the default configuration", async () => {
    const spyedFunction = jest.fn(asyncSum);
    const func = batchfy(spyedFunction);
    const results = await Promise.all([func(1, 2), func(1, 2)]);
    expect(results).toEqual([3, 3]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] batchfyObject works with the default configuration", async () => {
    const object = new SampleObject();
    const spyedFunction = jest.spyOn(object, "asyncSum");
    batchfyObject(object, "asyncSum");
    const results = await Promise.all([object.asyncSum(1), object.asyncSum(1)]);
    expect(results).toEqual([4, 4]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });
});
