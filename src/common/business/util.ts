import { hasher } from "node-object-hash";
import { Context, Key, AsyncFunction, AsyncMethodKeys } from "./interfaces";

const hashSortCoerce = hasher({ coerce: false, sort: false });

export function hash(context: Context): Key {
  const key = hashSortCoerce.hash(context);
  return key;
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
