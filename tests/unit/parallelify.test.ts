import { LocalTaskQueueRunnerStorage } from "../../src/parallelify/dataAccess/localTaskQueueRunnerStorage";
import { runParallelTestsSuite } from "../suites/parallelify.suite";

describe("Parallel Test (Local storage)", () => {
  runParallelTestsSuite(() => new LocalTaskQueueRunnerStorage());
});
