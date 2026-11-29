# HookFerry Frontend

An open-source, self-hostable webhook gateway for reliable event delivery, monitoring, debugging, automatic retries, replay, and failure simulation.

This repository holds the web UI: a Shell and Mini Apps, composed at runtime with Module Federation. The services live in [HookFerry-Backend](https://github.com/dinhductai/HookFerry-Backend).

## Workspace

| Path | Package | Purpose |
| --- | --- | --- |
| `apps/shell` | `@hookferry/shell` | Host: layout, navigation and the only router; loads Mini Apps at runtime from `/config/remotes.json`. Dev server <http://127.0.0.1:5173> |
| `apps/operations` | `@hookferry/operations` | Mini App for events, deliveries and attempts; exposes `./App` in `remoteEntry.js`. Standalone dev server <http://127.0.0.1:5174/operations> |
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
pnpm --filter @hookferry/shell dev    # Shell on http://127.0.0.1:5173 (Mini Apps need the composed stack below)
pnpm --filter @hookferry/operations dev    # Operations standalone, with hot reload

pnpm format:check                     # Prettier (pnpm format fixes it)
pnpm lint                             # ESLint; warnings fail too
pnpm typecheck                        # tsc in every app and package
pnpm test                             # Vitest in every app and package
pnpm build                            # production build of every app
```

Development servers listen on `127.0.0.1` only.

## Module Federation

The Shell loads each Mini App at runtime: it reads `/config/remotes.json` (never cached), checks that the entry is a same-origin `/apps/<name>/…/remoteEntry.js` URL, and loads `<name>/App` with the Module Federation runtime that the Vite plugin initialised. React, React DOM and React Router are shared singletons provided by the Shell. A Mini App that fails to load shows a fallback with Retry, and the rest of the Shell keeps working.

To run the composed apps from their production images, behind a spike edge on <http://127.0.0.1:8080> (Docker Desktop running):

```bash
docker compose -f spike/compose.yml up -d --build --force-recreate --wait   # returns once every health check passes
docker compose -f spike/compose.yml down
```

`spike/` is temporary until the real edge arrives in S13. Each app's image (`apps/*/Dockerfile`) builds from the repository root, without local secret files such as `.env` (see `.dockerignore`), and serves the app with nginx as a non-root user on port 8080. Hashed assets are cached as immutable only when they were served; `remotes.json` and `remoteEntry.js` are never cached. The S11 spike's results, evidence, limitations and reproduction steps are in [`docs/adr/0002-module-federation-spike.md`](docs/adr/0002-module-federation-spike.md).

## Dependencies

Every third-party version is pinned exactly in the `catalog` of `pnpm-workspace.yaml`, and package.json files refer to it with `catalog:`. `catalogMode: strict` makes pnpm reject any other version, and `engineStrict: true` rejects packages that do not support the running Node version. Adding or upgrading a dependency needs the owner's approval (see `CLAUDE.md`).

## Continuous integration

GitHub Actions runs the install, format check, lint, type-check, tests and build on every pull request and every push to `main` (`.github/workflows/ci.yml`). Dependabot keeps the pinned actions current.

## Contributing

Engineering conventions are in [`CLAUDE.md`](CLAUDE.md) and [`.claude/skills/`](.claude/skills); tooling decisions are in [`docs/engineering/quality-tooling.md`](docs/engineering/quality-tooling.md).
