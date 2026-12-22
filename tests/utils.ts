import * as dotenv from "dotenv";
dotenv.config({ quiet: true });

import { createClient } from "redis";
import { AsyncFunction, AsyncMethodKeys, proxifyObject } from "../src/common";

/**
 * Utils
 */

export function wait(time: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve();
    }, time);
  });
}

/**
 * Lets pending `then`/`finally` callbacks run.
 */
export function flushPromises(): Promise<void> {
  return wait(0);
}

/**
 * Runs `callback` and returns the rejections that nobody handled meanwhile.
 */
export async function collectUnhandledRejections(
  callback: () => Promise<void>
): Promise<unknown[]> {
  const reasons: unknown[] = [];
  const listener = (reason: unknown) => reasons.push(reason);
  process.on("unhandledRejection", listener);
  try {
    await callback();
    // Node.js reports them after running the pending microtasks.
    await wait(10);
  } finally {
    process.off("unhandledRejection", listener);
  }
  return reasons;
}

let count = 0;
export function uniqueNumber() {
  return count++;
}

export class ParallelCounter {
  private activeFunctions: number;
  private readonly activeFunctionsHistorical: number[];

  constructor() {
    this.activeFunctions = 0;
    this.activeFunctionsHistorical = [];
  }

  public wrapFunction<F extends AsyncFunction>(asyncFunc: F) {
    const wrap = ((...params) => {
      const originalPromise = asyncFunc(...params);
      this.activeFunctions++;
      this.activeFunctionsHistorical.push(this.activeFunctions);
      originalPromise
        .finally(() => {
          this.activeFunctions--;
          this.activeFunctionsHistorical.push(this.activeFunctions);
        })
        // The caller handles the rejection of the original promise.
        .catch(() => undefined);
      return originalPromise;
    }) as F;
    return wrap;
  }

  public wrapObject<T extends object>(
    target: T,
    methodName: AsyncMethodKeys<T>
  ) {
    return proxifyObject(target, methodName, (asyncFunc) => {
      return this.wrapFunction(asyncFunc);
    });
  }

  public getParallelCount() {
    return Math.max(...this.activeFunctionsHistorical);
  }

  public getParallelFlow() {
    return [...this.activeFunctionsHistorical];
  }
}

/**
 * Sample async functions (simple real implementations used as decorator targets)
 */

export function asyncSum(number1: number, number2: number): Promise<number> {
  return new Promise((resolve) => {
    resolve(number1 + number2);
  });
}

export function asyncUniqueNumber(): Promise<number> {
  return new Promise((resolve) => {
    resolve(uniqueNumber());
  });
}

export function asyncRejected(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  number1: number,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  number2: number
): Promise<number> {
  return new Promise((resolve, reject) => {
    reject(new Error("expected error"));
  });
}

/**
 * Declared as async but throws synchronously (e.g. a plain function that
 * validates its input before creating the promise).
 */
export function syncThrowing(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  number1: number,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  number2: number
): Promise<number> {
  throw new Error("sync error");
}

/**
 * Declared as async but returns a plain value (possible in JavaScript).
 */
export const notReturningPromise = ((number1: number, number2: number) =>
  number1 + number2) as unknown as typeof asyncSum;

/**
 * Create a new instance in each test: the *Object decorators modify it.
 */
export class SampleObject {
  private number = 3;
  async asyncSum(number: number) {
    return number + this.number;
  }
}

/**
 * Factories
 */

export function createRedisClient() {
  const redisClient = createClient({
    password: process.env.REDIS_PASSWORD || "",
    socket: {
      host: process.env.REDIS_HOST || "127.0.0.1",
      port: Number(process.env.REDIS_PORT) || 6379,
    },
  });
  redisClient.on("connect", () => {
    console.log("Connected to our redis instance!");
  });
  redisClient.on("error", (err: unknown) => {
    console.error("Redis Client Error", err);
  });
  return redisClient;
}
