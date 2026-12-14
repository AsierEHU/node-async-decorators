/**
 * Compile-time checks for cachefy types. Run with `npm run test:types`.
 * Each `@ts-expect-error` line must fail to compile; the rest must compile.
 */
import { cachefy, cachefyObject, cacheWithDefaultOptions } from "../../src";

interface User {
  id: number;
  name: string;
  createdAt: Date;
  tags: Set<string>;
  friends: User[];
  meta: { nested: { deep: Map<string, bigint> } };
  nickname?: string;
}

class Point {
  constructor(
    public x: number,
    public y: number
  ) {}
}

const getUser = async (id: number): Promise<User> => ({
  id,
  name: "",
  createdAt: new Date(),
  tags: new Set(),
  friends: [],
  meta: { nested: { deep: new Map() } },
});

// Interfaces, nesting, recursion and rich built-ins are accepted.
const cachedGetUser = cachefy(getUser, { ttl: 1 });
export const user: Promise<User> = cachedGetUser(1);

// void, undefined, unions, tuples, unknown and any are accepted.
cachefy(async (n: number) => void n, { ttl: 1 });
cachefy(async () => undefined, { ttl: 1 });
cachefy(async (): Promise<string | null> => null, { ttl: 1 });
cachefy(async (): Promise<[number, string]> => [1, ""], { ttl: 1 });
cachefy(async (): Promise<unknown> => 1, { ttl: 1 });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
cachefy(async (): Promise<any> => 1, { ttl: 1 });

// Class instances with only fields are accepted (they come back as plain objects).
cachefy(async () => new Point(1, 2), { ttl: 1 });

// The decorated function keeps the original signature.
const sum = cachefy(async (a: number, b: number) => a + b, { ttl: 1 });
export const total: Promise<number> = sum(1, 2);
// @ts-expect-error wrong argument type
sum("1", 2);

// Functions, symbols, promises and objects with methods are rejected.
// @ts-expect-error functions cannot be cached
cachefy(async () => () => 1, { ttl: 1 });
// @ts-expect-error symbols cannot be cached
cachefy(async () => Symbol("s"), { ttl: 1 });
// @ts-expect-error objects with methods cannot be cached
cachefy(async () => ({ value: 1, get: () => 1 }), { ttl: 1 });
// @ts-expect-error nested functions cannot be cached
cachefy(async () => ({ nested: { list: [() => 1] } }), { ttl: 1 });
// @ts-expect-error promises cannot be cached
cachefy(async () => ({ pending: Promise.resolve(1) }), { ttl: 1 });

// Same checks with default options.
const withDefaults = cacheWithDefaultOptions({ ttl: 1 });
withDefaults.cachefy(getUser);
// @ts-expect-error functions cannot be cached
withDefaults.cachefy(async () => () => 1);

// cachefyObject only accepts async methods with cacheable results.
class UserService {
  count = 0;
  async getUser(id: number): Promise<User> {
    return getUser(id);
  }
  async getAll() {
    return [{ id: 1, tags: new Set<string>() }];
  }
  async getHandler() {
    return () => this.count;
  }
  getSync() {
    return this.count;
  }
}
const service = new UserService();
cachefyObject(service, "getUser", { ttl: 1 });
cachefyObject(service, "getAll", { ttl: 1 });
withDefaults.cachefyObject(service, "getUser");
// @ts-expect-error result is a function, so it cannot be cached
cachefyObject(service, "getHandler", { ttl: 1 });
// @ts-expect-error not an async method
cachefyObject(service, "getSync", { ttl: 1 });
// @ts-expect-error not a method
cachefyObject(service, "count", { ttl: 1 });
// @ts-expect-error unknown key
cachefyObject(service, "missing", { ttl: 1 });
// @ts-expect-error result is a function, so it cannot be cached
withDefaults.cachefyObject(service, "getHandler");
