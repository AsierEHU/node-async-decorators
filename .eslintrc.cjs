module.exports = {
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "prettier",
  ],
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint"],
  root: true,
  ignorePatterns: [
    "dist",
    ".eslintrc.cjs",
    "jest.unit.config.js",
    "jest.integration.config.js",
  ],
};
