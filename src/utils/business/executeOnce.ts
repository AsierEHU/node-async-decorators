import { cachefy } from "../../cachefy";
import { BasicArrayType } from "../../common";

function buildOnceAdapter(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- typed result is pending (generic utils)
  asyncFunction: () => Promise<any>,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  context: BasicArrayType
) {
  return asyncFunction();
}

export function buildOnce() {
  return cachefy(buildOnceAdapter, {
    ttl: 0,
    context: (params) => params[1],
  });
}
