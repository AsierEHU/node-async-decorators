/** Shared by jest.unit.config.js and jest.integration.config.js. */
/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  // Undo every jest.spyOn after each test, so no test leaks mocks.
  restoreMocks: true,
  collectCoverage: true,
  // Fail the run if coverage drops below these percentages.
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  },
};
