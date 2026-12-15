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
  CacheStorage,
} from "./business/interfaces";
import { LocalCacheStorage } from "./dataAccess/localCacheStorage";

/**
 * `P`: params received by `context`; `C`: context passed to `contextKey`.
 * Both are inferred from the decorated function and the given options.
 */
export type CacheOptions<
  P extends unknown[] = unknown[],
  C = unknown,
> = Partial<CacheConfiguration<P, C>>;
export type CacheOptionsRequired<
  P extends unknown[] = unknown[],
  C = unknown,
> = CacheOptions<P, C> & Pick<CacheConfiguration, "ttl">;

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

export function cacheWithDefaultOptions(options: CacheOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultCacheConfiguration);

  function cachefy<T extends CacheFunc, C = Parameters<T>>(
    asyncFunc: T & CacheableFunc<T>,
    options?: CacheOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<CacheConfiguration>(options, defaultOptions);
    return baseCachefy(asyncFunc, conf);
  }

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
