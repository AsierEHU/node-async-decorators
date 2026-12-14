import { parallelify } from "../../parallelify";

function parallelFunctionAdapter(asyncFunction: () => Promise<unknown>) {
  return asyncFunction();
}

export function executeInParallel(
  asyncFunctions: (() => Promise<unknown>)[],
  concurrency: number
) {
  const parallelFunction = parallelify(parallelFunctionAdapter, {
    concurrency,
    contextKey: () => "",
  });
  const promises = asyncFunctions.map((asyncFunction) =>
    parallelFunction(asyncFunction)
  );
  return Promise.all(promises);
}
