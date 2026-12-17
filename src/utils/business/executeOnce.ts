import { cachefy, LocalCacheStorage } from "../../cachefy";
import { BasicArrayType } from "../../common";
import { BuildOnceOptions, ExecuteOnce } from "./interfaces";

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
 * Results are kept in memory by reference and never expire. Without
 * `maxEntries`, the memory used grows with each new context: create a new
 * `buildOnce()` when the old results are no longer needed.
 *
 * @param options - `maxEntries` limits the number of results kept, removing
 *   the least recently used ones first.
 * @throws If `maxEntries` is not a positive integer or `Infinity`.
 * @see https://github.com/AsierEHU/node-async-decorators#execute-once
 */
export function buildOnce({ maxEntries }: BuildOnceOptions = {}) {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    storage: () => new LocalCacheStorage({ maxEntries }),
    context: (params) => params[1],
  }) as ExecuteOnce;
}
