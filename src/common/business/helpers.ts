import { hasher } from "node-object-hash";
import { Key, AnyFunction, AsyncFunction, AsyncMethodKeys } from "./interfaces";

const hashSortCoerce = hasher({ coerce: false, sort: false });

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

export function hash(context: unknown): Key {
  // Circular structures would overflow the stack of the hasher, and functions
  // and symbols would be compared by source code or description.
  const hashable = needsNormalization(context) ? normalize(context) : context;
  return hashSortCoerce.hash(hashable);
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

function isLeafObject(value: object): boolean {
  return (
    value instanceof Date ||
    value instanceof RegExp ||
    ArrayBuffer.isView(value)
  );
}

function isReference(value: unknown): value is AnyFunction | symbol {
  return typeof value === "function" || typeof value === "symbol";
}

function children(value: object): unknown[] {
  if (value instanceof Map) return [...value.keys(), ...value.values()];
  if (value instanceof Set) return [...value];
  return Object.values(value);
}

/**
 * Whether `value` holds a circular reference, a function or a symbol.
 */
function needsNormalization(
  value: unknown,
  ancestors = new Set<object>()
): boolean {
  if (isReference(value)) return true;
  if (!isObject(value) || isLeafObject(value)) return false;
  if (ancestors.has(value)) return true;
  ancestors.add(value);
  const found = children(value).some((child) =>
    needsNormalization(child, ancestors)
  );
  ancestors.delete(value);
  return found;
}

// Functions and non-registered symbols get an id per reference. Symbols as
// WeakMap keys are supported by Node.js >= 20; the typings predate it.
const referenceIds = new WeakMap<object, number>();
let lastReferenceId = 0;

function referenceMarker(value: AnyFunction | symbol): object {
  if (typeof value === "symbol") {
    const registeredKey = Symbol.keyFor(value);
    if (registeredKey !== undefined) return { "[Symbol.for]": registeredKey };
  }
  const weakKey = value as unknown as object;
  let id = referenceIds.get(weakKey);
  if (id === undefined) {
    id = ++lastReferenceId;
    referenceIds.set(weakKey, id);
  }
  return { [`[${typeof value}]`]: id };
}

/**
 * Copy of `value` where functions and symbols are replaced by an id per
 * reference, and each reference to an ancestor by a marker with the depth of
 * that ancestor, so equal structures hash equally.
 */
function normalize(
  value: unknown,
  ancestors = new Map<object, number>()
): unknown {
  if (isReference(value)) return referenceMarker(value);
  if (!isObject(value) || isLeafObject(value)) return value;
  const depth = ancestors.get(value);
  if (depth !== undefined) return { "[Circular]": depth };
  ancestors.set(value, ancestors.size);
  const copy = (child: unknown) => normalize(child, ancestors);
  let result: unknown;
  if (value instanceof Map)
    result = new Map([...value].map(([k, v]) => [copy(k), copy(v)]));
  else if (value instanceof Set) result = new Set([...value].map(copy));
  else if (Array.isArray(value)) result = value.map(copy);
  else
    result = Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, copy(v)])
    );
  ancestors.delete(value);
  return result;
}

/**
 * Calls `asyncFunc`, turning a synchronous throw into a rejected promise,
 * as an `async` function would.
 */
export function callAsync<R>(asyncFunc: () => Promise<R>): Promise<R> {
  try {
    return asyncFunc();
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

export function proxifyObject<T extends object, K extends AsyncMethodKeys<T>>(
  target: T,
  methodName: K,
  proxy: (targetMethod: T[K] & AsyncFunction) => T[K]
): void {
  const asyncFunc = target[methodName];
  if (typeof asyncFunc !== "function")
    throw new Error(`Function ${String(methodName)} not found in object`);
  target[methodName] = proxy(asyncFunc.bind(target) as T[K] & AsyncFunction);
}
