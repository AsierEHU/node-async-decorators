import { buildOnce, executeInBatch, executeInParallel } from "../../src/utils";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  ParallelCounter,
  syncThrowing,
} from "../utils";

describe("Execute once Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();

  test("Execute once function returns expected right results", async () => {
    const once = buildOnce();
    const resultReal = await asyncSum(rn1, rn2);
    const result = await once(() => asyncSum(rn1, rn2), []);
    expect(result).toEqual(resultReal);
  });

  test("Execute once function returns expected exception results", async () => {
    expect.assertions(1);
    const once = buildOnce();
    try {
      await asyncRejected(rn1, rn2);
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(once(() => asyncRejected(rn1, rn2), [])).rejects.toThrow(
          e
        );
    }
  });

  test("Original function is only called once (for the same context)", async () => {
    const once = buildOnce();
    const spyedFunction = jest.fn(asyncSum);
    await Promise.all([
      once(() => spyedFunction(3, 6), []),
      once(() => spyedFunction(4, 7), []),
      once(() => spyedFunction(5, 8), []),
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("Execute once keeps results by reference, so non-serializable values work", async () => {
    const once = buildOnce();
    const client = { query: () => "ok" };
    const result1 = await once(async () => client, ["client"]);
    const result2 = await once(
      async () => ({ query: () => "other" }),
      ["client"]
    );
    expect(result1).toBe(client);
    expect(result2).toBe(client);
  });

  test("Original function is called as many times as different contexts", async () => {
    const once = buildOnce();
    const spyedFunction = jest.fn(asyncSum);
    await Promise.all([
      once(() => spyedFunction(3, 6), ["hello", 5]),
      once(() => spyedFunction(4, 7), ["other"]),
      once(() => spyedFunction(5, 8), [5, "hello"]),
      once(() => spyedFunction(7, 0), []),
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(4);
  });

  test("A function that throws synchronously rejects and runs again on the next call", async () => {
    const once = buildOnce();
    await expect(once(() => syncThrowing(1, 2), ["context"])).rejects.toThrow(
      "sync error"
    );
    await expect(once(() => asyncSum(1, 2), ["context"])).resolves.toBe(3);
  });

  test("maxEntries limits the results kept, removing the least recently used", async () => {
    const once = buildOnce({ maxEntries: 1 });
    const spyedFunction = jest.fn(asyncSum);
    await once(() => spyedFunction(1, 2), ["a"]);
    await once(() => spyedFunction(1, 2), ["b"]);
    await once(() => spyedFunction(1, 2), ["b"]);
    expect(spyedFunction).toHaveBeenCalledTimes(2);
    await once(() => spyedFunction(1, 2), ["a"]);
    expect(spyedFunction).toHaveBeenCalledTimes(3);
  });

  test("An invalid maxEntries throws when building", () => {
    expect(() => buildOnce({ maxEntries: 0 })).toThrow(
      "maxEntries must be a positive integer or Infinity"
    );
  });
});

describe("Execute in parallel Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Execute in parallel function returns expected right results", async () => {
    const tasks = [() => asyncSum(rn1, rn2), () => asyncSum(rn1, rn2)];
    const resultReal = await Promise.all(tasks.map((task) => task()));
    const result = await executeInParallel(tasks, 2);
    expect(result).toEqual(resultReal);
  });

  test("Execute in parallel function returns expected exception results", async () => {
    expect.assertions(1);
    const tasks = [() => asyncSum(rn1, rn2), () => asyncRejected(rn1, rn2)];
    try {
      await Promise.all(tasks.map((task) => task()));
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(executeInParallel(tasks, 2)).rejects.toThrow(e);
    }
  });

  test("The max number of running tasks at the same time is 2", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const tasks = [
      () => wrappedFunction(rn1, rn2),
      () => wrappedFunction(rn1, rn2),
      () => wrappedFunction(rn1, rn3),
      () => wrappedFunction(rn2, rn2),
      () => wrappedFunction(rn2, rn3),
    ];
    await executeInParallel(tasks, 2);
    expect(parallelCounter.getParallelCount()).toBe(2);
    expect(parallelCounter.getParallelFlow()).toStrictEqual([
      1, 2, 1, 2, 1, 2, 1, 2, 1, 0,
    ]);
  });

  test("An invalid concurrency rejects instead of hanging", async () => {
    await expect(executeInParallel([() => asyncSum(1, 2)], 0)).rejects.toThrow(
      "concurrency"
    );
  });

  test("A task that throws synchronously rejects and does not hang", async () => {
    await expect(
      executeInParallel([() => syncThrowing(1, 2), () => asyncSum(1, 2)], 1)
    ).rejects.toThrow("sync error");
  });
});

describe("Execute in batch Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("Execute in batch function returns expected right results", async () => {
    const tasks = [() => asyncSum(rn1, rn2), () => asyncSum(rn1, rn2)];
    const resultReal = await Promise.all(tasks.map((task) => task()));
    const result = await executeInBatch(tasks, 2);
    expect(result).toEqual(resultReal);
  });

  test("Execute in batch function returns expected exception results", async () => {
    expect.assertions(1);
    const tasks = [() => asyncSum(rn1, rn2), () => asyncRejected(rn1, rn2)];
    try {
      await Promise.all(tasks.map((task) => task()));
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(executeInBatch(tasks, 2)).rejects.toThrow(e);
    }
  });

  test("The max number of running tasks is 2 at the same time", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const tasks = [
      () => wrappedFunction(rn1, rn2),
      () => wrappedFunction(rn1, rn2),
      () => wrappedFunction(rn1, rn3),
      () => wrappedFunction(rn2, rn2),
      () => wrappedFunction(rn2, rn3),
    ];
    await executeInBatch(tasks, 2);
    expect(parallelCounter.getParallelCount()).toBe(2);
    expect(parallelCounter.getParallelFlow()).toStrictEqual([
      1, 2, 1, 0, 1, 2, 1, 0, 1, 0,
    ]);
  });

  test("Return an error if receives a negative concurrency parameter", async () => {
    const parallelCounter = new ParallelCounter();
    const wrappedFunction = parallelCounter.wrapFunction(asyncSum);
    const tasks = [
      () => wrappedFunction(rn1, rn2),
      () => wrappedFunction(rn1, rn2),
    ];
    let error: unknown = null;
    try {
      await executeInBatch(tasks, -2);
    } catch (e) {
      error = e;
    }
    expect(error).not.toBe(null);
  });

  test("A batch size that is not a positive number (NaN) is rejected instead of skipping every task", async () => {
    await expect(executeInBatch([() => asyncSum(1, 2)], NaN)).rejects.toThrow(
      "batchSize"
    );
  });

  test("A task that throws synchronously rejects", async () => {
    await expect(executeInBatch([() => syncThrowing(1, 2)], 1)).rejects.toThrow(
      "sync error"
    );
  });
});
