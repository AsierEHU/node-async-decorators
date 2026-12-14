/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  collectCoverage: true,
  collectCoverageFrom: [
    "src/**/*.ts",
    // Covered by the integration suite (needs a running Redis).
    "!src/cachefy/dataAccess/redisCacheStorage.ts",
  ],
  // Fail the run if unit coverage drops below these percentages.
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
  testMatch: ["<rootDir>/tests/unit/**/*.test.ts"],
};
