# HookFerry Frontend

An open-source, self-hostable webhook gateway for reliable event delivery, monitoring, debugging, automatic retries, replay, and failure simulation.

This repository holds the web UI: a Shell and Mini Apps, composed at runtime with Module Federation from S11. The services live in [HookFerry-Backend](https://github.com/dinhductai/HookFerry-Backend).

## Workspace

| Path | Package | Purpose |
| --- | --- | --- |
| `apps/shell` | `@hookferry/shell` | Layout and navigation; will host the Mini Apps. Dev server <http://127.0.0.1:5173> |
| `apps/operations` | `@hookferry/operations` | Events, deliveries and attempts. Dev server <http://127.0.0.1:5174> |
| `packages/ui` | `@hookferry/ui` | shadcn/ui components (Button, Table) and the Tailwind CSS theme |
| `packages/api-client` | `@hookferry/api-client` | The only way to call the backend: same-origin `/api/` paths, a correlation ID per call, Problem Details errors |
| `packages/config` | `@hookferry/config` | The shared strict TypeScript configuration |

Packages are consumed as TypeScript source by the apps' Vite builds, so they have no build step of their own. Apps never import each other.

## Prerequisites

- Node.js 22.22.2 or later on the 22 line, or Node 24 (CI uses 24.22.3).
- pnpm 12.23.0 through Corepack, which ships with Node: run `corepack enable pnpm` once. The exact pnpm version and its SHA-512 are pinned in `package.json`.

## Commands

```bash
pnpm install --frozen-lockfile        # install exactly what pnpm-lock.yaml records
pnpm --filter @hookferry/shell dev    # Shell on http://127.0.0.1:5173
pnpm --filter @hookferry/operations dev

pnpm format:check                     # Prettier (pnpm format fixes it)
pnpm lint                             # ESLint; warnings fail too
pnpm typecheck                        # tsc in every app and package
pnpm test                             # Vitest in every app and package
pnpm build                            # production build of every app
```

Development servers listen on `127.0.0.1` only.

## Dependencies

Every third-party version is pinned exactly in the `catalog` of `pnpm-workspace.yaml`, and package.json files refer to it with `catalog:`. `catalogMode: strict` makes pnpm reject any other version, and `engineStrict: true` rejects packages that do not support the running Node version. Adding or upgrading a dependency needs the owner's approval (see `CLAUDE.md`).

## Continuous integration

GitHub Actions runs the install, format check, lint, type-check, tests and build on every pull request and every push to `main` (`.github/workflows/ci.yml`). Dependabot keeps the pinned actions current.

## Contributing

Engineering conventions are in [`CLAUDE.md`](CLAUDE.md) and [`.claude/skills/`](.claude/skills); tooling decisions are in [`docs/engineering/quality-tooling.md`](docs/engineering/quality-tooling.md).
