import {
  Key,
  MethodParams,
  hash,
  configBuilder,
  proxifyObject,
} from "../common";
import { cachefy as baseCachefy } from "./business/cachefy";
import {
  CacheFunc,
  CacheableFunc,
  CacheableMethodKeys,
  CacheConfiguration,
  CacheOptions,
  CacheOptionsRequired,
  CacheStorage,
} from "./business/interfaces";
import { LocalCacheStorage } from "./dataAccess/localCacheStorage";

const defaultCacheConfiguration: CacheConfiguration = {
  storage: (): CacheStorage => {
    return new LocalCacheStorage();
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
  ttl: 1000,
};

/**
 * Decorates an async function.
 *
 * Calls with the same context get the stored result until it expires (`ttl`);
 * concurrent calls also share the running execution. Only functions with
 * `Cacheable` results are accepted.
 *
 * @param asyncFunc - The async function to decorate. It is not modified.
 * @param options - Common options and the options of cachefy. `ttl` is
 *   required.
 * @returns A function with the same signature as `asyncFunc`.
 * @throws If an option is invalid.
 * @see https://github.com/AsierEHU/node-async-decorators#cachefy
 */
export function cachefy<T extends CacheFunc, C = Parameters<T>>(
  asyncFunc: T & CacheableFunc<T>,
  options: CacheOptionsRequired<Parameters<T>, C>
): T {
  const conf = configBuilder<CacheConfiguration>(
    options,
    defaultCacheConfiguration
  );
  return baseCachefy(asyncFunc, conf);
}

/**
 * Like {@link cachefy}, but replaces the method `methodName` of `target` with
 * its decorated version.
 *
 * Each instance gets its own storage. Only the names of async methods are
 * accepted.
 *
 * @param target - The object whose method is replaced (it is modified).
 * @param methodName - The name of the async method to decorate.
 * @param options - Common options and the options of cachefy. `ttl` is
 *   required.
 * @throws If an option is invalid.
 * @see
 *   https://github.com/AsierEHU/node-async-decorators#decorating-object-methods
 */
export function cachefyObject<
  T extends object,
  K extends CacheableMethodKeys<T>,
  C = MethodParams<T, K>,
>(
  target: T,
  methodName: K,
  options: CacheOptionsRequired<MethodParams<T, K>, C>
) {
  const conf = configBuilder<CacheConfiguration>(
    options,
    defaultCacheConfiguration
  );
  // `methodName` is already restricted to methods with cacheable results.
  return proxifyObject(target, methodName, (asyncFunc) => {
    return baseCachefy(asyncFunc, conf);
  });
}

/**
 * Builds `cachefy` and `cachefyObject` functions that use `options` as their
 * defaults.
 *
 * The options passed to the returned functions override these defaults.
 *
 * @param options - Default options for every decorated function.
 * @throws If an option is invalid.
 * @returns `cachefy` and `cachefyObject`, with every option optional.
 */
export function cacheWithDefaultOptions(options: CacheOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultCacheConfiguration);

  /**
   * Decorates an async function with the default options, overridden by
   * `options`. See the top-level `cachefy`.
   */
  function cachefy<T extends CacheFunc, C = Parameters<T>>(
    asyncFunc: T & CacheableFunc<T>,
    options?: CacheOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<CacheConfiguration>(options, defaultOptions);
    return baseCachefy(asyncFunc, conf);
  }

  /**
   * Replaces the method `methodName` of `target` with its decorated version,
   * using the default options overridden by `options`. See the top-level
   * `cachefyObject`.
   */
  function cachefyObject<
    T extends object,
    K extends CacheableMethodKeys<T>,
    C = MethodParams<T, K>,
  >(target: T, methodName: K, options?: CacheOptions<MethodParams<T, K>, C>) {
    const conf = configBuilder<CacheConfiguration>(options, defaultOptions);
    return proxifyObject(target, methodName, (asyncFunc) => {
      return baseCachefy(asyncFunc, conf);
    });
  }

  return {
    cachefy,
    cachefyObject,
  };
}
