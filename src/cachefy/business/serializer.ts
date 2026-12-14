import { serialize, deserialize } from "node:v8";

/**
 * Serializer shared by every built-in cache storage, so local and Redis
 * caches accept and return exactly the same values.
 * Uses the V8 structured clone format: supports primitives (including
 * `bigint`, `undefined` and `NaN`), plain objects, arrays, `Date`, `RegExp`,
 * `Map`, `Set`, `Error`, typed arrays, `Buffer` and circular references.
 * Functions and symbols throw; class instances come back as plain objects.
 */
export function serializeCacheValue(value: unknown): Buffer {
  return serialize(value);
}

export function deserializeCacheValue(data: Buffer): unknown {
  return deserialize(data);
}
