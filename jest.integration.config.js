/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  collectCoverage: true,
  // Only what the unit suite excludes (see jest.unit.config.js):
  // together both suites cover the whole src/.
  collectCoverageFrom: ["src/cachefy/dataAccess/redisCacheStorage.ts"],
  // Kept apart so it does not overwrite the unit coverage report.
  coverageDirectory: "coverage/integration",
  // Fail the run if integration coverage drops below these percentages.
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
  testMatch: ["<rootDir>/tests/integration/**/*.test.ts"],
};
