import { buildOnce, executeInBatch, executeInParallel } from "../../src/utils";
import {
  uniqueNumber,
  asyncSum,
  asyncRejected,
  asyncUniqueNumber,
  collectUnhandledRejections,
  ParallelCounter,
  syncThrowing,
  wait,
} from "../utils";

describe("Execute once Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();

  test("[AI] Execute once function returns expected right results", async () => {
    const once = buildOnce();
    const resultReal = await asyncSum(rn1, rn2);
    const result = await once(() => asyncSum(rn1, rn2), []);
    expect(result).toEqual(resultReal);
  });

  test("[AI] Execute once function returns expected exception results", async () => {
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

  test("[AI] Original function is only called once (for the same context)", async () => {
    const once = buildOnce();
    const spyedFunction = jest.fn(asyncSum);
    await Promise.all([
      once(() => spyedFunction(3, 6), []),
      once(() => spyedFunction(4, 7), []),
      once(() => spyedFunction(5, 8), []),
    ]);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Execute once keeps results by reference, so non-serializable values work", async () => {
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

  test("[AI] Original function is called as many times as different contexts", async () => {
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

  test("[AI] Rejections are not kept: the next call runs again", async () => {
    const once = buildOnce();
    await expect(once(() => asyncRejected(1, 2), [])).rejects.toThrow(
      "expected error"
    );
    await expect(once(() => asyncSum(1, 2), [])).resolves.toBe(3);
  });

  test("[AI] Functions without result are also executed once", async () => {
    const once = buildOnce();
    const spyedFunction = jest.fn(async () => undefined);
    await once(spyedFunction, []);
    await once(spyedFunction, []);
    expect(spyedFunction).toHaveBeenCalledTimes(1);
  });

  test("[AI] Each buildOnce keeps its own results", async () => {
    const once1 = buildOnce();
    const once2 = buildOnce();
    await expect(once1(async () => 1, ["context"])).resolves.toBe(1);
    await expect(once2(async () => 2, ["context"])).resolves.toBe(2);
  });

  test("[AI] A function that throws synchronously rejects and runs again on the next call", async () => {
    const once = buildOnce();
    await expect(once(() => syncThrowing(1, 2), ["context"])).rejects.toThrow(
      "sync error"
    );
    await expect(once(() => asyncSum(1, 2), ["context"])).resolves.toBe(3);
  });
});

describe("Execute in parallel Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("[AI] Execute in parallel function returns expected right results", async () => {
    const tasks = [() => asyncSum(rn1, rn2), () => asyncSum(rn1, rn2)];
    const resultReal = await Promise.all(tasks.map((task) => task()));
    const result = await executeInParallel(tasks, 2);
    expect(result).toEqual(resultReal);
  });

  test("[AI] Execute in parallel function returns expected exception results", async () => {
    expect.assertions(1);
    const tasks = [() => asyncSum(rn1, rn2), () => asyncRejected(rn1, rn2)];
    try {
      await Promise.all(tasks.map((task) => task()));
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(executeInParallel(tasks, 2)).rejects.toThrow(e);
    }
  });

  test("[AI] The max number of running tasks at the same time is 2", async () => {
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

  test("[AI] Results keep the order of the tasks, whatever they take", async () => {
    const tasks = [20, 1, 10].map((time) => async () => {
      await wait(time);
      return time;
    });
    await expect(executeInParallel(tasks, 2)).resolves.toEqual([20, 1, 10]);
  });

  test("[AI] The same task can be repeated: every position runs", async () => {
    const task = jest.fn(asyncUniqueNumber);
    const results = await executeInParallel([task, task, task], 2);
    expect(new Set(results).size).toBe(3);
    expect(task).toHaveBeenCalledTimes(3);
  });

  test("[AI] An empty list resolves to an empty array", async () => {
    await expect(executeInParallel([], 2)).resolves.toEqual([]);
  });

  test("[AI] An invalid concurrency rejects instead of hanging", async () => {
    for (const concurrency of [0, -1, 1.5, NaN]) {
      await expect(
        executeInParallel([() => asyncSum(1, 2)], concurrency)
      ).rejects.toThrow("concurrency");
    }
  });

  test("[AI] A task that throws synchronously rejects and does not hang", async () => {
    await expect(
      executeInParallel([() => syncThrowing(1, 2), () => asyncSum(1, 2)], 1)
    ).rejects.toThrow("sync error");
  });
});

describe("Execute in batch Test", () => {
  const rn1 = uniqueNumber();
  const rn2 = uniqueNumber();
  const rn3 = uniqueNumber();

  test("[AI] Execute in batch function returns expected right results", async () => {
    const tasks = [() => asyncSum(rn1, rn2), () => asyncSum(rn1, rn2)];
    const resultReal = await Promise.all(tasks.map((task) => task()));
    const result = await executeInBatch(tasks, 2);
    expect(result).toEqual(resultReal);
  });

  test("[AI] Execute in batch function returns expected exception results", async () => {
    expect.assertions(1);
    const tasks = [() => asyncSum(rn1, rn2), () => asyncRejected(rn1, rn2)];
    try {
      await Promise.all(tasks.map((task) => task()));
    } catch (e: unknown) {
      if (e instanceof Error)
        await expect(executeInBatch(tasks, 2)).rejects.toThrow(e);
    }
  });

  test("[AI] The max number of running tasks is 2 at the same time", async () => {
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

  test("[AI] A synchronous throw does not leave the rejections of its batch unhandled", async () => {
    const lastTask = jest.fn(asyncUniqueNumber);
    const unhandled = await collectUnhandledRejections(async () => {
      await expect(
        executeInBatch(
          [() => asyncRejected(1, 2), () => syncThrowing(1, 2), lastTask],
          3
        )
      ).rejects.toThrow("expected error");
    });
    expect(unhandled).toEqual([]);
    // Same as with an async rejection: the whole batch starts.
    expect(lastTask).toHaveBeenCalledTimes(1);
  });

  test("[AI] Results keep the order of the tasks, whatever they take", async () => {
    const tasks = [20, 1, 10].map((time) => async () => {
      await wait(time);
      return time;
    });
    await expect(executeInBatch(tasks, 2)).resolves.toEqual([20, 1, 10]);
  });

  test("[AI] An empty list resolves to an empty array", async () => {
    await expect(executeInBatch([], 2)).resolves.toEqual([]);
  });

  test("[AI] A batch size larger than the list runs every task at the same time", async () => {
    for (const batchSize of [10, Infinity]) {
      const parallelCounter = new ParallelCounter();
      const task = parallelCounter.wrapFunction(asyncUniqueNumber);
      await executeInBatch([task, task, task], batchSize);
      expect(parallelCounter.getParallelCount()).toBe(3);
    }
  });

  test("[AI] The next batches do not start after an error", async () => {
    const nextTask = jest.fn(asyncUniqueNumber);
    await expect(
      executeInBatch([() => asyncRejected(rn1, rn2), nextTask], 1)
    ).rejects.toThrow("expected error");
    expect(nextTask).not.toHaveBeenCalled();
  });

  test("[AI] A batch size that is not a positive number rejects without running any task", async () => {
    const task = jest.fn(asyncUniqueNumber);
    for (const batchSize of [0, -2, NaN]) {
      await expect(executeInBatch([task], batchSize)).rejects.toThrow(
        "batchSize"
      );
    }
    expect(task).not.toHaveBeenCalled();
  });

  test("[AI] A task that throws synchronously rejects", async () => {
    await expect(executeInBatch([() => syncThrowing(1, 2)], 1)).rejects.toThrow(
      "sync error"
    );
  });
});
