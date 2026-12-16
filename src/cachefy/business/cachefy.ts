import { batchfy } from "../../batchfy";
import { Key } from "../../common";
import { CacheConfiguration, CacheFunc } from "./interfaces";

export function cachefy<T extends CacheFunc>(
  asyncFunc: T,
  conf: CacheConfiguration
): T {
  const cacheStorage = conf.storage();
  // Writes in progress: a call that arrives before the write ends waits for
  // it instead of missing the cache and running the function again.
  const pendingWrites = new Map<Key, Promise<void>>();

  const cachefyedFunction = async function (...params) {
    const context = conf.context(params);
    const key = conf.contextKey(context);

    await pendingWrites.get(key);
    try {
      const { value, found } = await cacheStorage.get(key);
      if (found) return value;
    } catch (error) {
      // Unreadable entries (e.g. stored by an older version) count as a miss.
      conf.onError(error);
    }

    const promise = asyncFunc(...params);
    promise
      .then(async (value) => {
        const write = (async () => {
          try {
            await cacheStorage.set(key, value, conf.ttl);
          } catch (error) {
            conf.onError(error);
          }
        })();
        pendingWrites.set(key, write);
        await write;
        // Batching runs one execution per key at a time, so no write overlaps.
        pendingWrites.delete(key);
      })
      .catch(() => {
        return;
      });
    return promise;
  } as T;

  const batchfyedCachefyedFunction = batchfy(cachefyedFunction, {
    context: conf.context,
    contextKey: conf.contextKey,
    onError: conf.onError,
  });

  return batchfyedCachefyedFunction;
}
