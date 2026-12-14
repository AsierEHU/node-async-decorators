import { cachefyObject } from "../../src/cachefy";
import { SampleObject, wait } from "../utils";

// Short TTL so LocalCacheStorage expiration timers finish before the test file ends.
const CACHE_TTL = 300;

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
});
