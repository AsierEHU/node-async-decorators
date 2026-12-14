import { Context, Key, hash, configBuilder, proxifyObject } from "../common";
import { cachefy as baseCachefy } from "./business/cachefy";
import {
  CacheInput,
  CacheFunc,
  CacheableFunc,
  CacheConfiguration,
  CacheStorage,
} from "./business/interfaces";
import { LocalCacheStorage } from "./dataAccess/localCacheStorage";

export type CacheOptions = Partial<CacheConfiguration>;
export type CacheOptionsRequired = CacheOptions &
  Pick<CacheConfiguration, "ttl">;

const defaultCacheConfiguration: CacheConfiguration = {
  storage: (): CacheStorage => {
    return new LocalCacheStorage();
  },
  onError: (error: unknown) => {
    console.error(error);
  },
  context: (params: CacheInput[]): Context => {
    return params;
  },
  contextKey: (context: Context): Key => {
    return hash(context);
  },
  ttl: 1000,
};

export function cachefy<T extends CacheFunc>(
  asyncFunc: T & CacheableFunc<T>,
  options: CacheOptionsRequired
): T {
  const conf = configBuilder(options, defaultCacheConfiguration);
  return baseCachefy(asyncFunc, conf);
}

export function cachefyObject<T extends object>(
  target: T,
  methodName: keyof T,
  options: CacheOptionsRequired
) {
  // Method result types are not known here, so the compile-time cacheable
  // check is skipped (`CacheFunc`); non-serializable results reach onError.
  return proxifyObject(target, methodName, (asyncFunc) => {
    return cachefy<CacheFunc>(asyncFunc, options) as typeof asyncFunc;
  });
}

export function cacheWithDefaultOptions(options: CacheOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultCacheConfiguration);

  function cachefy<T extends CacheFunc>(
    asyncFunc: T & CacheableFunc<T>,
    options?: CacheOptions
  ): T {
    const conf = configBuilder(options, defaultOptions);
    return baseCachefy(asyncFunc, conf);
  }

  function cachefyObject<T extends object>(
    target: T,
    methodName: keyof T,
    options?: CacheOptions
  ) {
    return proxifyObject(target, methodName, (asyncFunc) => {
      return cachefy<CacheFunc>(asyncFunc, options) as typeof asyncFunc;
    });
  }

  return {
    cachefy,
    cachefyObject,
  };
}
