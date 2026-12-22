import { runInNewContext } from "node:vm";
import {
  hash,
  configBuilder,
  proxifyObject,
  callAsync,
} from "../../src/common";

describe("hash", () => {
  test("[AI] Returns the same key for equal contexts", () => {
    expect(hash([1, "a", { b: 2 }])).toBe(hash([1, "a", { b: 2 }]));
  });

  test("[AI] Returns different keys for different contexts", () => {
    expect(hash([1, 2])).not.toBe(hash([1, 3]));
  });

  test("[AI] Does not sort arrays, so the order of the params matters", () => {
    expect(hash([1, 2])).not.toBe(hash([2, 1]));
  });

  test("[AI] Does not coerce types, so 1 and '1' are different contexts", () => {
    expect(hash([1])).not.toBe(hash(["1"]));
  });

  test("[AI] Hashes circular contexts: equal structures give the same key", () => {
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

  test("[AI] Detects circular references through Maps and Sets", () => {
    const viaMap = new Map<string, unknown>();
    viaMap.set("self", viaMap);
    const viaSet = new Set<unknown>();
    viaSet.add(viaSet);
    expect(hash([viaMap])).toBe(hash([viaMap]));
    expect(hash([viaSet])).toBe(hash([viaSet]));
    expect(hash([viaMap])).not.toBe(hash([viaSet]));
  });

  test("[AI] Identifies functions by reference, not by source code", () => {
    const build = (value: number) => () => value;
    const fn = build(1);
    expect(hash([fn])).toBe(hash([fn]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
    expect(hash([{ callback: fn }])).toBe(hash([{ callback: fn }]));
    expect(hash([new Map([["callback", fn]])])).not.toBe(
      hash([new Map([["callback", build(1)]])])
    );
  });

  test("[AI] Identifies symbols by reference, not by description", () => {
    const symbol = Symbol("a");
    expect(hash([symbol])).toBe(hash([symbol]));
    expect(hash([Symbol("a")])).not.toBe(hash([Symbol("a")]));
    expect(hash([Symbol.for("a")])).toBe(hash([Symbol.for("a")]));
    expect(hash([Symbol.for("a")])).not.toBe(hash([symbol]));
  });

  test("[AI] Shared (non-circular) references are not treated as circular", () => {
    const shared = { a: 1 };
    expect(hash([shared, shared])).toBe(hash([{ a: 1 }, { a: 1 }]));
  });

  test("[AI] Compares class instances by class and content", () => {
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

  test("[AI] Compares instances without public properties by text or by reference", () => {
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

  test("[AI] Strings cannot imitate the structure of other contexts", () => {
    expect(hash(["a,<:s>:b"])).not.toBe(hash(["a", "b"]));
    expect(hash(['a","b'])).not.toBe(hash(["a", "b"]));
    expect(hash([{ 'a":1,"b': 2 }])).not.toBe(hash([{ a: 1, b: 2 }]));
  });

  test("[AI] An own `constructor` property is just data", () => {
    const build = (id: number) => ({ constructor: { name: "Date" }, id });
    expect(hash([build(1)])).toBe(hash([build(1)]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
  });

  test("[AI] Objects without prototype or constructor are compared by content", () => {
    const build = (prototype: object | null, a: number) =>
      Object.assign(Object.create(prototype) as object, { a });
    expect(hash([build(null, 1)])).toBe(hash([{ a: 1 }]));
    // Plain objects of another realm.
    expect(hash([runInNewContext("({ a: 1 })")])).toBe(hash([{ a: 1 }]));
    const bare = Object.create(null) as object;
    expect(hash([build(bare, 1)])).toBe(hash([build(bare, 1)]));
    expect(hash([build(bare, 1)])).not.toBe(hash([build(bare, 2)]));
  });

  test("[AI] Compares binary data by type and bytes", () => {
    const bytes = (value: number) => new Uint8Array([value]);
    expect(hash([bytes(1).buffer])).toBe(hash([bytes(1).buffer]));
    expect(hash([bytes(1).buffer])).not.toBe(hash([bytes(2).buffer]));
    expect(hash([bytes(1)])).not.toBe(hash([bytes(2)]));
    expect(hash([bytes(1)])).not.toBe(hash([new Int8Array([1])]));
    expect(hash([bytes(1)])).not.toBe(hash([[1]]));
  });

  test("[AI] Compares errors by content, without the stack", () => {
    const build = (message: string, code: number) =>
      Object.assign(new Error(message), { code });
    expect(hash([build("a", 1)])).toBe(hash([build("a", 1)]));
    expect(hash([build("a", 1)])).not.toBe(hash([build("b", 1)]));
    expect(hash([build("a", 1)])).not.toBe(hash([build("a", 2)]));
  });

  test("[AI] Different primitives give different keys and 0 equals -0", () => {
    const values = [1, "1", BigInt(1), true, "true", null, undefined, NaN];
    const keys = values.map((value) => hash([value]));
    expect(new Set(keys).size).toBe(values.length);
    expect(hash([0])).toBe(hash([-0]));
    expect(hash([new Date(NaN)])).toBe(hash([new Date(NaN)]));
  });

  test("[AI] The structure of arrays, Maps, Sets and objects is part of the key", () => {
    const contexts = [
      [],
      [[]],
      [[], []],
      [undefined],
      [null],
      [{}],
      [{ a: undefined }],
      [new Map()],
      [new Map([["a", 1]])],
      [new Set()],
      [new Set(["a", 1])],
      [["a", 1]],
      ["a", 1],
      [{ a: 1 }],
      [[1, 2], 3],
      [1, [2, 3]],
    ];
    const keys = contexts.map((context) => hash(context));
    expect(new Set(keys).size).toBe(contexts.length);
  });

  test("[AI] The order of object keys, Maps and Sets matters", () => {
    expect(hash([{ a: 1, b: 2 }])).not.toBe(hash([{ b: 2, a: 1 }]));
    expect(hash([new Set([1, 2])])).not.toBe(hash([new Set([2, 1])]));
    const entries: [string, number][] = [
      ["a", 1],
      ["b", 2],
    ];
    expect(hash([new Map(entries)])).not.toBe(
      hash([new Map([...entries].reverse())])
    );
  });

  test("[AI] Views of the same buffer are compared by the bytes they show", () => {
    const bytes = new Uint8Array([1, 2, 1]);
    expect(hash([bytes.subarray(0, 1)])).toBe(hash([bytes.subarray(2, 3)]));
    expect(hash([bytes.subarray(0, 1)])).not.toBe(hash([bytes.subarray(1, 2)]));
  });

  test("[AI] Invalid Unicode strings are not mixed up", () => {
    // Both would be encoded as the same replacement character in UTF-8.
    expect(hash(["\ud800"])).not.toBe(hash(["\ud801"]));
  });

  test("[AI] Compares the cause of errors", () => {
    const build = (cause: unknown) => new Error("a", { cause });
    expect(hash([build(1)])).toBe(hash([build(1)]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
  });

  test("[AI] Circular references to different ancestors are different", () => {
    const build = (toRoot: boolean) => {
      const child: { ref?: unknown } = {};
      const root = { child };
      child.ref = toRoot ? root : child;
      return root;
    };
    expect(hash([build(true)])).toBe(hash([build(true)]));
    expect(hash([build(true)])).not.toBe(hash([build(false)]));
  });

  test("[AI] Properties with a symbol as key are part of the content", () => {
    const symbol = Symbol("key");
    const build = (value: number) => ({ [symbol]: value });
    expect(hash([build(1)])).toBe(hash([build(1)]));
    expect(hash([build(1)])).not.toBe(hash([build(2)]));
    expect(hash([build(1)])).not.toBe(hash([{}]));
    expect(hash([build(1)])).not.toBe(hash([{ [Symbol("key")]: 1 }]));
    expect(hash([build(1)])).not.toBe(hash([{ key: 1 }]));
    // Non-enumerable properties are ignored, as with string keys.
    const hidden = Object.defineProperty({}, symbol, { value: 1 });
    expect(hash([hidden])).toBe(hash([{}]));
  });

  test("[AI] Compares by reference objects that cannot be converted to text", () => {
    class Unprintable {
      toString(): string {
        throw new Error("toString error");
      }
    }
    const bare = Object.create(null) as object;
    const builders = [
      () => Object.create(bare) as object,
      () => new Unprintable(),
    ];
    for (const build of builders) {
      const object = build();
      expect(hash([object])).toBe(hash([object]));
      expect(hash([object])).not.toBe(hash([build()]));
    }
  });

  test("[AI] References are not shared between processes", () => {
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

  test("[AI] Returns the default configuration when no options are given", () => {
    expect(configBuilder(undefined, defaults)).toBe(defaults);
  });

  test("[AI] Overrides only the given options and keeps the rest", () => {
    expect(configBuilder({ b: "custom" }, defaults)).toEqual({
      a: 1,
      b: "custom",
      c: true,
    });
  });

  test("[AI] Ignores options set to undefined", () => {
    expect(configBuilder({ a: undefined, b: "custom" }, defaults)).toEqual({
      a: 1,
      b: "custom",
      c: true,
    });
  });

  test("[AI] Keeps falsy options that are not undefined", () => {
    expect(configBuilder({ a: 0, b: "", c: false }, defaults)).toEqual({
      a: 0,
      b: "",
      c: false,
    });
  });

  test("[AI] Does not mutate the default configuration", () => {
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

  test("[AI] Replaces the method with the proxied one", async () => {
    const counter = new Counter();
    proxifyObject(
      counter,
      "add",
      (method) => async (n) => (await method(n)) * 2
    );
    expect(await counter.add(1)).toBe(22);
  });

  test("[AI] Keeps `this` bound to the original object", async () => {
    const counter = new Counter();
    proxifyObject(counter, "add", (method) => method);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { add } = counter;
    counter.base = 100;
    expect(await add(1)).toBe(101);
  });

  test("[AI] Only proxies the given instance, not the prototype", async () => {
    const proxied = new Counter();
    const other = new Counter();
    proxifyObject(proxied, "add", () => async () => -1);
    expect(await proxied.add(1)).toBe(-1);
    expect(await other.add(1)).toBe(11);
  });

  test("[AI] Proxies inherited methods and methods with a symbol as name", async () => {
    const symbol = Symbol("add");
    class Child extends Counter {
      async [symbol](n: number) {
        return this.base - n;
      }
    }
    const child = new Child();
    proxifyObject(child, "add", (method) => async (n) => (await method(n)) * 2);
    proxifyObject(
      child,
      symbol,
      (method) => async (n) => (await method(n)) * 3
    );
    expect(await child.add(1)).toBe(22);
    expect(await child[symbol](1)).toBe(27);
  });

  test("[AI] Proxying the same method twice composes both proxies", async () => {
    const counter = new Counter();
    proxifyObject(
      counter,
      "add",
      (method) => async (n) => (await method(n)) * 2
    );
    proxifyObject(
      counter,
      "add",
      (method) => async (n) => (await method(n)) + 1
    );
    expect(await counter.add(1)).toBe(23);
  });

  test("[AI] Throws if the object is frozen", () => {
    const counter = Object.freeze(new Counter());
    expect(() => proxifyObject(counter, "add", (method) => method)).toThrow(
      TypeError
    );
  });

  test("[AI] Throws if the property is not a function", () => {
    const counter = new Counter();
    expect(() =>
      // Runtime check: the key type is bypassed on purpose.
      proxifyObject(counter, "notAFunction" as never, (method) => method)
    ).toThrow("Function notAFunction not found in object");
  });

  test("[AI] Throws if the property does not exist", () => {
    const counter = new Counter();
    expect(() =>
      proxifyObject(counter, "missing" as never, (method) => method)
    ).toThrow("Function missing not found in object");
  });
});

describe("callAsync", () => {
  test("[AI] Returns the promise of the function", async () => {
    await expect(callAsync(async () => 1)).resolves.toBe(1);
  });

  test("[AI] Turns a synchronous throw into a rejection", async () => {
    const error = new Error("sync error");
    const promise = callAsync((): Promise<number> => {
      throw error;
    });
    await expect(promise).rejects.toThrow(error);
  });

  test("[AI] Turns a value that is not a promise into a resolved promise", async () => {
    const notAsync = (() => 1) as unknown as () => Promise<number>;
    const promise = callAsync(notAsync);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(1);
  });

  test("[AI] Rejects with the thrown value even if it is not an Error", async () => {
    const promise = callAsync((): Promise<number> => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw "text";
    });
    await expect(promise).rejects.toBe("text");
  });

  test("[AI] Resolves promise-like objects", async () => {
    const thenable = { then: (resolve: (value: number) => void) => resolve(1) };
    const promise = callAsync(() => thenable as unknown as Promise<number>);
    expect(promise).toBeInstanceOf(Promise);
    await expect(promise).resolves.toBe(1);
  });
});
