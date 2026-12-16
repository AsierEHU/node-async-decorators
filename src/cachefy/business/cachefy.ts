import { batchfy } from "../../batchfy";
import { CacheConfiguration, CacheFunc } from "./interfaces";

export function cachefy<T extends CacheFunc>(
  asyncFunc: T,
  conf: CacheConfiguration
): T {
  if (!Number.isFinite(conf.ttl))
    throw new Error("ttl must be a finite number of milliseconds");
  const cacheStorage = conf.storage();

  const cachefyedFunction = async function (this: unknown, ...params) {
    const context = conf.context(params);
    const key = conf.contextKey(context);

    try {
      const { value, found } = await cacheStorage.get(key);
      if (found) return value;
    } catch (error) {
      // Unreadable entries (e.g. stored by an older version) count as a miss.
      conf.onError(error);
    }

    // Forwards `this`, so it also works as a method.
    const promise = asyncFunc.apply(this, params);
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
  } as T;

  // Configuration callbacks are plain functions, not methods that use `this`.
  /* eslint-disable @typescript-eslint/unbound-method */
  const batchfyedCachefyedFunction = batchfy(cachefyedFunction, {
    context: conf.context,
    contextKey: conf.contextKey,
    onError: conf.onError,
  });
  /* eslint-enable @typescript-eslint/unbound-method */

  return batchfyedCachefyedFunction;
}
