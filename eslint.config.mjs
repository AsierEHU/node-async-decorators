import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", "coverage/", "eslint.config.mjs", "jest.*.config.js"],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // Kept as a warning, as it was in typescript-eslint v5's recommended config.
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  prettier
);
