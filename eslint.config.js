import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["**/dist/**", "**/coverage/**", "packages/api-client/src/generated/**"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // buttonVariants is exported next to Button, as shadcn/ui components that style links with it expect.
      "react-refresh/only-export-components": ["warn", { allowExportNames: ["buttonVariants"] }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // Plain JavaScript (this file) is outside every tsconfig, so it gets the rules without type information.
    files: ["**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["apps/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/apps/*/**",
                "@hookferry/shell",
                "@hookferry/operations",
                "@hookferry/management",
                "@hookferry/testing",
              ],
              message: "Apps must not import other apps; share code through packages/*.",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
