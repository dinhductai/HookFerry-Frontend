# Quality tooling (proposed, not active yet)

Proposed on 28 Nov 2026, to be activated in S10 once the owner approves. Versions were checked on npm and GitHub on 28 Nov 2026. Nothing below is installed yet.

## Linting and formatting

| Package | Version | Purpose |
| --- | --- | --- |
| `eslint` | 10.16.0 | Linting with flat config (ESLint 9 reached end of life in Aug 2026) |
| `@eslint/js` | 10.0.1 | Recommended JavaScript rules |
| `typescript-eslint` | 8.74.0 | Type-aware TypeScript rules; supports TypeScript up to 6.0 |
| `eslint-plugin-react-hooks` | 7.1.1 | Rules of hooks and effect dependencies |
| `eslint-plugin-react-refresh` | 0.5.8 | Keeps Vite fast refresh working |
| `eslint-config-prettier` | 10.1.9 | Disables rules that conflict with Prettier |
| `globals` | 17.14.0 | Browser globals |
| `prettier` | 3.10.1 | Formatting |

Open question: `eslint-plugin-jsx-a11y` (6.10.2) declares support only up to ESLint 9. The options are:

- **(a)** Run ESLint 10 without it, and check accessibility through code review and component tests.
- **(b)** Add it with a pnpm peer override, verified in S10.

`eslint.config.js` at the workspace root (verified when installed in S10):

```js
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default defineConfig(
  { ignores: ["**/dist/**", "**/coverage/**"] },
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
      "react-refresh/only-export-components": "warn",
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: ["apps/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{ group: ["**/apps/*/**", "@hookferry/shell", "@hookferry/operations", "@hookferry/management", "@hookferry/testing"],
                     message: "Apps must not import other apps; share code through packages/*." }],
      }],
    },
  },
  prettier,
);
```

`.prettierrc.json`: `{ "printWidth": 100 }`, with defaults otherwise. `.prettierignore`: `dist`, `coverage`, `pnpm-lock.yaml`.

Root scripts: `lint` (`eslint .`), `format` (`prettier --write .`), `format:check` (`prettier --check .`), `typecheck` (`pnpm -r typecheck`).

## Component testing, pending approval

| Package | Version | Purpose |
| --- | --- | --- |
| `@testing-library/react` | 16.3.3 | Render components and query them by role and label |
| `@testing-library/jest-dom` | 8.0.0 | DOM assertions; supports Vitest 5 |
| `jsdom` | 31.0.1 | DOM environment for Vitest; needs Node 22.22.2 or later |

## Basic CI: GitHub Actions

`.github/workflows/ci.yml`, added in S10 and first run after the owner approves a push:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6      # reads the version from packageManager
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm format:check
      - run: pnpm lint
      - run: pnpm -r typecheck
      - run: pnpm -r test
      - run: pnpm -r build
```

Actions are pinned to major tags for now. Pinning to commit SHAs and enabling Dependabot are proposed for M4.
