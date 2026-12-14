export type GenericAsyncFunction<I = any, O = any> = (
  ...params: I[]
) => Promise<O>;

export type Key = string;

export type BasicType = number | string | boolean | null;
export type BasicArrayType = Array<BasicType>;

export type Context = any;
