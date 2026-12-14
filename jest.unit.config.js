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
  testMatch: ["<rootDir>/tests/unit/**/*.test.ts"],
};
