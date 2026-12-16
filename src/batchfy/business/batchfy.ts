import { callAsync } from "../../common";
import { BatchConfiguration, BatchFunc } from "./interfaces";

export function batchfy<T extends BatchFunc>(
  asyncFunc: T,
  conf: BatchConfiguration
): T {
  const storage = conf.storage();

  const batchfyedFunction = function (this: unknown, ...params) {
    // Synchronous throws (function, context, contextKey, storage) reject the call.
    return callAsync(() => {
      const key = conf.contextKey(conf.context(params));

      const { value, found } = storage.get(key);
      if (found) return value;

      // Forwards `this`, so it also works as a method.
      const promise = asyncFunc.apply(this, params);
      storage.set(key, promise);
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
      return promise;
    });
  } as T;

  return batchfyedFunction;
}
