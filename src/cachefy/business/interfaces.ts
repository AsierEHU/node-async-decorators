import { Context, Key } from "../../common";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CacheInput = any;
export type CacheOutput = unknown;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CacheFunc = (...params: any[]) => Promise<unknown>;

type CacheablePrimitive =
  | string
  | number
  | boolean
  | bigint
  | null
  | undefined
  | void;

type CacheableLeaf =
  | CacheablePrimitive
  | Date
  | RegExp
  | Error
  | ArrayBuffer
  | ArrayBufferView;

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
  get(key: Key): Promise<{ value: CacheOutput | undefined; found: boolean }>;
  /** `ttl` in milliseconds; 0 (or less) means the value never expires. */
  set(key: Key, value: CacheOutput, ttl: number): Promise<void>;
  delete(key: Key): Promise<void>;
}
export interface CacheConfiguration {
  storage(): CacheStorage;
  onError(error: unknown): void;
  context(params: CacheInput[]): Context;
  contextKey(context: Context): Key;
  /** Milliseconds until a cached result expires; 0 means it never expires. */
  ttl: number;
}
