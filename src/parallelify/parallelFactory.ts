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

export function parallelWithDefaultOptions(options: ParallelOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultParallelConfiguration);

  function parallelify<T extends ParallelFunc, C = Parameters<T>>(
    asyncFunc: T,
    options?: ParallelOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<ParallelConfiguration>(options, defaultOptions);
    return baseParallelify(asyncFunc, conf);
  }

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
