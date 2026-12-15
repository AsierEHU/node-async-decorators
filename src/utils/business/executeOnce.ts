import { cachefy } from "../../cachefy";
import { BasicArrayType } from "../../common";

function buildOnceAdapter(
  asyncFunction: () => Promise<unknown>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  context: BasicArrayType
) {
  return asyncFunction();
}

/**
 * Returns a function that executes `asyncFunction` once per context and
 * returns its result. Results are kept in memory by reference.
 */
export function buildOnce() {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    context: (params) => params[1],
  }) as <R>(
    asyncFunction: () => Promise<R>,
    context: BasicArrayType
  ) => Promise<R>;
}
