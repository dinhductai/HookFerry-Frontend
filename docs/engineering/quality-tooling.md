# Quality tooling

Proposed on 28 Nov 2026 and approved for S10 on 29 Nov 2026. Versions were checked on npm and GitHub on 29 Nov 2026 and are pinned exactly in the `catalog` of `pnpm-workspace.yaml`.

| Tool | Status |
| --- | --- |
| Prettier (format check) | Active since S10 |
| ESLint 10 with typescript-eslint, React Hooks and React Refresh | Active since S10 |
| Vitest with Testing Library, jest-dom and jsdom | Active since S10 |
| GitHub Actions build | Active since S10; first run on the S10 pull request |
| Dependabot for GitHub Actions | Active since S10 |
| Dependabot for the images' base images | Active since S14 |
| `eslint-plugin-jsx-a11y` | Skipped until it officially supports ESLint 10; no dependency overrides |

## Commands

| Command | Does |
| --- | --- |
| `pnpm format:check` / `pnpm format` | Check / apply Prettier formatting (`printWidth` 100) |
| `pnpm lint` | ESLint over the whole workspace; any warning fails it (`--max-warnings=0`) |
| `pnpm typecheck` | `tsc --noEmit` in every app and package |
| `pnpm test` | Vitest in every app and package |
| `pnpm build` | Vite production build of every app |
| `pnpm check:api-types` | The committed API types are what the committed OpenAPI snapshot generates (since S12; also in CI) |

## Formatting: Prettier

- `.prettierrc.json` sets only `printWidth: 100`; everything else is Prettier's default.
- `.prettierignore` skips build output, the lockfile, the OpenAPI snapshot and the types generated from it (since S12: reformatting them would break the drift checks), and Markdown. Markdown is shared word for word with HookFerry-Backend, which has no Prettier, so it is reviewed by hand.

## Linting: ESLint 10

`eslint.config.js` at the workspace root:

- `@eslint/js` recommended rules and typescript-eslint's `strictTypeChecked` rules, with type information from each package's `tsconfig.json` (`projectService`).
- `react-hooks/rules-of-hooks` (error) and `react-hooks/exhaustive-deps` (warning, which still fails the lint).
- `react-refresh/only-export-components`, allowing `buttonVariants` next to `Button` as shadcn/ui expects.
- `@typescript-eslint/no-explicit-any` as an error.
- `no-restricted-syntax`, `no-eval` and `no-new-func` (since S12): no `dangerouslySetInnerHTML`, `innerHTML` or `outerHTML` assignment, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`, because webhook and API data render as text only.
- `no-restricted-imports` in `apps/**`: an app may not import another app; shared code goes through `packages/*`.
- `eslint-config-prettier` last, so formatting is left to Prettier.
- Plain JavaScript files (`eslint.config.js` and the api-client's scripts) are linted without type information. The generated API types are not linted.

Accessibility is not linted while `eslint-plugin-jsx-a11y` lacks ESLint 10 support. Component tests query by role and accessible name instead, which fails when a control has no accessible name.

## Tests: Vitest

- Packages and apps run `vitest run`. Component tests use jsdom, Testing Library and jest-dom matchers (set up in each `vitest.setup.ts`); `api-client` runs in Node.
- jsdom 31 needs Node 22.22.2 or later on the 22 line, which `engines` in `package.json` enforces together with `engineStrict: true`.

## Basic CI: GitHub Actions

`.github/workflows/ci.yml` runs on every pull request and every push to `main`, on Node 24.22.3:

`pnpm install --frozen-lockfile`, then `format:check`, `lint`, `typecheck`, `test` and `build`.

- pnpm's version and SHA-512 come from `packageManager` in `package.json`.
- The job has read-only repository permissions, does not keep the checkout token, and stops after 15 minutes. A newer run on the same branch cancels the older one.
- Actions are pinned to full commit SHAs, with the release in a comment:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
- uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
- uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
```

## Dependabot

`.github/dependabot.yml` checks weekly and opens one grouped pull request per entry, reviewed and merged by hand:

- **GitHub Actions** (`ci:` commits): each SHA and its version comment.
- **Base images** (`build:` commits, since S14): the `node` and `nginx` images of `apps/shell/Dockerfile` and `apps/operations/Dockerfile`, tag and digest together. A tag rebuilt upstream is expected to get a pull request for its new digest alone, but that is not yet confirmed: GitHub's documentation does not say so. Node majors and Nginx minors and majors are ignored: a new LTS or stable branch is taken by hand. CI's `images` job builds and smoke-tests both images on every such pull request. The `images` job also pulls a pinned Nginx image for the resources the smoke test must leave alone; Dependabot does not read workflow scripts, and that image only needs to exist, so it is updated by hand when needed.

npm dependencies are not covered; they change only through reviewed catalog updates.
