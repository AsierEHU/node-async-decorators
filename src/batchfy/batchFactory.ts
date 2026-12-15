import {
  AsyncMethodKeys,
  Key,
  MethodParams,
  hash,
  configBuilder,
  proxifyObject,
} from "../common";
import {
  BatchConfiguration,
  BatchOptions,
  BatchOptionsRequired,
  BatchFunc,
  BatchStorage,
} from "./business/interfaces";
import { batchfy as baseBatchfy } from "./business/batchfy";
import { LocalBatchStorage } from "./dataAccess/localBatchStorage";

const defaultBatchConfiguration: BatchConfiguration = {
  storage: (): BatchStorage => {
    return new LocalBatchStorage();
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

export function batchfy<T extends BatchFunc, C = Parameters<T>>(
  asyncFunc: T,
  options?: BatchOptionsRequired<Parameters<T>, C>
): T {
  const conf = configBuilder<BatchConfiguration>(
    options,
    defaultBatchConfiguration
  );
  return baseBatchfy(asyncFunc, conf);
}

export function batchfyObject<
  T extends object,
  K extends AsyncMethodKeys<T>,
  C = MethodParams<T, K>,
>(
  target: T,
  methodName: K,
  options?: BatchOptionsRequired<MethodParams<T, K>, C>
) {
  const conf = configBuilder<BatchConfiguration>(
    options,
    defaultBatchConfiguration
  );
  return proxifyObject(target, methodName, (asyncFunc) => {
    return baseBatchfy(asyncFunc, conf);
  });
}

export function batchWithDefaultOptions(options: BatchOptionsRequired) {
  const defaultOptions = configBuilder(options, defaultBatchConfiguration);

  function batchfy<T extends BatchFunc, C = Parameters<T>>(
    asyncFunc: T,
    options?: BatchOptions<Parameters<T>, C>
  ): T {
    const conf = configBuilder<BatchConfiguration>(options, defaultOptions);
    return baseBatchfy(asyncFunc, conf);
  }

  function batchfyObject<
    T extends object,
    K extends AsyncMethodKeys<T>,
    C = MethodParams<T, K>,
  >(target: T, methodName: K, options?: BatchOptions<MethodParams<T, K>, C>) {
    const conf = configBuilder<BatchConfiguration>(options, defaultOptions);
    return proxifyObject(target, methodName, (asyncFunc) => {
      return baseBatchfy(asyncFunc, conf);
    });
  }

  return {
    batchfy,
    batchfyObject,
  };
}
