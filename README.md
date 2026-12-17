<a name="readme-top"></a>

<!-- PROJECT SHIELDS -->

<!-- [![Issues][issues-shield]][issues-url] -->

[![Stargazers][stars-shield]][stars-url]
[![MIT License][license-shield]][license-url]
[![npm version][npm-shield]][npm-url]
[![Contributors][contributors-shield]][contributors-url]
[![PRs Welcome][Prs-shield]][Prs-url]
[![Downloads][downloads-shield]][downloads-url]

<br/>

[![ts][ts-shield]][ts-url]
[![tested with jest][jest-shield]][jest-url]
[![eslint][eslint-shield]][eslint-url]

<!-- PROJECT LOGO -->
<br />
<div align="center">
  <a href="https://github.com/AsierEHU/node-async-decorators">
    <h3 align="center">Node-Async-Decorators</h3>
  </a>
  <p align="center">
    Async decorators for batching, caching, or concurrency control.
    <br />
    <!-- <a href="https://github.com/AsierEHU/node-async-decorators"><strong>Explore the docs »</strong></a>
    <br /> -->
    <!-- <br /> -->
    <!-- <a href="https://github.com/AsierEHU/node-async-decorators">View Demo</a>
    · -->
    <a href="https://github.com/AsierEHU/node-async-decorators/issues">Report Bug</a>
    ·
    <a href="https://github.com/AsierEHU/node-async-decorators/issues">Request Feature</a>
  </p>
</div>
<br />

<!-- TABLE OF CONTENTS -->

### Table of Contents

<ul>
  <!-- <li><a href="#about-the-project">About The Project</a></li> -->
  <li><a href="#getting-started">Getting Started</a>
    <ul>
      <li><a href="#requirements">Requirements</a></li>
    </ul>
  </li>
  <li><a href="#common-to-all-decorators">Common to all decorators</a>
    <ul>
      <li><a href="#common-options">Common options</a></li>
      <li><a href="#context">Context</a></li>
      <li><a href="#decorating-object-methods">Decorating object methods</a></li>
      <li><a href="#shared-storages">Shared storages</a></li>
    </ul>
  </li>
  <li><a href="#batchfy">Batchfy</a></li>
  <li><a href="#cachefy">Cachefy</a>
    <ul>
      <li><a href="#cacheable-values">Cacheable values</a></li>
      <li><a href="#local-storage">Local storage</a></li>
      <li><a href="#redis">Redis</a></li>
    </ul>
  </li>
  <li><a href="#parallelify">Parallelify</a></li>
  <li><a href="#utils">Utils</a>
    <ul>
      <li><a href="#execute-once">Execute once</a></li>
      <li><a href="#execute-in-parallel">Execute in parallel</a></li>
      <li><a href="#execute-in-batch">Execute in batch</a></li>
    </ul>
  </li>
  <li><a href="#contributing">Contributing</a></li>
  <li><a href="#license">License</a></li>
  <li><a href="#acknowledgments">Acknowledgments</a></li>
</ul>
<br/><br/>

<!-- ABOUT THE PROJECT -->
<!-- ## About The Project
<p align="right">(<a href="#readme-top">back to top</a>)</p> -->

<!-- GETTING STARTED -->

## Getting Started

```sh
npm install -S node-async-decorators
```

### Requirements

- **Node.js** >= 24 (tested on Node.js 24 and 26). Since 0.3.0; earlier 0.2.x releases supported Node.js >= 8. Upgrading from 0.2.x? See [CHANGELOG.md](CHANGELOG.md#migrating-from-02x).
- **TypeScript** is optional: the package ships compiled CommonJS with type declarations.
- **[redis](https://www.npmjs.com/package/redis)** >= 6, only if you use `RedisCacheStorage` (see [Redis](#redis)). It is not a dependency of this library: install it yourself.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- COMMON -->

## Common to all decorators

This applies to `batchfy`, `cachefy` and `parallelify`, and to their `*Object` and `*WithDefaultOptions` variants. Each decorator's section only describes what is specific to it.

### Common options

| Option       | Default                                       | Description                                                                            |
| ------------ | --------------------------------------------- | -------------------------------------------------------------------------------------- |
| `storage`    | `() => new Local*Storage()` (in memory)       | Factory that creates the storage of each decorated function.                           |
| `onError`    | `(error) => console.error(error)`             | Receives storage errors, which never reach the caller.                                 |
| `context`    | `(params) => params`                          | Builds the context of a call from its params. Calls with the same context are grouped. |
| `contextKey` | Hash of the context (see [Context](#context)) | Turns the context into the key used in the storage.                                    |

Options are validated when decorating: an invalid value throws an error. Options set to `undefined` keep their default value.

### Context

By default the params of each call are hashed to get its context:

- Objects, arrays, `Map` and `Set` are compared by content (the order of object keys matters).
- Circular structures are supported.
- Functions and symbols are compared by reference: the same function is the same context, two different closures are not.
- `0` and `-0` are the same context.

### Decorating object methods

`batchfyObject`, `cachefyObject` and `parallelifyObject` replace the method of the given instance (they modify it) and only accept the name of an async method (TypeScript rejects other keys). Each instance gets its own storage.

Decorated functions forward `this`, so they also work when assigned as methods. `this` is not part of the context: a decorated function shared by several instances (for example, assigned on a prototype) shares its batches, cache and queues between them. Use the `*Object` variants to decorate each instance separately.

### Shared storages

Decorated functions that use the same storage instance (or `RedisCacheStorage` instances with the same `spaceId`) share results for the same context, even if they are different functions.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- BATCH -->

## Batchfy

Batching is the pattern for not calling the same process again until the first call has been resolved.
All the next calls will be included in a pool and will be resolved all together when the first call has been finished.
Each pool will have a unique identifier generated by the context of the call.
All the calls with the same context (same pool) will be included in the same batch process.

  <br/>

### Example

```ts
import { batchfy } from "node-async-decorators";
const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;
const batchSum = batchfy(sum);

batchSum(3, 5).then((result) => {
  /*8*/
}); // call real sum
batchSum(3, 5).then((result) => {
  /*8*/
}); // wait to real sum result
batchSum(4, 7).then((result) => {
  /*11*/
}); // call real sum again because it is another context
// ...
batchSum(3, 5).then((result) => {
  /*8*/
}); // call real sum again because the first call has finished
```

  <br/>

### Usage

Use batchfy directly with the default configuration.

```ts
import { batchfy, batchfyObject } from "node-async-decorators";

const myBatchedAsyncFunc = batchfy(myAsyncFunc);

batchfyObject(myInstance, "myInstanceAsyncMethod"); //modifies 'myInstance'.
```

  <br/>
  Use batchfy directly applying custom options.

```ts
import { batchfy, batchfyObject } from "node-async-decorators";

const myBatchedAsyncFunc = batchfy(myAsyncFunc, options);

batchfyObject(myInstance, "myInstanceAsyncMethod", options); //modifies 'myInstance'.
```

 <br/>
  Use batchfy modifying the default configuration.

```ts
import { batchWithDefaultOptions } from "node-async-decorators";

const { batchfy, batchfyObject } = batchWithDefaultOptions(defaultOptions);

const myBatchedAsyncFunc = batchfy(myAsyncFunc, options);

batchfyObject(myInstance, "myInstanceAsyncMethod", options); //modifies 'myInstance'.
```

 <br/>

Batchfy has no options of its own: see [Common options](#common-options).

<!-- _For more examples, please refer to the [Documentation](https://example.com)_ -->

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CACHE -->

## Cachefy

Caching is the pattern for not calling the same process again until the stored result has expired.
Each call will have a unique identifier generated by the context of the call.
All the calls with the same context will receive the same result generated by the first call in that context.

  <br/>

### Example

```ts
import { cachefy } from "node-async-decorators";
const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;
const cacheSum = cachefy(sum, { ttl: 10000 });

cacheSum(3, 5).then((result) => {
  /*8*/
}); // call real sum
cacheSum(3, 5).then((result) => {
  /*8*/
}); // wait to real sum result
cacheSum(4, 7).then((result) => {
  /*11*/
}); // call real sum again because it is another context
// ...
cacheSum(3, 5).then((result) => {
  /*8*/
}); // get the result from the cache storage
```

  <br/>

### Usage

Use cachefy directly with the default configuration.

```ts
import { cachefy, cachefyObject } from "node-async-decorators";

const myCachedAsyncFunc = cachefy(myAsyncFunc, { ttl: 1000 });

cachefyObject(myInstance, "myInstanceAsyncMethod", { ttl: 1000 }); //modifies 'myInstance'.
```

  <br/>
  Use cachefy directly applying custom options.

```ts
import { cachefy, cachefyObject } from "node-async-decorators";

const myCachedAsyncFunc = cachefy(myAsyncFunc, { ttl: 1000, ...options });

cachefyObject(myInstance, "myInstanceAsyncMethod", { ttl: 1000, ...options }); //modifies 'myInstance'.
```

 <br/>
  Use cachefy modifying the default configuration.

```ts
import { cacheWithDefaultOptions } from "node-async-decorators";

const { cachefy, cachefyObject } = cacheWithDefaultOptions({
  ttl: 1000,
  ...defaultOptions,
});

const myCachedAsyncFunc = cachefy(myAsyncFunc, options); // options are optional here

cachefyObject(myInstance, "myInstanceAsyncMethod", options); //modifies 'myInstance'.
```

 <br/>

Besides the [common options](#common-options), cachefy has:

| Option | Default | Description                                                                                                                                                                    |
| ------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ttl`  | `1000`  | Milliseconds until a cached result expires; 0 (or less) means it never expires. Must be a finite number. Required by `cachefy`, `cachefyObject` and `cacheWithDefaultOptions`. |

<br/>

### Cacheable values

`cachefy` and `cachefyObject` only accept functions whose result can be cached by every built-in storage, so switching between `LocalCacheStorage` and `RedisCacheStorage` never changes what compiles. The accepted types are the ones supported by the [`node:v8` serialization](https://nodejs.org/api/v8.html#serialization-api) (structured clone) used by `RedisCacheStorage`:

- ✅ Primitives (including `bigint`, `undefined` and `NaN`), plain objects, interfaces, arrays, nested structures and circular references.
- ✅ `Date`, `RegExp`, `Map`, `Set`, `Error`, typed arrays and `Buffer`.
- ❌ Functions, symbols, promises and objects with methods: TypeScript rejects them at compile time (`cachefyObject` only accepts the names of async methods whose result is cacheable).
- ⚠️ Class instances are accepted, but `RedisCacheStorage` returns them as plain objects (their prototype and methods are lost).

`LocalCacheStorage` keeps results by reference (no serialization, for performance), so a cache hit returns the same object: avoid mutating cached results. `RedisCacheStorage` returns a fresh copy on each hit.
If a value cannot be serialized at runtime (e.g. the type check was bypassed), the result is returned but not cached, and `onError` is called. If a stored entry cannot be read (for example, one written by a previous version of this library), it counts as a cache miss and `onError` is called.
The `Cacheable<T>` type describes the accepted values.

<br/>

### Local storage

`LocalCacheStorage` is the default storage: it keeps the results in the memory of the process. Expired results are never returned, and a single periodic sweep removes them from memory. Its constructor accepts these optional options:

| Option          | Default    | Description                                                                                                                                  |
| --------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxEntries`    | `Infinity` | Maximum number of results kept. When it is exceeded, the least recently used result is removed. A positive integer or `Infinity` (no limit). |
| `sweepInterval` | `60000`    | Milliseconds between the sweeps that remove expired results from memory. Until then, expired results take memory but are never returned.     |

Without `maxEntries`, the memory used grows with each new context until the results expire. Set it for functions called with many different params:

```ts
import { cachefy, LocalCacheStorage } from "node-async-decorators";

const myCachedAsyncFunc = cachefy(myAsyncFunc, {
  ttl: 60000,
  storage: () => new LocalCacheStorage({ maxEntries: 10000 }),
});
```

`size` returns the number of results in memory, including expired ones not swept yet.

<br/>

### Redis

Redis adapter tested with https://www.npmjs.com/package/redis version 6.
`redis` is not a dependency of this library: install it yourself. `RedisCacheStorage` accepts any client matching the exported `RedisCacheClient` interface (`get`, `set` with `PX` option and `del`), such as the ones returned by `createClient()` or `createCluster()`.
Will use a redis DB to store the cached results.
Values are stored as base64 strings using the format described in [Cacheable values](#cacheable-values). The format depends on the Node.js (V8) version: avoid sharing a cache space between processes running different Node.js versions.
As redis is a shared DB, by default the `RedisCacheStorage` object will create a unique space identifier to isolate the decorated function/object. You can use your custom space id to share cache stored results between multiple functions/instances (see [Shared storages](#shared-storages)).

<br/>

```ts
import { createClient } from "redis";
import {
  cacheWithDefaultOptions,
  RedisCacheStorage,
} from "node-async-decorators";

const redisClient = createClient({
  password: process.env.REDIS_PASSWORD || "",
  socket: {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT) || 6379,
  },
});

await redisClient.connect();

const { cachefy, cachefyObject } = cacheWithDefaultOptions({
  ttl: 1000,
  storage: () =>
    new RedisCacheStorage({
      redisClient,
      spaceId, // use spaceId property to define a shared space
    }),
});

const myCachedAsyncFunc = cachefy(myAsyncFunc, options); // options are optional here

cachefyObject(myInstance, "myInstanceAsyncMethod", options); //modifies 'myInstance'.

await redisClient.disconnect();
```

<!-- _For more examples, please refer to the [Documentation](https://example.com)_ -->

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- PARALLEL -->

## Parallelify

Concurrency control is the pattern for not calling the same process while another call is still being executed.
Next calls will be included in a queue and executed in order.
The number of calls executed in parallel will be defined by a concurrency parameter.
Each call will have a unique identifier generated by the context of the call.
All the calls with the same context will be included in the same queue.

  <br/>

### Example

```ts
import { parallelify } from "node-async-decorators";
const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;
const parallelSum = parallelify(sum, { concurrency: 1 });

parallelSum(3, 5).then((result) => {
  /*8*/
}); // call real sum
parallelSum(3, 5).then((result) => {
  /*8*/
}); // call real sum when the first call has finished
parallelSum(4, 7).then((result) => {
  /*11*/
}); // call real sum again because it is another context
// ...
parallelSum(3, 5).then((result) => {
  /*8*/
}); // call real sum when the rest of the calls (3, 5) have been finished
```

  <br/>

### Usage

Use parallelify directly with the default configuration.

```ts
import { parallelify, parallelifyObject } from "node-async-decorators";

const myParallelAsyncFunc = parallelify(myAsyncFunc, { concurrency: 1 });

parallelifyObject(myInstance, "myInstanceAsyncMethod", { concurrency: 1 }); //modifies 'myInstance'.
```

  <br/>
  Use parallelify directly applying custom options.

```ts
import { parallelify, parallelifyObject } from "node-async-decorators";

const myParallelAsyncFunc = parallelify(myAsyncFunc, {
  concurrency: 1,
  ...options,
});

parallelifyObject(myInstance, "myInstanceAsyncMethod", {
  concurrency: 1,
  ...options,
}); //modifies 'myInstance'.
```

 <br/>
  Use parallelify modifying the default configuration.

```ts
import { parallelWithDefaultOptions } from "node-async-decorators";

const { parallelify, parallelifyObject } = parallelWithDefaultOptions({
  concurrency: 1,
  ...defaultOptions,
});

const myParallelAsyncFunc = parallelify(myAsyncFunc, options); // options are optional here

parallelifyObject(myInstance, "myInstanceAsyncMethod", options); //modifies 'myInstance'.
```

 <br/>

Besides the [common options](#common-options), parallelify has:

| Option        | Default | Description                                                                                                                                                                               |
| ------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `concurrency` | `1`     | Maximum number of calls running at the same time for the same context. A positive integer or `Infinity`. Required by `parallelify`, `parallelifyObject` and `parallelWithDefaultOptions`. |

<!-- _For more examples, please refer to the [Documentation](https://example.com)_ -->

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Utils

Some utils derived from this library main functionalities.

The utils keep the result types: `buildOnce` returns the type of the executed function, and `executeInParallel` / `executeInBatch` return the type of each task in order (like `Promise.all`).

### Execute once

Will execute the async function once under the same context.
The context is an array.
Results are kept in memory by reference, so the same instance is returned for the same context.
Results never expire. By default they are never removed either, so the memory used by a `buildOnce` instance grows with each new context. Use `buildOnce({ maxEntries })` to keep at most that many results (the least recently used are removed first, and executed again if their context is used again), create a new `buildOnce()` when the old results are no longer needed, or use [cachefy](#cachefy) for results that should expire.
The parameters of the executed function do not count for the context.

```ts
import { buildOnce } from "node-async-decorators";

const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;

const once = buildOnce();

once(() => sum(2, 5), ["context-1"]).then((result) => {
  /*7*/
}); // call real sum

once(() => sum(2, 5), ["context-1"]).then((result) => {
  /*7*/
}); // return the same result for the context  ["context-1"] without calling real sum function again

once(() => sum(2, 5), ["context-2"]).then((result) => {
  /*7*/
}); // call real sum again because the context is different ["context-2"]
```

### Execute in parallel

Will execute an array of async tasks/functions.
The number of tasks executed in parallel will be defined by a concurrency parameter.
The result will be an array containing all the results in the same order of the tasks/functions. Similar to Promise.all result.

```ts
import { executeInParallel } from "node-async-decorators";

const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;

const concurrency = 2;

const tasks = [
  () => sum(1, 2), //First execution. Running tasks 1
  () => sum(2, 3), //Second execution. Running tasks 2
  () => sum(3, 4), //Third execution. Running tasks 2 (one of the last executions has finished)
  () => sum(4, 5), //Fourth execution. Running tasks 2 (one of the last executions has finished)
  () => sum(5, 6), //Fifth execution. Running tasks 2 (one of the last executions has finished)
];

const results = await executeInParallel(tasks, concurrency); // [3,5,7,9,11]
```

### Execute in batch

Will execute an array of async tasks/functions.
The array will be split into sub-arrays. The number of tasks in each sub-array is defined by parameters.
All the tasks inside each sub-array will be executed all together.
The next batch will start when the last has been finished.
The result will be an array containing all the results in the same order of the tasks/functions. Similar to Promise.all result.

```ts
import { executeInBatch } from "node-async-decorators";

const sum = async (number1: number, number2: number): Promise<number> =>
  number1 + number2;

const batchSize = 2;

const tasks = [
  () => sum(1, 2), //First execution
  () => sum(2, 3), //First execution
  () => sum(3, 4), //Second execution (First batch has finished)
  () => sum(4, 5), //Second execution (First batch has finished)
  () => sum(5, 6), //Third execution (Second batch has finished)
];

const results = await executeInBatch(tasks, batchSize); // [3,5,7,9,11]
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- CONTRIBUTING -->

## Contributing

Contributions are what make the open source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up the project, run the tests locally and open a pull request.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- LICENSE -->

## License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- ACKNOWLEDGMENTS -->

## Acknowledgments

- [Best README Template](https://github.com/othneildrew/Best-README-Template)
- [Node.js Design Patterns](https://www.nodejsdesignpatterns.com/)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
<!-- Project -->

[contributors-shield]: https://img.shields.io/github/contributors/AsierEHU/node-async-decorators.svg?style=for-the-badge
[contributors-url]: https://github.com/AsierEHU/node-async-decorators/graphs/contributors
[stars-shield]: https://img.shields.io/github/stars/AsierEHU/node-async-decorators.svg?style=for-the-badge
[stars-url]: https://github.com/AsierEHU/node-async-decorators/stargazers

<!-- [issues-shield]: https://img.shields.io/github/issues/AsierEHU/node-async-decorators.svg?style=for-the-badge
[issues-url]: https://github.com/AsierEHU/node-async-decorators/issues -->

[license-shield]: https://img.shields.io/github/license/AsierEHU/node-async-decorators.svg?style=for-the-badge
[license-url]: https://github.com/AsierEHU/node-async-decorators/blob/master/LICENSE
[npm-shield]: https://img.shields.io/npm/v/node-async-decorators.svg?style=for-the-badge
[npm-url]: https://www.npmjs.com/package/node-async-decorators
[PRs-shield]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=for-the-badge
[PRs-url]: https://github.com/AsierEHU/node-async-decorators/blob/master/CONTRIBUTING.md
[downloads-shield]: https://img.shields.io/npm/dm/node-async-decorators.svg?style=for-the-badge
[downloads-url]: https://www.npmjs.com/package/node-async-decorators

<!-- Built-in -->

[ts-shield]: https://shields.io/badge/TypeScript-3178C6?logo=TypeScript&logoColor=FFF&style=for-the-badge
[ts-url]: https://www.typescriptlang.org/
[jest-shield]: https://shields.io/badge/Jest-99424F?logo=Jest&style=for-the-badge
[jest-url]: https://github.com/facebook/jest
[eslint-shield]: https://shields.io/badge/Eslint-7734EB?logo=eslint&style=for-the-badge
[eslint-url]: https://eslint.org/
