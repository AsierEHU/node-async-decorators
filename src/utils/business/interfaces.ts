import { BasicArrayType } from "../../common";

/**
 * Results of a list of async tasks, in the same order (like `Promise.all`).
 * Tuples keep the type of each position.
 */
export type AsyncTasksResults<T extends readonly (() => Promise<unknown>)[]> = {
  -readonly [K in keyof T]: Awaited<ReturnType<T[K]>>;
};

/**
 * Executes `asyncFunction` once per context and returns its result.
 */
export type ExecuteOnce = <R>(
  asyncFunction: () => Promise<R>,
  context: BasicArrayType
) => Promise<R>;

/**
 * Options of `buildOnce`. All are optional.
 */
export interface BuildOnceOptions {
  /**
   * Maximum number of results kept. When it is exceeded, the least recently
   * used result is removed (and executed again if its context is used again).
   * A positive integer or `Infinity` (default: no limit).
   */
  maxEntries?: number;
}
