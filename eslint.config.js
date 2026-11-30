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
      // Webhook and API data are untrusted and render as text only (security skill): no HTML from strings, no code
      // from strings.
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Render untrusted data as text: never use dangerouslySetInnerHTML.",
        },
        {
          selector:
            "AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]",
          message: "Never write HTML from a string: render text nodes.",
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: "Never write HTML from a string: render text nodes.",
        },
        {
          selector:
            "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
          message: "Never write HTML from a string: render text nodes.",
        },
      ],
      "no-eval": "error",
      "no-new-func": "error",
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
