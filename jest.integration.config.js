const base = require("./jest.base.config");

/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  ...base,
  // Only what the unit suite excludes (see jest.unit.config.js):
  // together both suites cover the whole src/.
  collectCoverageFrom: ["src/cachefy/dataAccess/redisCacheStorage.ts"],
  // Kept apart so it does not overwrite the unit coverage report.
  coverageDirectory: "coverage/integration",
  testMatch: ["<rootDir>/tests/integration/**/*.test.ts"],
  // Starts Redis in Docker if it is not running yet.
  globalSetup: "<rootDir>/tests/integration/globalSetup.ts",
};
