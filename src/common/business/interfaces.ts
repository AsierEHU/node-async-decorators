/**
 * Any async function. `never[]` params accept functions with any parameters
 * without using `any`.
 */
export type AsyncFunction = (...params: never[]) => Promise<unknown>;

/**
 * Any function, sync or async.
 */
export type AnyFunction = (...params: never[]) => unknown;

/**
 * Keys of `T` whose value is an async method.
 */
export type AsyncMethodKeys<T> = {
  [K in keyof T]-?: T[K] extends AsyncFunction ? K : never;
}[keyof T];

export type Key = string;

/**
 * Result of a storage lookup: `value` is only present when `found` is true.
 */
export type StorageResult<V> =
  { found: true; value: V } | { found: false; value?: undefined };

export type BasicType = number | string | boolean | null;
export type BasicArrayType = Array<BasicType>;

/**
 * Value returned by the `context` option and passed to `contextKey`.
 * Each decorator infers it from the decorated function and its options.
 */
export type Context = unknown;

/**
 * Parameters of the method `K` of `T`.
 */
export type MethodParams<T, K extends keyof T> = T[K] extends (
  ...params: infer P
) => unknown
  ? P
  : never;
