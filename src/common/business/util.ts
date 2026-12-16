import { hasher } from "node-object-hash";
import { Key, AsyncFunction, AsyncMethodKeys } from "./interfaces";

const hashSortCoerce = hasher({ coerce: false, sort: false });

export function hash(context: unknown): Key {
  // Circular structures would overflow the stack of the hasher.
  const hashable = hasCircularReference(context) ? decycle(context) : context;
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

function children(value: object): unknown[] {
  if (value instanceof Map) return [...value.keys(), ...value.values()];
  if (value instanceof Set) return [...value];
  return Object.values(value);
}

function hasCircularReference(
  value: unknown,
  ancestors = new Set<object>()
): boolean {
  if (!isObject(value) || isLeafObject(value)) return false;
  if (ancestors.has(value)) return true;
  ancestors.add(value);
  const found = children(value).some((child) =>
    hasCircularReference(child, ancestors)
  );
  ancestors.delete(value);
  return found;
}

/**
 * Copy of `value` where each reference to an ancestor is replaced by a
 * marker with the depth of that ancestor, so equal structures hash equally.
 */
function decycle(
  value: unknown,
  ancestors = new Map<object, number>()
): unknown {
  if (!isObject(value) || isLeafObject(value)) return value;
  const depth = ancestors.get(value);
  if (depth !== undefined) return { "[Circular]": depth };
  ancestors.set(value, ancestors.size);
  const copy = (child: unknown) => decycle(child, ancestors);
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
    return Promise.reject(error);
  }
}

export function configBuilder<T>(
  options: Partial<T> | undefined,
  defaultConfiguration: T
): T {
  if (!options) return defaultConfiguration;
  return {
    ...defaultConfiguration,
    ...options,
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
  target[methodName] = proxy(asyncFunc.bind(target));
}
