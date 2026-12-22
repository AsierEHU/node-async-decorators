import { AsyncFunction, Key, StorageResult } from "../../common";

export type CacheOutput = unknown;

export type CacheFunc = AsyncFunction;

type CacheablePrimitive =
  string | number | boolean | bigint | null | undefined | void;

type CacheableLeaf =
  CacheablePrimitive | Date | RegExp | Error | ArrayBuffer | ArrayBufferView;

type IsAny<T> = 0 extends 1 & T ? true : false;

/**
 * `true` if `T` holds a value that cannot be cached, `never` otherwise.
 * `Seen` are the types already being checked, so recursive types end.
 */
type HasNonCacheable<T, Seen = never> =
  IsAny<T> extends true
    ? never
    : unknown extends T
      ? never
      : T extends CacheableLeaf
        ? never
        : // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
          T extends Function | symbol
          ? true
          : [T] extends [Seen]
            ? never
            : T extends ReadonlyMap<infer K, infer V>
              ? HasNonCacheable<K | V, Seen | T>
              : T extends ReadonlySet<infer V>
                ? HasNonCacheable<V, Seen | T>
                : T extends readonly (infer V)[]
                  ? HasNonCacheable<V, Seen | T>
                  : T extends object
                    ? {
                        [P in keyof T]-?: HasNonCacheable<T[P], Seen | T>;
                      }[keyof T]
                    : true;

export type IsCacheable<T> = [HasNonCacheable<T>] extends [never]
  ? true
  : false;

/**
 * `T` if every built-in storage can cache it, `never` otherwise. The accepted
 * types are the ones supported by the V8 structured clone format used by
 * `RedisCacheStorage`: no functions, symbols or objects with methods.
 * Class instances are accepted structurally but come back as plain objects.
 */
export type Cacheable<T> = IsCacheable<T> extends true ? T : never;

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
 * Entry of `LocalCacheStorage`: the value and its expiration timer, if any.
 * `Timer` is generic so the published declarations do not need `@types/node`
 * (`LocalCacheStorage` uses `NodeJS.Timeout` in its private fields only).
 */
export interface LocalCacheEntry<Timer = unknown> {
  value: CacheOutput;
  timer?: Timer;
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
