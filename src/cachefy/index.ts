import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
} from "./cacheFactory";

export { cachefy, cachefyObject, cacheWithDefaultOptions };

export {
  CacheStorage,
  Cacheable,
  CacheOptions,
  CacheOptionsRequired,
  RedisCacheClient,
} from "./business/interfaces";
export { LocalCacheStorage } from "./dataAccess/localCacheStorage";

export { RedisCacheStorage } from "./dataAccess/redisCacheStorage";
