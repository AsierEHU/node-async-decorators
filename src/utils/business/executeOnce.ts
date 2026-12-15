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
 * Executes `asyncFunction` once per context and returns its result.
 * Results are kept in memory by reference.
 */
export type ExecuteOnce = <R>(
  asyncFunction: () => Promise<R>,
  context: BasicArrayType
) => Promise<R>;

export function buildOnce(): ExecuteOnce {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    context: (params) => params[1],
  }) as ExecuteOnce;
}
