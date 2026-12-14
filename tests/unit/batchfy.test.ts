import { LocalBatchStorage } from "../../src/batchfy/dataAccess/localBatchStorage";
import { runBatchTestsSuite } from "../suites/batchfy.suite";

describe("Batch Test (Local storage)", () => {
  runBatchTestsSuite(() => new LocalBatchStorage());
});
