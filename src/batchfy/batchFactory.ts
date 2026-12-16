import {
  AsyncMethodKeys,
  Key,
  MethodParams,
  hash,
  configBuilder,
  proxifyObject,
} from "../common";
import {
  BatchConfiguration,
  BatchOptions,
  BatchOptionsRequired,
  BatchFunc,
  BatchStorage,
} from "./business/interfaces";
import { batchfy as baseBatchfy } from "./business/batchfy";
import { LocalBatchStorage } from "./dataAccess/localBatchStorage";

const defaultBatchConfiguration: BatchConfiguration = {
  storage: (): BatchStorage => {
    return new LocalBatchStorage();
  },
  onError: (error: unknown) => {
    console.error(error);
  },
  context: (params: unknown[]): unknown => {
    return params;
  },
  contextKey: (context: unknown): Key => {
    return hash(context);
  },
};

/**
 * Decorates an async function.
 *
 * Concurrent calls with the same context share a single execution: they all get
 * the result (or error) of the call that is already running.
 *
 * @param asyncFunc - The async function to decorate. It is not modified.
 * @param options - Common options and the options of batchfy. All options are
 *   optional.
 * @returns A function with the same signature as `asyncFunc`.
 * @throws If an option is invalid.
 * @see https://github.com/AsierEHU/node-async-decorators#batchfy
 */
export function batchfy<T extends BatchFunc, C = Parameters<T>>(
  asyncFunc: T,
  options?: BatchOptionsRequired<Parameters<T>, C>
): T {
  const conf = configBuilder<BatchConfiguration>(
    options,
    defaultBatchConfiguration
  );
  return baseBatchfy(asyncFunc, conf);
}

/**
 * Like {@link batchfy}, but replaces the method `methodName` of `target` with
 * its decorated version.
 *
 * Each instance gets its own storage. Only the names of async methods are
 * accepted.
 *
 * @param target - The object whose method is replaced (it is modified).
 * @param methodName - The name of the async method to decorate.
 * @param options - Common options and the options of batchfy. All options are
 *   optional.
 * @throws If an option is invalid.
 * @see
 *   https://github.com/AsierEHU/node-async-decorators#decorating-object-methods
 */
export function batchfyObject<
  T extends object,
  K extends AsyncMethodKeys<T>,
  C = MethodParams<T, K>,
>(
  target: T,
  methodName: K,
  options?: BatchOptionsRequired<MethodParams<T, K>, C>
) {
  const conf = configBuilder<BatchConfiguration>(
    options,
    defaultBatchConfiguration
  );
  return proxifyObject(target, methodName, (asyncFunc) => {
    return baseBatchfy(asyncFunc, conf);
  });
}

/**
 * Builds `batchfy` and `batchfyObject` functions that use `options` as their
 * defaults.
 *
 * The options passed to the returned functions override these defaults.
 *
 * @param options - Default options for every decorated function.
 * @throws If an option is invalid.
 * @returns `batchfy` and `batchfyObject`, with every option optional.
 */
export function batchWithDefaultOptions(options: BatchOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultBatchConfiguration);

  /**
   * Decorates an async function with the default options, overridden by
   * `options`. See the top-level `batchfy`.
   */
  function batchfy<T extends BatchFunc, C = Parameters<T>>(
    asyncFunc: T,
    options?: BatchOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<BatchConfiguration>(options, defaultOptions);
    return baseBatchfy(asyncFunc, conf);
  }

  /**
   * Replaces the method `methodName` of `target` with its decorated version,
   * using the default options overridden by `options`. See the top-level
   * `batchfyObject`.
   */
  function batchfyObject<
    T extends object,
    K extends AsyncMethodKeys<T>,
    C = MethodParams<T, K>,
  >(target: T, methodName: K, options?: BatchOptions<MethodParams<T, K>, C>) {
    const conf = configBuilder<BatchConfiguration>(options, defaultOptions);
    return proxifyObject(target, methodName, (asyncFunc) => {
      return baseBatchfy(asyncFunc, conf);
    });
  }

  return {
    batchfy,
    batchfyObject,
  };
}
