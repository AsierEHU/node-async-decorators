import { callAsync } from "../../common";
import { AsyncTasksResults } from "./interfaces";

/**
 * Executes async tasks in consecutive batches of `batchSize` tasks.
 *
 * Every task of a batch starts at the same time, and the next batch starts when
 * the whole batch has finished.
 *
 * @param asyncFunctions - The tasks, functions that return a promise.
 * @param batchSize - Number of tasks in each batch. Must be greater than 0.
 * @returns The results in the order of the tasks, like `Promise.all`. Rejects
 *   with the first error.
 * @see https://github.com/AsierEHU/node-async-decorators#execute-in-batch
 */
export async function executeInBatch<
  T extends readonly (() => Promise<unknown>)[] | [],
>(asyncFunctions: T, batchSize: number): Promise<AsyncTasksResults<T>> {
  // Also rejects NaN, which would otherwise skip every task.
  if (!(batchSize > 0)) throw new Error("batchSize must be a positive integer");

  const chunks = [];
  for (let i = 0; i < asyncFunctions.length; i += batchSize) {
    const chunk = asyncFunctions.slice(i, i + batchSize);
    chunks.push(chunk);
  }

  const results: unknown[] = [];
  for (const chunk of chunks) {
    // A synchronous throw must not hide the rejections of the same batch.
    const chunkResults = await Promise.all(
      chunk.map((asyncFunction) => callAsync(asyncFunction))
    );
    results.push(...chunkResults);
  }
  return results as AsyncTasksResults<T>;
}
