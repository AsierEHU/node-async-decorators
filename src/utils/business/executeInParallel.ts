import { callAsync } from "../../common";
import { parallelify } from "../../parallelify";
import { AsyncTasksResults } from "./interfaces";

function parallelFunctionAdapter(asyncFunction: () => Promise<unknown>) {
  return asyncFunction();
}

/**
 * Executes async tasks with at most `concurrency` of them running at the same
 * time.
 *
 * @param asyncFunctions - The tasks, functions that return a promise.
 * @param concurrency - Maximum number of tasks running at the same time: a
 *   positive integer or `Infinity`.
 * @returns The results in the order of the tasks, like `Promise.all`. Rejects
 *   with the first error.
 * @see https://github.com/AsierEHU/node-async-decorators#execute-in-parallel
 */
export function executeInParallel<
  T extends readonly (() => Promise<unknown>)[] | [],
>(asyncFunctions: T, concurrency: number): Promise<AsyncTasksResults<T>> {
  // An invalid concurrency rejects instead of throwing synchronously.
  return callAsync(() => {
    const parallelFunction = parallelify(parallelFunctionAdapter, {
      concurrency,
      contextKey: () => "",
    });
    const promises = asyncFunctions.map((asyncFunction) =>
      parallelFunction(asyncFunction)
    );
    return Promise.all(promises) as Promise<AsyncTasksResults<T>>;
  });
}
