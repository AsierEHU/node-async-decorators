import {
  AsyncMethodKeys,
  Key,
  MethodParams,
  hash,
  configBuilder,
  proxifyObject,
} from "../common";
import { parallelify as baseParallelify } from "./business/parallelify";
import {
  ParallelConfiguration,
  ParallelOptions,
  ParallelOptionsRequired,
  ParallelFunc,
  TaskQueueRunnerStorage,
} from "./business/interfaces";
import { LocalTaskQueueRunnerStorage } from "./dataAccess/localTaskQueueRunnerStorage";

const defaultParallelConfiguration: ParallelConfiguration = {
  concurrency: 1,
  storage: (): TaskQueueRunnerStorage => {
    return new LocalTaskQueueRunnerStorage();
  },
  onError: (error: unknown) => {
    console.error(error);
  },
  context: (params: unknown[]): unknown => {
    return params;
  },
  contextKey: (context: unknown): Key => {
    return hash(context);
  },
};

/**
 * Decorates an async function.
 *
 * Calls with the same context are queued and at most `concurrency` of them run
 * at the same time, in call order.
 *
 * @param asyncFunc - The async function to decorate. It is not modified.
 * @param options - Common options and the options of parallelify. `concurrency`
 *   is required.
 * @returns A function with the same signature as `asyncFunc`.
 * @throws If an option is invalid.
 * @see https://github.com/AsierEHU/node-async-decorators#parallelify
 */
export function parallelify<T extends ParallelFunc, C = Parameters<T>>(
  asyncFunc: T,
  options: ParallelOptionsRequired<Parameters<T>, C>
): T {
  const conf = configBuilder<ParallelConfiguration>(
    options,
    defaultParallelConfiguration
  );
  return baseParallelify(asyncFunc, conf);
}

/**
 * Like {@link parallelify}, but replaces the method `methodName` of `target`
 * with its decorated version.
 *
 * Each instance gets its own storage. Only the names of async methods are
 * accepted.
 *
 * @param target - The object whose method is replaced (it is modified).
 * @param methodName - The name of the async method to decorate.
 * @param options - Common options and the options of parallelify. `concurrency`
 *   is required.
 * @throws If an option is invalid.
 * @see
 *   https://github.com/AsierEHU/node-async-decorators#decorating-object-methods
 */
export function parallelifyObject<
  T extends object,
  K extends AsyncMethodKeys<T>,
  C = MethodParams<T, K>,
>(
  target: T,
  methodName: K,
  options: ParallelOptionsRequired<MethodParams<T, K>, C>
) {
  const conf = configBuilder<ParallelConfiguration>(
    options,
    defaultParallelConfiguration
  );
  return proxifyObject(target, methodName, (asyncFunc) => {
    return baseParallelify(asyncFunc, conf);
  });
}

/**
 * Builds `parallelify` and `parallelifyObject` functions that use `options` as
 * their defaults.
 *
 * The options passed to the returned functions override these defaults.
 *
 * @param options - Default options for every decorated function.
 * @throws If an option is invalid.
 * @returns `parallelify` and `parallelifyObject`, with every option optional.
 */
export function parallelWithDefaultOptions(options: ParallelOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultParallelConfiguration);

  /**
   * Decorates an async function with the default options, overridden by
   * `options`. See the top-level `parallelify`.
   */
  function parallelify<T extends ParallelFunc, C = Parameters<T>>(
    asyncFunc: T,
    options?: ParallelOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<ParallelConfiguration>(options, defaultOptions);
    return baseParallelify(asyncFunc, conf);
  }

  /**
   * Replaces the method `methodName` of `target` with its decorated version,
   * using the default options overridden by `options`. See the top-level
   * `parallelifyObject`.
   */
  function parallelifyObject<
    T extends object,
    K extends AsyncMethodKeys<T>,
    C = MethodParams<T, K>,
  >(
    target: T,
    methodName: K,
    options?: ParallelOptions<MethodParams<T, K>, C>
  ) {
    const conf = configBuilder<ParallelConfiguration>(options, defaultOptions);
    return proxifyObject(target, methodName, (asyncFunc) => {
      return baseParallelify(asyncFunc, conf);
    });
  }

  return {
    parallelify,
    parallelifyObject,
  };
}
