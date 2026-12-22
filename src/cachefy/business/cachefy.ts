import { callAsync, Key } from "../../common";
import { buildBatchRunner } from "../../batchfy/business/batchfy";
import { LocalBatchStorage } from "../../batchfy/dataAccess/localBatchStorage";
import { CacheConfiguration, CacheFunc } from "./interfaces";

export function cachefy<T extends CacheFunc>(
  asyncFunc: T,
  conf: CacheConfiguration
): T {
  if (!Number.isFinite(conf.ttl))
    throw new Error("ttl must be a finite number of milliseconds");
  const cacheStorage = conf.storage();
  // Concurrent calls with the same context share the cache lookup and the
  // execution, as with batchfy.
  const runBatched = buildBatchRunner({
    storage: () => new LocalBatchStorage(),
    onError: (error) => conf.onError(error),
  });

  async function getOrExecute(
    key: Key,
    execute: () => Promise<unknown>
  ): Promise<unknown> {
    try {
      const { value, found } = await cacheStorage.get(key);
      if (found) return value;
    } catch (error) {
      // Unreadable entries (e.g. stored by an older version) count as a miss.
      conf.onError(error);
    }

    const promise = callAsync(execute);
    promise
      .then(async (value) => {
        try {
          await cacheStorage.set(key, value, conf.ttl);
        } catch (error) {
          conf.onError(error);
        }
      })
      .catch(() => {
        return;
      });
    return promise;
  }

  const cachefyedFunction = function (this: unknown, ...params) {
    // Synchronous throws (function, context, contextKey) reject the call.
    return callAsync(() => {
      // The key is computed once per call and shared with the batch runner.
      const key = conf.contextKey(conf.context(params));
      // Forwards `this`, so it also works as a method.
      return runBatched(key, () =>
        getOrExecute(key, () => asyncFunc.apply(this, params))
      );
    });
  } as T;

  return cachefyedFunction;
}
