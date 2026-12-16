import { AsyncTasksResults } from "./interfaces";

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
    const chunkResults = await Promise.all(
      chunk.map((asyncFunction) => {
        return asyncFunction();
      })
    );
    results.push(...chunkResults);
  }
  return results as AsyncTasksResults<T>;
}
