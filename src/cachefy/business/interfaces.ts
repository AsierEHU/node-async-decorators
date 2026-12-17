import { AsyncFunction, Key, StorageResult } from "../../common";

export type CacheOutput = unknown;

export type CacheFunc = AsyncFunction;

type CacheablePrimitive =
  string | number | boolean | bigint | null | undefined | void;

type CacheableLeaf =
  CacheablePrimitive | Date | RegExp | Error | ArrayBuffer | ArrayBufferView;

/**
 * Values every built-in storage can cache: the types supported by the V8
 * structured clone format used by `RedisCacheStorage`.
 * Functions, symbols and objects with methods map to `never`.
 * Class instances are accepted structurally but come back as plain objects.
 */
export type Cacheable<T> = T extends CacheableLeaf
  ? T
  : // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    T extends Function | symbol
    ? never
    : T extends Map<infer K, infer V>
      ? Map<Cacheable<K>, Cacheable<V>>
      : T extends Set<infer V>
        ? Set<Cacheable<V>>
        : T extends object
          ? { [P in keyof T]: Cacheable<T[P]> }
          : never;

type IsAny<T> = 0 extends 1 & T ? true : false;

export type IsCacheable<T> =
  IsAny<T> extends true
    ? true
    : unknown extends T
      ? true
      : [T] extends [Cacheable<T>]
        ? true
        : false;

/**
 * Resolves to `unknown` when the function result can be cached; otherwise to
 * an object type whose key explains the error at compile time.
 */
export type CacheableFunc<F extends CacheFunc> =
  IsCacheable<Awaited<ReturnType<F>>> extends true
    ? unknown
    : {
        "Error: the function result cannot be cached (functions, symbols and methods are not serializable)": never;
      };

/**
 * Keys of `T` whose value is an async method with a cacheable result.
 */
export type CacheableMethodKeys<T> = {
  [K in keyof T]-?: T[K] extends CacheFunc
    ? IsCacheable<Awaited<ReturnType<T[K]>>> extends true
      ? K
      : never
    : never;
}[keyof T];

export interface CacheStorage {
  get(key: Key): Promise<StorageResult<CacheOutput>>;
  /** `ttl` in milliseconds; 0 (or less) means the value never expires. */
  set(key: Key, value: CacheOutput, ttl: number): Promise<void>;
  delete(key: Key): Promise<void>;
}
/**
 * Entry of `LocalCacheStorage`: the value and when it expires (`Infinity` if
 * it never does), in milliseconds since the epoch.
 */
export interface LocalCacheEntry {
  value: CacheOutput;
  expiresAt: number;
}

/**
 * Options of `LocalCacheStorage`. All are optional.
 */
export interface LocalCacheStorageOptions {
  /**
   * Maximum number of entries. When it is exceeded, the least recently used
   * entry is removed. A positive integer or `Infinity` (default: no limit).
   */
  maxEntries?: number;
  /**
   * Milliseconds between the sweeps that remove expired entries from memory
   * (default: 60000). Expired entries are never returned, even before the
   * sweep removes them.
   */
  sweepInterval?: number;
}

export interface CacheConfiguration<
  P extends unknown[] = unknown[],
  C = unknown,
> {
  storage(): CacheStorage;
  onError(error: unknown): void;
  context(params: P): C;
  contextKey(context: C): Key;
  /** Milliseconds until a cached result expires; 0 means it never expires. */
  ttl: number;
}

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

/**
 * Minimal subset of a Redis client used by `RedisCacheStorage`.
 * Declared here so the published types do not depend on the `redis` package.
 * Clients created with `createClient()` or `createCluster()` from `redis` match it.
 */
export interface RedisCacheClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, options?: { PX: number }): Promise<unknown>;
  del(key: string): Promise<unknown>;
}
