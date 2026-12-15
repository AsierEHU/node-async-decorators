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
