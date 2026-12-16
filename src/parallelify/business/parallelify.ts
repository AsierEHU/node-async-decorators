import { callAsync } from "../../common";
import { ParallelFunc, ParallelConfiguration, Task } from "./interfaces";

export function parallelify<T extends ParallelFunc>(
  asyncFunc: T,
  conf: ParallelConfiguration
): T {
  const { concurrency } = conf;
  if (
    concurrency !== Infinity &&
    !(Number.isInteger(concurrency) && concurrency >= 1)
  )
    throw new Error("concurrency must be a positive integer or Infinity");
  const storage = conf.storage();

  return function (this: unknown, ...params) {
    // Synchronous throws (context, contextKey, storage) reject the call.
    return callAsync(() => {
      const key = conf.contextKey(conf.context(params));

      const taskRunner = storage.getOrCreate(key, [
        {
          concurrency: conf.concurrency,
          onFinished: () => {
            try {
              storage.delete(key);
            } catch (error) {
              conf.onError(error);
            }
          },
        },
      ]);

      return new Promise((resolve, reject) => {
        const task: Task = () => {
          // The task runs later, so its synchronous throws are handled here.
          // Forwards `this`, so it also works as a method.
          const promise = callAsync(() => asyncFunc.apply(this, params));
          promise.then(resolve, reject);
          return promise;
        };
        taskRunner.push(task);
      });
    });
  } as T;
}
