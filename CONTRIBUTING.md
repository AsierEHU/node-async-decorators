# Contributing to Node-Async-Decorators

Thanks for your interest in contributing! This guide explains how to set up the project, run the tests locally and open a pull request.

If you have a suggestion, you can also simply [open an issue](https://github.com/AsierEHU/node-async-decorators/issues) with the tag "enhancement".

## Requirements

- **Node.js**: the version in [`.nvmrc`](.nvmrc) (currently 26). The library itself supports Node.js >= 22 (see `engines` in `package.json`).
- **npm** >= 10.
- **Redis** (optional): only needed to run the integration tests.

## Setup

```sh
git clone https://github.com/AsierEHU/node-async-decorators.git
cd node-async-decorators
nvm use      # picks the version from .nvmrc
npm ci
```

## Scripts

| Script                     | What it does                                                     |
| -------------------------- | ---------------------------------------------------------------- |
| `npm run build`            | Compiles `src/` to `dist/` (JS + type declarations).             |
| `npm run lint`             | Runs ESLint. `npm run lint:fix` fixes what it can.               |
| `npm run typecheck`        | Type-checks `src/` and `tests/` without emitting files.          |
| `npm run format`           | Formats the code with Prettier.                                  |
| `npm run format:check`     | Checks the formatting without changing files.                    |
| `npm run lint:package`     | Builds and checks the published package (publint and attw).      |
| `npm run test:unit`        | Runs the unit tests with coverage. No external services needed.  |
| `npm run test:integration` | Runs the integration tests with coverage. Needs a running Redis. |
| `npm test`                 | Runs unit and integration tests.                                 |

## Testing

### Unit tests

```sh
npm run test:unit
```

Unit tests collect coverage from `src/` and **fail if coverage drops below 100%** (see `coverageThreshold` in `jest.base.config.js`). Every logic change must come with tests. The coverage report is written to `coverage/`.

`RedisCacheStorage` is excluded from unit coverage: it is covered by the integration tests, which collect coverage only from that file and also **fail if it drops below 100%** (see `jest.integration.config.js`). Their report is written to `coverage/integration/`.

### Integration tests (Redis)

1. Start a Redis instance, for example with Docker:

   ```sh
   docker run --rm -p 6379:6379 redis
   ```

2. If your Redis is not on `127.0.0.1:6379` without password, copy `.env.example` to `.env` and fill in `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD`.

3. Run the suite:

   ```sh
   npm run test:integration
   ```

### Test layout

- `tests/unit/`: unit tests, one file per module or factory.
- `tests/suites/<module>.suite.ts`: storage-agnostic suites (`batchfy`, `cachefy`, `parallelify`) that receive a storage factory. Any new storage implementation should pass them.
- `tests/integration/`: tests that need external services (Redis).
- `tests/utils.ts`: shared helpers (`asyncSum`, `asyncRejected`, `asyncUniqueNumber`, `SampleObject` (create one per test), `wait`...).

## Pull requests

1. Fork the project.
2. Create your feature branch (`git checkout -b feature/AmazingFeature`).
3. Make sure `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test:unit` and `npm run build` pass (and `npm run test:integration` if you touched the cache storages).
4. Describe user-facing changes under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
5. Commit your changes (`git commit -m 'Add some AmazingFeature'`).
6. Push to the branch (`git push origin feature/AmazingFeature`).
7. Open a pull request. Point out any change that breaks the public API.

Every pull request runs the CI workflow (`.github/workflows/ci.yml`): lint, type check, format check, build, package check and audit of the runtime dependencies, unit tests on Node.js 22, 24 and 26, and integration tests against a Redis service. All jobs must pass before merging.

## Releasing

Maintainers only. Versions follow [Semantic Versioning](https://semver.org/); while in `0.x`, breaking changes bump the minor version.

1. In a pull request:
   - Move the entries under `## [Unreleased]` in `CHANGELOG.md` to a new `## [x.y.z] - YYYY-MM-DD` section and update the compare links at the bottom.
   - Run `npm version x.y.z --no-git-tag-version` to update `package.json` and `package-lock.json`.
2. After merging, tag the merge commit on `master` and push the tag:

   ```sh
   git checkout master && git pull
   git tag vx.y.z
   git push origin vx.y.z
   ```

3. Publish to npm with `npm publish`. `prepublishOnly` runs a clean install, lint, type check, unit tests and build first.
4. Create a GitHub release from the tag, using the `CHANGELOG.md` section as its notes.
