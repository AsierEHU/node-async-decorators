import { callAsync, Key } from "../../common";
import { BatchConfiguration, BatchFunc, BatchOutput } from "./interfaces";

/**
 * Shares the execution of concurrent calls with the same key: while the
 * promise of a key is pending, `runBatched` returns it instead of calling
 * `run` again.
 */
export function buildBatchRunner(
  conf: Pick<BatchConfiguration, "storage" | "onError">
) {
  const storage = conf.storage();

  return function runBatched(
    key: Key,
    run: () => Promise<BatchOutput>
  ): Promise<BatchOutput> {
    const { value, found } = storage.get(key);
    if (found) return value;

    // Only promises are stored, even if the function does not return one.
    const promise = callAsync(run);
    // Before `storage.set`: if it throws, the promise is already handled.
    promise
      .finally(() => {
        try {
          storage.delete(key);
        } catch (error) {
          conf.onError(error);
        }
      })
      .catch(() => {
        return;
      });
    storage.set(key, promise);
    return promise;
  };
}

export function batchfy<T extends BatchFunc>(
  asyncFunc: T,
  conf: BatchConfiguration
): T {
  const runBatched = buildBatchRunner(conf);

  const batchfyedFunction = function (this: unknown, ...params) {
    // Synchronous throws (function, context, contextKey, storage) reject the call.
    return callAsync(() => {
      const key = conf.contextKey(conf.context(params));
      // Forwards `this`, so it also works as a method.
      return runBatched(key, () => asyncFunc.apply(this, params));
    });
  } as T;

  return batchfyedFunction;
}
