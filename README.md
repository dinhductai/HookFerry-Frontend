# HookFerry Frontend

An open-source, self-hostable webhook gateway for reliable event delivery, monitoring, debugging, automatic retries, replay, and failure simulation.

This repository holds the web UI: a Shell and Mini Apps, composed at runtime with Module Federation. The services live in [HookFerry-Backend](https://github.com/dinhductai/HookFerry-Backend).

## Workspace

| Path | Package | Purpose |
| --- | --- | --- |
| `apps/shell` | `@hookferry/shell` | Host: layout, navigation and the only router; loads Mini Apps at runtime from `/config/remotes.json`. Dev server <http://127.0.0.1:5173> |
| `apps/operations` | `@hookferry/operations` | Mini App for webhook events: the event list and the event detail with runs and attempts (since S12); exposes `./App` in `remoteEntry.js`. Standalone dev server <http://127.0.0.1:5174/operations>. See [`apps/operations/README.md`](apps/operations/README.md) |
| `apps/management` | `@hookferry/management` | Mini App for projects and endpoints: create, rename and delete projects; create, edit, disable, rotate the token of and delete endpoints (since M1-5). Standalone dev server <http://127.0.0.1:5175/management>. See [`apps/management/README.md`](apps/management/README.md) |
| `packages/ui` | `@hookferry/ui` | The Tailwind CSS theme (light and dark, status tones) and shared components: shadcn/ui Button, Table, Skeleton, Dialog and Input, plus StatusBadge, CodeBlock, CopyButton, Alert and Icon |
| `packages/api-client` | `@hookferry/api-client` | The only way to call the backend: same-origin `/api/` paths, a correlation ID and a 10 s timeout per call, Problem Details errors, Delivery's and Management's APIs with generated types and runtime contract checks. See [`packages/api-client/README.md`](packages/api-client/README.md) |
| `packages/config` | `@hookferry/config` | The shared strict TypeScript configuration |

Packages are consumed as TypeScript source by the apps' Vite builds, so they have no build step of their own. Apps never import each other.

## Prerequisites

- Node.js 22.22.2 or later on the 22 line, or Node 24 (CI uses 24.22.3).
- pnpm 12.23.0 through Corepack, which ships with Node: run `corepack enable pnpm` once. The exact pnpm version and its SHA-512 are pinned in `package.json`.

## Commands

```bash
pnpm install --frozen-lockfile        # install exactly what pnpm-lock.yaml records
pnpm --filter @hookferry/shell dev    # Shell on http://hookferry.localhost:5173; Operations from its preview server (below)
pnpm --filter @hookferry/operations dev    # Operations standalone, with hot reload
pnpm --filter @hookferry/management dev    # Management standalone, with hot reload

pnpm format:check                     # Prettier (pnpm format fixes it)
pnpm lint                             # ESLint; warnings fail too
pnpm typecheck                        # tsc in every app and package
pnpm test                             # Vitest in every app and package
pnpm build                            # production build of every app
pnpm check:api-types                  # generated API types match the committed OpenAPI snapshots (no backend needed)
```

Development servers listen on `127.0.0.1` only.

## Running against the backend

The screens call the BFF through a development proxy, so the browser only ever calls its own origin, as it does through the edge. Since M1-3 the proxy goes to the edge of HookFerry-Backend's container stack (`--profile app --profile auth`), never straight to a service: every API call needs the BFF's session, and the sign-in runs through Keycloak there.

| Server | Proxies | Default target | Override |
| --- | --- | --- | --- |
| Shell `dev` and `preview` (5173) | `/api/`, `/auth/` | `http://hookferry.localhost:8080` (the edge) | `HOOKFERRY_DASHBOARD_URL` |
| Shell `dev` and `preview` (5173) | `/apps/operations/` | `http://127.0.0.1:5174` (Operations' `preview`) | `HOOKFERRY_OPERATIONS_URL` |
| Shell `dev` and `preview` (5173) | `/apps/management/` | `http://127.0.0.1:5175` (Management's `preview`) | `HOOKFERRY_MANAGEMENT_APP_URL` |
| Operations `dev` and `preview` (5174) | `/api/` | `http://hookferry.localhost:8080` (the edge) | `HOOKFERRY_DASHBOARD_URL` |
| Management `dev` and `preview` (5175) | `/api/` | `http://hookferry.localhost:8080` (the edge) | `HOOKFERRY_DASHBOARD_URL` |

```bash
pnpm build                                                 # through the Shell, from production builds:
pnpm --filter @hookferry/operations preview                # terminal 1
pnpm --filter @hookferry/management preview                # terminal 2
pnpm --filter @hookferry/shell preview                     # terminal 3: http://hookferry.localhost:5173/operations

pnpm --filter @hookferry/operations dev                    # standalone: http://hookferry.localhost:5174/operations
```

**Signing in during development:**
- Open the servers as `hookferry.localhost`, never `127.0.0.1`: the BFF's session cookie belongs to that host name, whatever the port, and the browser resolves it to this machine.
- The Shell's Sign in button goes to the BFF through the proxy. Keycloak and the BFF then send the browser to the edge's own address (`HOOKFERRY_DASHBOARD_URL` in the backend's `.env`), so the sign-in ends on the edge's Shell. Go back to port 5173 or 5174 afterwards: the session cookie is already there.
- Management's changes need an edge that routes its admin API (`PATCH` and `DELETE` on `/api/`): HookFerry-Backend's M1-5 pin bump.
- Operations standalone has no sign-in page: sign in through the Shell or the edge first. Without a session its screens show the BFF's 401.

- **Where the overrides come from:** the environment, or a git-ignored `.env` file in the app's folder. They are read only by the Vite config and never reach the browser's code.
- **Development only.** This is not the production routing: in containers, HookFerry-Backend's edge routes (S13), and the BFF from M1-1.
- **Hot reload of a Mini App inside the Shell** is still open (ADR 0002, F2): develop Operations standalone.
- **More:** polling, states, security and limitations are in [`apps/operations/README.md`](apps/operations/README.md); the OpenAPI snapshot workflow is in [`packages/api-client/README.md`](packages/api-client/README.md); the S12 decisions and their alternatives are in [`docs/adr/0003-operations-event-screens.md`](docs/adr/0003-operations-event-screens.md).

## Design and security

The look follows the S12 design review:
- **Surfaces and type.** Neutral slate surfaces with hairline borders and no shadows; system fonts, with a monospace font for IDs, hashes and payloads.
- **Status.** Colour is used only for status, always with an icon and text. Every text colour has at least 5.4:1 contrast in both themes.
- **Theme.** The Shell owns it, and it follows the system's colour scheme.

Webhook data is untrusted:
- It renders as text only, never as HTML; lint forbids `dangerouslySetInnerHTML`, `innerHTML`, `eval` and similar.
- Masked values stay masked until the operator reveals them on one event (M1-7); revealed values live in that screen's state only, never in a cache, storage or the URL.
- Nothing is stored in the browser or logged.

## Module Federation

The Shell loads each Mini App at runtime: it reads `/config/remotes.json` (never cached), checks that the entry is a same-origin `/apps/<name>/…/remoteEntry.js` URL, and loads `<name>/App` with the Module Federation runtime that the Vite plugin initialised. React, React DOM and React Router are shared singletons provided by the Shell. A Mini App that fails to load shows a fallback with Retry, and the rest of the Shell keeps working.

The S11 spike's results, evidence, limitations and reproduction steps are in [`docs/adr/0002-module-federation-spike.md`](docs/adr/0002-module-federation-spike.md).

## Container images

Each app's image (`apps/*/Dockerfile`) builds from the repository root, without local secret files such as `.env` (see `.dockerignore`), and serves the app with nginx as the unprivileged `nginx` user (101) on port 8080:
- **Caching.** Hashed assets are cached as immutable only when they were served; `remotes.json` and `remoteEntry.js` are never cached.
- **Logs.** No access log, and only critical errors: at the error level nginx would quote the request line, query string included (S13). This narrows what is written; it is not a redaction mechanism.
- **Where they run.** HookFerry-Backend's Compose file runs both images behind its Nginx edge, which adds the routing, the Content-Security-Policy and the other security headers: see its README, "Run everything in containers", and its ADR 0005. It never builds or pulls them, so build them here first, under the tags it expects:

```bash
docker build --tag hookferry-shell:local --file apps/shell/Dockerfile .
docker build --tag hookferry-operations:local --file apps/operations/Dockerfile .
docker build --tag hookferry-management-ui:local --file apps/management/Dockerfile .
```

- **Other tags** work through `HOOKFERRY_SHELL_IMAGE`, `HOOKFERRY_OPERATIONS_IMAGE` and `HOOKFERRY_MANAGEMENT_UI_IMAGE` there. The UI image is `hookferry-management-ui`, because `hookferry-management` is the backend's Management service. A new Operations build replaces its container alone; the Shell and the edge keep running (HookFerry-Backend's README, "Stop, and replace one container").
- **Smoke test.** `sh scripts/smoke-test-images.sh` builds the three images and runs each under the hardening that Compose file applies: user 101, a read-only root, no capabilities, no new privileges, 64 MiB. It checks the pages served and their `Cache-Control`, and that a request's query string does not reach the log. It pushes nothing, and runs from Git Bash on Windows too.
  - **What it removes.** Each run has its own ID and removes only what it created: its containers, and its images tagged `smoke-<run ID>`.
  - **`IMAGE_TAG=local`** keeps both images under that tag if they pass, ready for HookFerry-Backend.
  - **Existing tags.** A run never replaces a tag that already exists: it stops before building. CI checks this, and that an existing image and container stay as they were.

HookFerry-Backend's S13 stack needs images built from this revision or later. Images built before S13 (S11, S12) still run behind its edge, but they log every request line, query string included, in Nginx's default access log format.

The S11 spike's throwaway stack, `spike/`, was removed in S13: the edge above replaces it (ADR 0002).

## Dependencies

Every third-party version is pinned exactly in the `catalog` of `pnpm-workspace.yaml`, and package.json files refer to it with `catalog:`. `catalogMode: strict` makes pnpm reject any other version, and `engineStrict: true` rejects packages that do not support the running Node version. Adding or upgrading a dependency needs the owner's approval (see `CLAUDE.md`).

## Continuous integration

GitHub Actions runs the install, format check, lint, type-check, tests and build on every pull request and every push to `main` (`.github/workflows/ci.yml`). A second job builds both images and runs the smoke test above; nothing is pushed to a registry. Dependabot proposes updates of the pinned actions and of the images' base images, each reviewed by hand.

## Contributing

Engineering conventions are in [`CLAUDE.md`](CLAUDE.md) and [`.claude/skills/`](.claude/skills); tooling decisions are in [`docs/engineering/quality-tooling.md`](docs/engineering/quality-tooling.md).
