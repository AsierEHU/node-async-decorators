import { createHash, randomUUID } from "node:crypto";
import { types } from "node:util";
import { Key } from "./interfaces";

/**
 * Hash of the content of `context`. Different contexts give different keys
 * because every string is escaped and every type has its own notation.
 */
export function hash(context: unknown): Key {
  return createHash("sha256").update(encode(context, new Map())).digest("hex");
}

// Values without readable content are identified by reference. The process id
// keeps references of different processes apart in shared storages (Redis).
const processId = randomUUID();
const referenceIds = new WeakMap<object, number>();
let lastReferenceId = 0;

function encodeReference(value: object | symbol): string {
  // Node.js accepts symbols as WeakMap keys; the ES2022 typings predate it.
  const key = value as object;
  let id = referenceIds.get(key);
  if (id === undefined) {
    id = ++lastReferenceId;
    referenceIds.set(key, id);
  }
  return `ref(${processId}:${id})`;
}

function encodeSymbol(value: symbol): string {
  const registeredKey = Symbol.keyFor(value);
  if (registeredKey === undefined) return encodeReference(value);
  return `symbol(${JSON.stringify(registeredKey)})`;
}

/**
 * `ancestors` holds the depth of each object being encoded, so a circular
 * reference is encoded as the depth it points to.
 */
function encode(value: unknown, ancestors: Map<object, number>): string {
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "bigint":
      return `${value}n`;
    case "symbol":
      return encodeSymbol(value);
    case "function":
      return encodeReference(value);
    case "object":
      return value === null ? "null" : encodeObject(value, ancestors);
    default:
      return String(value);
  }
}

function encodeObject(value: object, ancestors: Map<object, number>): string {
  const depth = ancestors.get(value);
  if (depth !== undefined) return `circular(${depth})`;
  ancestors.set(value, ancestors.size);
  const encoded = className(value) + encodeContent(value, ancestors);
  ancestors.delete(value);
  return encoded;
}

/**
 * Escaped name of the class of `value`, empty for plain objects. Read from the
 * prototype: an own `constructor` property is just data.
 */
function className(value: object): string {
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (prototype === null || prototype === Object.prototype) return "";
  const { constructor } = prototype as { constructor?: { name: unknown } };
  const name = String(constructor?.name);
  // Plain objects of other realms (e.g. `node:vm`) have their own `Object`.
  return name === "Object" ? "" : JSON.stringify(name);
}

function encodeContent(value: object, ancestors: Map<object, number>): string {
  const encodeAll = (values: Iterable<unknown>) =>
    Array.from(values, (item) => encode(item, ancestors)).join();

  if (Array.isArray(value)) return `[${encodeAll(value)}]`;
  if (types.isMap(value))
    return `map[${encodeAll(value.keys())}][${encodeAll(value.values())}]`;
  if (types.isSet(value)) return `set[${encodeAll(value)}]`;
  if (types.isDate(value)) return `date(${value.getTime()})`;
  if (types.isAnyArrayBuffer(value))
    return `bytes(${Buffer.from(value).toString("base64")})`;
  if (ArrayBuffer.isView(value)) {
    const { buffer, byteOffset, byteLength } = value;
    const bytes = Buffer.from(buffer, byteOffset, byteLength);
    return `bytes(${bytes.toString("base64")})`;
  }

  // `message`, `cause`... are not enumerable; `stack` depends on the call site.
  const keys = types.isNativeError(value)
    ? Object.getOwnPropertyNames(value).filter((key) => key !== "stack")
    : Object.keys(value);
  if (keys.length === 0 && className(value) !== "") return encodeOpaque(value);

  let properties = "";
  for (const key of keys) {
    const property = (value as Record<string, unknown>)[key];
    properties += `${JSON.stringify(key)}:${encode(property, ancestors)},`;
  }
  for (const symbol of Object.getOwnPropertySymbols(value)) {
    if (!Object.prototype.propertyIsEnumerable.call(value, symbol)) continue;
    const property = (value as Record<symbol, unknown>)[symbol];
    properties += `${encodeSymbol(symbol)}:${encode(property, ancestors)},`;
  }
  return `{${properties}}`;
}

/**
 * Class instances without public properties (`URL`, `RegExp`, private
 * fields...): their own text representation, or the reference if they have none
 * or it fails.
 */
function encodeOpaque(value: object): string {
  let text: string;
  try {
    // The default representation is detected below.
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    text = String(value);
  } catch {
    return encodeReference(value);
  }
  return text.startsWith("[object ")
    ? encodeReference(value)
    : `text(${JSON.stringify(text)})`;
}
