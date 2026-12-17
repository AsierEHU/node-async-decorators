import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
} from "./cacheFactory";

export { cachefy, cachefyObject, cacheWithDefaultOptions };

export type {
  CacheStorage,
  Cacheable,
  CacheableFunc,
  CacheableMethodKeys,
  CacheFunc,
  CacheOptions,
  CacheOptionsRequired,
  CacheOutput,
  RedisCacheClient,
} from "./business/interfaces";
export { LocalCacheStorage } from "./dataAccess/localCacheStorage";

export { RedisCacheStorage } from "./dataAccess/redisCacheStorage";
