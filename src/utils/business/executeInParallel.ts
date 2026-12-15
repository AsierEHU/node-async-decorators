import { parallelify } from "../../parallelify";
import { AsyncTasksResults } from "./interfaces";

function parallelFunctionAdapter(asyncFunction: () => Promise<unknown>) {
  return asyncFunction();
}

export function executeInParallel<
  T extends readonly (() => Promise<unknown>)[] | [],
>(asyncFunctions: T, concurrency: number): Promise<AsyncTasksResults<T>> {
  const parallelFunction = parallelify(parallelFunctionAdapter, {
    concurrency,
    contextKey: () => "",
  });
  const promises = asyncFunctions.map((asyncFunction) =>
    parallelFunction(asyncFunction)
  );
  return Promise.all(promises) as Promise<AsyncTasksResults<T>>;
}
