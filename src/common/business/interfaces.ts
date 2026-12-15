/**
 * Any async function. `never[]` params accept functions with any parameters
 * without using `any`.
 */
export type AsyncFunction = (...params: never[]) => Promise<unknown>;

/**
 * Keys of `T` whose value is an async method.
 */
export type AsyncMethodKeys<T> = {
  [K in keyof T]-?: T[K] extends AsyncFunction ? K : never;
}[keyof T];

export type Key = string;

export type BasicType = number | string | boolean | null;
export type BasicArrayType = Array<BasicType>;

/**
 * Params received by the `context` option and value passed to `contextKey`.
 * Still `any` so inline callbacks such as `(params) => params[0].id` keep
 * compiling; typing them per function needs typed options.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ContextParams = any[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Context = any;
