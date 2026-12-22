# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/) (while in `0.x`, breaking changes bump the minor version).

## [Unreleased]

## [0.3.0] - Unreleased

<!-- Set the release date when publishing (see Releasing in CONTRIBUTING.md). -->

This release modernizes the project (Node.js 24+, strict types) and fixes several bugs found in a full review. It has breaking changes: see [Migrating from 0.2.x](#migrating-from-02x).

### Breaking changes

- **Node.js >= 24** and npm >= 10 are required (0.2.x supported Node.js >= 8). Node.js 22 is not supported because it reaches its end of life in April 2027.
- **`exports` field**: only the package root (`node-async-decorators`) can be imported. Deep imports such as `node-async-decorators/dist/...` fail with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- **Options are validated when decorating**: an invalid `concurrency` (not a positive integer or `Infinity`) or a non-finite `ttl` throws. Before, `concurrency: 0` made every call hang. Options set to `undefined` now keep their default value instead of overriding it.
- **Stricter types**:
  - `cachefy` and `cachefyObject` only accept functions whose result is `Cacheable` (no functions, symbols, promises or objects with methods).
  - `batchfyObject`, `cachefyObject` and `parallelifyObject` only accept the names of async methods.
  - `any` was replaced by real types, and `context`/`contextKey` receive typed parameters.
  - Custom storages must return a `StorageResult` from `get` (`{ found: true, value }` or `{ found: false }`).
  - Code that compiled with 0.2.x may need type changes.
- **`RedisCacheStorage`**:
  - Values are serialized with `node:v8` instead of `JSON`, so `Date`, `Map`, `Set`, `bigint`, `undefined` and circular structures keep their type.
  - The key format changed from `<spaceId>_<key>` to `<spaceId>:<key>` (escaped).
  - Entries written by 0.2.x are never read: they count as cache misses and expire on their own.
- **Context hashing**: functions and symbols are compared by reference. Two different closures with the same source code are no longer the same context.
  - Class instances are compared by class name and public properties, so instances with different content are no longer the same context.

### Added

- Decorated functions forward `this`, so they work when assigned as methods. `this` is not part of the context.
- `ttl` of `0` or less means "never expires" in every storage (Redis used to fail with `ERR invalid expire time`).
- Circular structures are supported as call parameters (context).
- Exported types: `Cacheable`, `RedisCacheClient`, the storage interfaces (`CacheStorage`, `BatchStorage`, `TaskQueueRunnerStorage`), the function and output types of each decorator, and the common types (`AsyncFunction`, `Key`, `StorageResult`…).
- `LocalCacheStorage`, `LocalBatchStorage`, `LocalTaskQueueRunnerStorage` and `TaskQueueRunner` are exported.
- The utils keep the result types: `buildOnce` returns the type of the executed function, and `executeInParallel` / `executeInBatch` return the type of each task.
- `batchfyObject` and `parallelifyObject` accept `this`, so a class can decorate its own methods. `cachefyObject` needs `this as MyClass`.
- TSDoc on the public functions.

### Fixed

- Calls with different params could share a context and get the result of another call: class instances of the same class, `ArrayBuffer`s and strings that contained the separators of the hash.
- Functions that do not return a promise (possible in JavaScript) made `parallelify` hang and `batchfy` fail. Now they work as async functions.
- `parallelify` could run more calls than `concurrency` allows.
- `parallelify` and `executeInParallel` slowed down quadratically with long queues (400,000 queued tasks took ~95 s, now under 1 s).
- `cachefy` ran `context` and `contextKey` twice per call, so the parameters were hashed twice.
- A synchronous throw inside a decorated function, or inside `batchfy` itself, now rejects the returned promise. Before, `parallelify` left an unhandled rejection and hung.
- Local storages treated keys like `constructor` as already present.
- `LocalCacheStorage`:
  - An expired timer could delete a value that had been set again.
  - TTLs longer than ~24.8 days expired immediately.
  - Its timers kept the process alive.
- `RedisCacheStorage` failed with non-integer TTLs, and two `spaceId`s could share keys (`a_b` + `c` vs `a` + `b_c`).
- Objects that only differ in properties with a symbol as key shared the same context.
- Hashing an object that cannot be converted to text (for example, `Object.create(Object.create(null))`) rejected the call. Now it is compared by reference.
- `executeInBatch` left an unhandled rejection, which ends the process, if a task rejected and another one of the same batch threw synchronously. `batchfy` did the same if a custom storage threw in `set` and the function rejected.
- `executeInBatch` with `NaN` as batch size returned an empty array instead of rejecting.
- The `redis` types no longer leak into the published declarations: `redis` is not a dependency, and `RedisCacheStorage` accepts any client matching `RedisCacheClient`.
- The published declarations no longer need `@types/node`: TypeScript projects without it failed with `Cannot find namespace 'NodeJS'` when `skipLibCheck` was off.
- The Redis example in the README uses `close()` instead of `disconnect()`, deprecated in `redis` 6.

### Changed

- Dependencies were updated, and `uuid` and `node-object-hash` were replaced by `node:crypto`. The library has no runtime dependencies.
- The README was reorganized, with a "Common to all decorators" section, typed examples and the requirements.
- `CHANGELOG.md` is included in the published package.
- Added CONTRIBUTING, SECURITY, issue and PR templates, CI with GitHub Actions and Dependabot.

## Migrating from 0.2.x

1. Use Node.js 24 or newer.
2. Import everything from `node-async-decorators`. If you imported from `node-async-decorators/dist/...`, the same names are exported from the root.
3. Check your options: `concurrency` must be a positive integer or `Infinity`, and `ttl` a finite number (`0` or less = never expires).
4. Fix the new type errors:
   - Results of cached functions must be `Cacheable`.
   - `*Object` decorators need the name of an async method.
   - `context`/`contextKey` callbacks now receive typed parameters.
   - A custom storage's `get` must return `{ found: true, value }` or `{ found: false }` (`StorageResult`).
5. With `RedisCacheStorage`:
   - Pass your `redis` client as before. `redis` >= 6 is tested, and any client with `get`, `set` (with `PX`) and `del` works.
   - Cached entries from 0.2.x are ignored after upgrading. Expect a cold cache.
   - Don't share a `spaceId` between processes running 0.2.x and 0.3.0, or between different Node.js versions, because the v8 format depends on the version.
6. If you relied on two different functions (closures) sharing a context because their source was the same, use a custom `contextKey`.
7. If a decorated function is shared by several instances (for example, assigned on a prototype), it shares results between them. Use the `*Object` variants to decorate each instance separately.

## [0.2.7] - 2024-03-21

Last release of the 0.2.x line. See the [npm registry](https://www.npmjs.com/package/node-async-decorators?activeTab=versions) for older versions.

[Unreleased]: https://github.com/AsierEHU/node-async-decorators/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/AsierEHU/node-async-decorators/compare/v0.2.7...v0.3.0
[0.2.7]: https://www.npmjs.com/package/node-async-decorators/v/0.2.7
