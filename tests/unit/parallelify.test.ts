import { TaskQueueRunner } from "../../src/parallelify/business/taskQueueRunner";
import { flushPromises } from "../utils";
import { LocalTaskQueueRunnerStorage } from "../../src/parallelify/dataAccess/localTaskQueueRunnerStorage";
import { runParallelTestsSuite } from "../suites/parallelify.suite";

describe("Parallel Test (Local storage)", () => {
  runParallelTestsSuite(() => new LocalTaskQueueRunnerStorage());
});

describe("TaskQueueRunner", () => {
  test("A task that throws synchronously does not block the queue", async () => {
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
});
