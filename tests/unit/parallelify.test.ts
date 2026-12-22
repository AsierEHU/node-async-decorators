import { TaskQueueRunner } from "../../src/parallelify/business/taskQueueRunner";
import { flushPromises, wait } from "../utils";
import { LocalTaskQueueRunnerStorage } from "../../src/parallelify/dataAccess/localTaskQueueRunnerStorage";
import { runParallelTestsSuite } from "../suites/parallelify.suite";

describe("Parallel Test (Local storage)", () => {
  runParallelTestsSuite(() => new LocalTaskQueueRunnerStorage());
});

describe("TaskQueueRunner", () => {
  test("[AI] A task that throws synchronously does not block the queue", async () => {
    const onFinished = jest.fn();
    const runner = new TaskQueueRunner({ concurrency: 1, onFinished });
    const next = jest.fn(async () => 1);
    runner.push(() => {
      throw new Error("sync error");
    });
    runner.push(next);
    await flushPromises();
    expect(next).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  test("[AI] Runs a large queue in order (FIFO) and finishes once", async () => {
    const onFinished = jest.fn();
    const runner = new TaskQueueRunner({ concurrency: 3, onFinished });
    const order: number[] = [];
    const total = 10_000;
    for (let i = 0; i < total; i++)
      runner.push(async () => {
        order.push(i);
      });
    await wait(50);
    expect(order).toEqual(Array.from({ length: total }, (_, i) => i));
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  test("[AI] A task can push more tasks, which also respect the concurrency", async () => {
    const onFinished = jest.fn();
    const runner = new TaskQueueRunner({ concurrency: 1, onFinished });
    const events: string[] = [];
    runner.push(async () => {
      runner.push(async () => {
        events.push("inner");
      });
      events.push("outer start");
      await wait(5);
      events.push("outer end");
    });
    await wait(30);
    expect(events).toEqual(["outer start", "outer end", "inner"]);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  test("[AI] Can be used again after finishing", async () => {
    const onFinished = jest.fn();
    const runner = new TaskQueueRunner({ concurrency: 2, onFinished });
    const task = jest.fn(async () => 1);
    runner.push(task);
    await flushPromises();
    runner.push(task);
    await flushPromises();
    expect(task).toHaveBeenCalledTimes(2);
    expect(onFinished).toHaveBeenCalledTimes(2);
  });
});
