import { Key, callAsync } from "../../common";
import { ParallelFunc, ParallelConfiguration, Task } from "./interfaces";

export function parallelify<T extends ParallelFunc>(
  asyncFunc: T,
  conf: ParallelConfiguration
): T {
  const storage = conf.storage();

  return function (...params) {
    let key: Key;
    try {
      key = conf.contextKey(conf.context(params));
    } catch (error) {
      return Promise.reject(error);
    }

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
        // A synchronous throw rejects this call instead of breaking the queue.
        const promise = callAsync(() => asyncFunc(...params));
        promise.then(resolve, reject);
        return promise;
      };
      taskRunner.push(task);
    });
  } as T;
}
