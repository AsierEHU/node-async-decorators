import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", "coverage/", "eslint.config.mjs", "jest.*.config.js"],
  },
  js.configs.recommended,
  // Type-aware rules (e.g. no-floating-promises, no-misused-promises).
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      // Storages and test helpers implement Promise-returning interfaces with
      // async functions that do not need to await anything.
      "@typescript-eslint/require-await": "off",
    },
  },
  prettier
);
