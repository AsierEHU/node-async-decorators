import { runInNewContext } from "node:vm";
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

  test("Identifies functions by reference, not by source code", () => {
    const build = (value: number) => () => value;
    const fn = build(1);
    expect(hash([fn])).toBe(hash([fn]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
    expect(hash([{ callback: fn }])).toBe(hash([{ callback: fn }]));
    expect(hash([new Map([["callback", fn]])])).not.toBe(
      hash([new Map([["callback", build(1)]])])
    );
  });

  test("Identifies symbols by reference, not by description", () => {
    const symbol = Symbol("a");
    expect(hash([symbol])).toBe(hash([symbol]));
    expect(hash([Symbol("a")])).not.toBe(hash([Symbol("a")]));
    expect(hash([Symbol.for("a")])).toBe(hash([Symbol.for("a")]));
    expect(hash([Symbol.for("a")])).not.toBe(hash([symbol]));
  });

  test("Shared (non-circular) references are not treated as circular", () => {
    const shared = { a: 1 };
    expect(hash([shared, shared])).toBe(hash([{ a: 1 }, { a: 1 }]));
  });

  test("Compares class instances by class and content", () => {
    class User {
      constructor(public id: unknown) {}
    }
    class Admin extends User {}
    expect(hash([new User(1)])).toBe(hash([new User(1)]));
    expect(hash([new User(1)])).not.toBe(hash([new User(2)]));
    expect(hash([{ user: new User(1) }])).not.toBe(
      hash([{ user: new User(2) }])
    );
    expect(hash([new User(1)])).not.toBe(hash([new Admin(1)]));
    expect(hash([new User(1)])).not.toBe(hash([{ id: 1 }]));
  });

  test("Compares instances without public properties by text or by reference", () => {
    class Secret {
      readonly #value: number;
      constructor(value: number) {
        this.#value = value;
      }
      reveal() {
        return this.#value;
      }
    }
    const secret = new Secret(1);
    expect(hash([secret])).toBe(hash([secret]));
    expect(hash([secret])).not.toBe(hash([new Secret(2)]));
    const url = (path: string) => new URL(path, "http://localhost");
    expect(hash([url("/a")])).toBe(hash([url("/a")]));
    expect(hash([url("/a")])).not.toBe(hash([url("/b")]));
    expect(hash([/a/g])).toBe(hash([/a/g]));
    expect(hash([/a/g])).not.toBe(hash([/a/i]));
  });

  test("Strings cannot imitate the structure of other contexts", () => {
    expect(hash(["a,<:s>:b"])).not.toBe(hash(["a", "b"]));
    expect(hash(['a","b'])).not.toBe(hash(["a", "b"]));
    expect(hash([{ 'a":1,"b': 2 }])).not.toBe(hash([{ a: 1, b: 2 }]));
  });

  test("An own `constructor` property is just data", () => {
    const build = (id: number) => ({ constructor: { name: "Date" }, id });
    expect(hash([build(1)])).toBe(hash([build(1)]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
  });

  test("Objects without prototype or constructor are compared by content", () => {
    const build = (prototype: object | null, a: number) =>
      Object.assign(Object.create(prototype) as object, { a });
    expect(hash([build(null, 1)])).toBe(hash([{ a: 1 }]));
    // Plain objects of another realm.
    expect(hash([runInNewContext("({ a: 1 })")])).toBe(hash([{ a: 1 }]));
    const bare = Object.create(null) as object;
    expect(hash([build(bare, 1)])).toBe(hash([build(bare, 1)]));
    expect(hash([build(bare, 1)])).not.toBe(hash([build(bare, 2)]));
  });

  test("Compares binary data by type and bytes", () => {
    const bytes = (value: number) => new Uint8Array([value]);
    expect(hash([bytes(1).buffer])).toBe(hash([bytes(1).buffer]));
    expect(hash([bytes(1).buffer])).not.toBe(hash([bytes(2).buffer]));
    expect(hash([bytes(1)])).not.toBe(hash([bytes(2)]));
    expect(hash([bytes(1)])).not.toBe(hash([new Int8Array([1])]));
    expect(hash([bytes(1)])).not.toBe(hash([[1]]));
  });

  test("Compares errors by content, without the stack", () => {
    const build = (message: string, code: number) =>
      Object.assign(new Error(message), { code });
    expect(hash([build("a", 1)])).toBe(hash([build("a", 1)]));
    expect(hash([build("a", 1)])).not.toBe(hash([build("b", 1)]));
    expect(hash([build("a", 1)])).not.toBe(hash([build("a", 2)]));
  });

  test("Different primitives give different keys and 0 equals -0", () => {
    const values = [1, "1", BigInt(1), true, "true", null, undefined, NaN];
    const keys = values.map((value) => hash([value]));
    expect(new Set(keys).size).toBe(values.length);
    expect(hash([0])).toBe(hash([-0]));
    expect(hash([new Date(NaN)])).toBe(hash([new Date(NaN)]));
  });

  test("References are not shared between processes", () => {
    const context = [() => 1];
    let otherProcessHash: typeof hash | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const other = require("../../src/common") as { hash: typeof hash };
      otherProcessHash = other.hash;
    });
    expect(otherProcessHash?.(["a"])).toBe(hash(["a"]));
    expect(otherProcessHash?.(context)).not.toBe(hash(context));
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

  test("Ignores options set to undefined", () => {
    expect(configBuilder({ a: undefined, b: "custom" }, defaults)).toEqual({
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
    // eslint-disable-next-line @typescript-eslint/unbound-method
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

  test("Turns a value that is not a promise into a resolved promise", async () => {
    const notAsync = (() => 1) as unknown as () => Promise<number>;
    const promise = callAsync(notAsync);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(1);
  });
});
