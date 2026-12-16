import {
  hash,
  configBuilder,
  proxifyObject,
  callAsync,
} from "../../src/common";

describe("hash", () => {
  test("Returns the same key for equal contexts", () => {
    expect(hash([1, "a", { b: 2 }])).toBe(hash([1, "a", { b: 2 }]));
  });

  test("Returns different keys for different contexts", () => {
    expect(hash([1, 2])).not.toBe(hash([1, 3]));
  });

  test("Does not sort arrays, so the order of the params matters", () => {
    expect(hash([1, 2])).not.toBe(hash([2, 1]));
  });

  test("Does not coerce types, so 1 and '1' are different contexts", () => {
    expect(hash([1])).not.toBe(hash(["1"]));
  });

  test("Hashes circular contexts: equal structures give the same key", () => {
    const build = (value: number) => {
      const node: Record<string, unknown> = { value, list: [] };
      (node.list as unknown[]).push(node);
      node.self = node;
      node.map = new Map([["node", node]]);
      node.set = new Set([node, value]);
      node.leaves = [new Date(value), /a/, Buffer.from("a")];
      return node;
    };
    expect(hash([build(1)])).toBe(hash([build(1)]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
  });

  test("Detects circular references through Maps and Sets", () => {
    const viaMap = new Map<string, unknown>();
    viaMap.set("self", viaMap);
    const viaSet = new Set<unknown>();
    viaSet.add(viaSet);
    expect(hash([viaMap])).toBe(hash([viaMap]));
    expect(hash([viaSet])).toBe(hash([viaSet]));
    expect(hash([viaMap])).not.toBe(hash([viaSet]));
  });

  test("Shared (non-circular) references are not treated as circular", () => {
    const shared = { a: 1 };
    expect(hash([shared, shared])).toBe(hash([{ a: 1 }, { a: 1 }]));
  });
});

describe("configBuilder", () => {
  const defaults = { a: 1, b: "default", c: true };

  test("Returns the default configuration when no options are given", () => {
    expect(configBuilder(undefined, defaults)).toBe(defaults);
  });

  test("Overrides only the given options and keeps the rest", () => {
    expect(configBuilder({ b: "custom" }, defaults)).toEqual({
      a: 1,
      b: "custom",
      c: true,
    });
  });

  test("Does not mutate the default configuration", () => {
    configBuilder({ a: 2 }, defaults);
    expect(defaults).toEqual({ a: 1, b: "default", c: true });
  });
});

describe("proxifyObject", () => {
  class Counter {
    public base = 10;
    public notAFunction = 5;
    async add(n: number) {
      return this.base + n;
    }
  }

  test("Replaces the method with the proxied one", async () => {
    const counter = new Counter();
    proxifyObject(
      counter,
      "add",
      (method) => async (n) => (await method(n)) * 2
    );
    expect(await counter.add(1)).toBe(22);
  });

  test("Keeps `this` bound to the original object", async () => {
    const counter = new Counter();
    proxifyObject(counter, "add", (method) => method);
    const { add } = counter;
    counter.base = 100;
    expect(await add(1)).toBe(101);
  });

  test("Only proxies the given instance, not the prototype", async () => {
    const proxied = new Counter();
    const other = new Counter();
    proxifyObject(proxied, "add", () => async () => -1);
    expect(await proxied.add(1)).toBe(-1);
    expect(await other.add(1)).toBe(11);
  });

  test("Throws if the property is not a function", () => {
    const counter = new Counter();
    expect(() =>
      // Runtime check: the key type is bypassed on purpose.
      proxifyObject(counter, "notAFunction" as never, (method) => method)
    ).toThrow("Function notAFunction not found in object");
  });

  test("Throws if the property does not exist", () => {
    const counter = new Counter();
    expect(() =>
      proxifyObject(counter, "missing" as never, (method) => method)
    ).toThrow("Function missing not found in object");
  });
});

describe("callAsync", () => {
  test("Returns the promise of the function", async () => {
    await expect(callAsync(async () => 1)).resolves.toBe(1);
  });

  test("Turns a synchronous throw into a rejection", async () => {
    const error = new Error("sync error");
    const promise = callAsync((): Promise<number> => {
      throw error;
    });
    await expect(promise).rejects.toThrow(error);
  });
});
