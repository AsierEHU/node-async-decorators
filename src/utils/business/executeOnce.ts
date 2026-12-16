import { cachefy } from "../../cachefy";
import { BasicArrayType } from "../../common";
import { ExecuteOnce } from "./interfaces";

function buildOnceAdapter(
  asyncFunction: () => Promise<unknown>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  context: BasicArrayType
) {
  return asyncFunction();
}

/**
 * Returns a function that executes `asyncFunction` once per context and returns
 * its result.
 *
 * Results are kept in memory by reference and are never removed, so the memory
 * used grows with each new context. Create a new `buildOnce()` when the old
 * results are no longer needed.
 *
 * @see https://github.com/AsierEHU/node-async-decorators#execute-once
 */
export function buildOnce() {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    context: (params) => params[1],
  }) as ExecuteOnce;
}
