import { hash } from "./hash";
import { Key, AsyncFunction } from "./interfaces";

/**
 * Default `onError` of every decorator: logs storage errors.
 */
export function defaultOnError(error: unknown): void {
  console.error(error);
}

/**
 * Default `context` of every decorator: all the params of the call.
 */
export function defaultContext(params: unknown[]): unknown {
  return params;
}

/**
 * Default `contextKey` of every decorator: the hash of the context.
 */
export function defaultContextKey(context: unknown): Key {
  return hash(context);
}

/**
 * Calls `asyncFunc` and always returns a promise, as an `async` function would:
 * a synchronous throw becomes a rejection, and a value that is not a promise
 * (possible in JavaScript) becomes a resolved one.
 */
export function callAsync<R>(asyncFunc: () => Promise<R>): Promise<R> {
  try {
    // Native promises are returned as they are.
    return Promise.resolve(asyncFunc());
  } catch (error) {
    // Rejects with whatever was thrown, as an `async` function would.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    return Promise.reject(error);
  }
}

export function configBuilder<T>(
  options: Partial<T> | undefined,
  defaultConfiguration: T
): T {
  if (!options) return defaultConfiguration;
  // Options set to `undefined` keep the default value.
  const definedOptions = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  );
  return {
    ...defaultConfiguration,
    ...definedOptions,
  };
}

export function proxifyObject<T extends object, K extends keyof T>(
  target: T,
  methodName: K,
  proxy: (targetMethod: T[K] & AsyncFunction) => T[K]
): void {
  const asyncFunc = target[methodName];
  if (typeof asyncFunc !== "function")
    throw new Error(`Function ${String(methodName)} not found in object`);
  target[methodName] = proxy(asyncFunc.bind(target) as T[K] & AsyncFunction);
}
