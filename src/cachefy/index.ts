import {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
  CacheOptions,
  CacheOptionsRequired,
} from "./cacheFactory";

export {
  cachefy,
  cachefyObject,
  cacheWithDefaultOptions,
  CacheOptions,
  CacheOptionsRequired,
};

export { CacheStorage, Cacheable } from "./business/interfaces";
export { LocalCacheStorage } from "./dataAccess/localCacheStorage";

export {
  RedisCacheStorage,
  RedisCacheClient,
} from "./dataAccess/redisCacheStorage";
