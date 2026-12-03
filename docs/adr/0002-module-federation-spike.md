# 0002. Compose Mini Apps at runtime with @module-federation/vite

- **Status:** Accepted on 2026-11-29, after the owner's independent review of commit `5b36c45`, which approved the architecture, stack and independent deployment. The review's three fixes, R1 to R3, are applied. All ten spike criteria pass; criterion 6 passes for standalone development only (L1, accepted for S11).
- **Update, 2026-12-04 (S13):** `spike/` is removed. HookFerry-Backend's Nginx edge (its ADR 0005) replaces it and passed acceptance with these images: it serves `/` from the Shell and `/apps/operations/` from Operations, and adds the Content-Security-Policy and the other security headers (F4). CI builds and smoke-tests both images (F3). The spike's files stay in the history, as merged in `a2737a0`; the reproduction steps under Verification need that commit. A spike stack still running stops with `docker compose -p hookferry-spike down`, which needs no Compose file; its images are `hookferry-shell:spike`, `hookferry-operations:spike` and `hookferry-operations:canary`.
- **Date:** 2026-11-29
- **Deciders:** project owner
- **Related:** S11 (implementation plan), architecture decision B9 and risk R7, ADR template 0000

## Context

The architecture composes the dashboard from a Shell and Mini Apps at runtime (B9), but Module Federation with Vite is younger than with Webpack or Rspack (R7). S11 is a time-boxed spike that proves the approved stack before any Mini App feature work. Each criterion passes or fails, and a failed criterion stops the spike instead of changing the architecture.

Stack, checked on npm and Docker Hub on 29 Nov 2026 and pinned in the pnpm catalog or by digest:

- `@module-federation/vite` 1.25.1 (supports Vite 8)
- `@module-federation/runtime` 2.9.4, the exact version the plugin uses
- `react-router` 8.5.3 (needs Node 22.22+ and React 19.2.7+)
- React 19.3.1, Vite 8.4.0, TypeScript 5.9.3
- Images: `node:24.22.3-alpine@sha256:116b800c…` and `nginx:1.30.8-alpine@sha256:8eb04fe3…`

## Decision

Keep runtime Module Federation with `@module-federation/vite` as the composition mechanism. The spike's setup becomes the pattern for every Mini App:

- **Operations (remote)** exposes `./App` from `remoteEntry.js`.
  - It is built with `base: "./"`, so its chunks and CSS resolve under any prefix.
  - `App` never creates a router: its routes are relative and render inside the router that mounts it. Only the standalone entry `main.tsx` creates a `BrowserRouter`.
- **Shell (host)** configures no static remotes.
  - On opening a Mini App it reads `/config/remotes.json` with `cache: "no-store"`.
  - It checks the entry: same origin, under `/apps/<name>/`, a `remoteEntry.js`, and no encoded slashes, query or fragment.
  - It registers the entry on the runtime instance the Vite plugin initialised (`getInstance()`), then loads `<name>/App` inside an error boundary with a Retry fallback.
- **Shared singletons:** `react`, `react-dom` and `react-router`. The Shell provides them; the remote's bundled copies are only fallbacks and are never requested.
- **Images:** each app is served by nginx as the `nginx` user on port 8080.
  - `remotes.json` (all of `/config/`) and `remoteEntry.js` are sent with `Cache-Control: no-store`, whatever the status.
  - Hashed assets are `immutable` only on a successful response (200, 206 or 304). A 404 or any other failure gets `no-store` (R1).
  - The Shell sends unknown paths to `index.html`, for deep links. A missing `/config/` file is a 404, not the page.
  - The build context excludes `.env`, `.env.*`, `.npmrc`, `.netrc`, private keys and certificates at any depth (R2).
- **Spike edge:** `spike/compose.yml` adds a throwaway edge that serves `/` from the Shell and `/apps/operations/` from Operations on `127.0.0.1:8080`. S13's Nginx edge replaced it, and it was removed.
  - Every service has a health check that fetches what it must serve: the Shell its page and `remotes.json`, a remote its `remoteEntry.js`, the edge the Shell through itself.
  - The edge starts only once the Shell and Operations are healthy, so `docker compose up --wait` returns only when the stack can serve (R3).
  - A stopped Mini App does not make the edge unhealthy: it shows its fallback instead.

The contract type `MiniAppProps` is duplicated in both apps during the spike (approved decision 2); see F1.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Static remotes in the Shell's Vite config | Simplest configuration | The remote URL is fixed at build time, which fails criterion 4 | Runtime manifest required |
| Build-time composition (apps as workspace packages) | No runtime loading | No independent deployment of Mini Apps | Only a fallback if federation had failed (B9) |
| A second runtime instance created by the Shell (`createInstance`) | Independent of the plugin's bootstrap | Two share scopes, so the risk of two Reacts | The S11 approval requires reusing the plugin's instance |

## Results

Evidence was collected in the desktop app's Chromium-based browser pane against `http://127.0.0.1:8080`.
- **Final images, with the review fixes:** Shell `sha256:e8b3137d…` and Operations `sha256:c1e3ddd6…`. The fixes changed only nginx configuration, the build context and Compose, so the bundles are unchanged: `assets/index-DlhUjbkw.js` and `assets/App-D4N4R69X.css`.
- **What was re-run on these images:** criteria 1 to 5, 7, 8 and 9, the manifest boundary, and caching. Every result matched.
- **What was not re-run:** criterion 6, development mode, which the fixes do not touch. Criterion 10 was re-run with `pnpm typecheck`.

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | The remote entry loads at runtime from `/apps/operations/` | Pass | Before Operations is opened, no `/apps/` request and no `remotes.json` request. After clicking Operations: `/config/remotes.json`, then `/apps/operations/remoteEntry.js`, its chunks and `/apps/operations/assets/App-D4N4R69X.css` |
| 2 | React, React DOM and React Router are singletons, one copy each in the page | Pass | At runtime: one share scope object shared by both instances (`operations.shareScopeMap.default === shell.shareScopeMap.default`). One entry each, `react@19.3.1`, `react-dom@19.3.1`, `react-router@8.5.3`, provided and loaded by `shell`, and the same entry object seen by `operations`. None of Operations' bundled fallback copies (`…prebuild__react…`) was requested. Hooks (`useParams`) and router context work inside the remote, which fails with a second React or React Router |
| 3 | `/operations/events/123` works when clicked and after a reload | Pass | Clicking the sample link renders "Event 123" in the same document (one navigation entry). A full reload of the URL returns `index.html` (200, `no-cache`) and renders "Event 123" inside the Shell's layout |
| 4 | Pointing `remotes.json` at another URL changes what the Shell loads, without rebuilding the Shell | Pass | A healthy canary build served at `/apps/operations/canary/`. Changing the mounted `spike/config/remotes.json` to `/apps/operations/canary/remoteEntry.js` made the Shell load the canary on the next opening of Operations: heading "Events (rebuilt)" became "Events", in the same document, with no reload. The Shell image (`sha256:e8b3137d…`) and container (`6e9a3516d45f`) were unchanged |
| 5 | Rebuilding only the Operations image shows a visible change after a reload; the Shell image's digest stays the same | Pass | A temporary heading change, then `docker compose build operations` and `up -d --no-deps --wait operations`. The page showed "Events (rebuilt)" after a reload. The Shell image ID was `sha256:e8b3137d…` before and after, and the Shell container `6e9a3516d45f` both times. Local images have no registry digest, so the image ID (config digest) is compared. The change was reverted afterwards |
| 6 | Editing an Operations component during `pnpm dev` updates the page | Pass, standalone only | `pnpm --filter @hookferry/operations dev` at `http://127.0.0.1:5174/operations`. Editing the heading updated the page without a reload (a probe variable survived; one navigation entry). Shell and Operations together in development do not work; see L1 |
| 7 | Stopping Operations shows "Operations is unavailable" with Retry; the rest of the Shell works | Pass | With the `operations` container stopped (`remoteEntry.js` gives 502), the edge and the Shell stay healthy: the fallback heading and Retry button appear, and the start page and navigation still work. After `docker compose start operations` and its health check passed, **Retry recovered without reloading the Shell**: the probe variable set before the restart survived, there was one navigation entry, `remoteEntry.js` answered 502, 502, then 200, and "Events" rendered |
| 8 | Both Docker images build and serve | Pass | `docker compose -f spike/compose.yml up -d --build --force-recreate --wait` returned after Operations and the Shell, then the edge, reported **healthy**. Both images are 102 MB, and every nginx process runs as `nginx`. HTTP results are in the table below |
| 9 | Tailwind styles from the remote render correctly inside the Shell | Pass | `.h-24` exists only in Operations' CSS, not in the Shell's. Inside the Shell, the empty-state cell computes to 96 px tall with the theme's muted colour `oklch(0.556 0 0)`, the remote section to `max-width: 1024px`, and the link is underlined. The same holds when the remote is served under `/apps/operations/canary/` |
| 10 | Type-checking passes with TypeScript 5.9 | Pass | `pnpm typecheck`: all 5 projects pass with TypeScript 5.9.3, with federation type generation off (P5) |

HTTP through the spike edge, final images (status, then `Cache-Control`):

```text
/                                              200  no-cache
/operations/events/123                         200  no-cache
/config/remotes.json                           200  no-store
/config/missing.json                           404  no-store
/apps/operations/remoteEntry.js                200  no-store
/assets/index-DlhUjbkw.js                      200  public, max-age=31536000, immutable
/assets/index-DlhUjbkw.js  (Range: bytes=0-9)  206  public, max-age=31536000, immutable
/assets/index-DlhUjbkw.js  (If-None-Match)     304  public, max-age=31536000, immutable
/apps/operations/assets/App-D4N4R69X.css       200  public, max-age=31536000, immutable
/assets/missing-abc123.js                      404  no-store
/apps/operations/assets/missing-abc123.css     404  no-store
/apps/operations/missing.js                    404  no-cache
```

Before R1, both missing hashed assets above answered 404 with `public, max-age=31536000, immutable`.

### Additional requirements from the S11 approval

| Requirement | Result | Evidence |
| --- | --- | --- |
| Reuse the runtime instance initialised by the Vite plugin | Done | `loadMiniApp` uses `getInstance()` and throws if it is missing; it never calls `init` or `createInstance`. At runtime there is exactly one `shell` instance, and the remote is registered on it (`operations -> http://127.0.0.1:8080/apps/operations/remoteEntry.js`). Unit-tested in `loadMiniApp.test.ts` |
| Operations uses the Shell's router when federated and creates its own only standalone | Done | `App.tsx` only has relative `<Routes>`; only `main.tsx` has a `BrowserRouter`, and it was never requested in the Shell (no `/apps/operations/` request for `main` or `index`). Links inside the remote change the Shell's URL without a reload. Tested with a host `MemoryRouter` in `App.test.tsx` |
| Validate manifest URLs against the same origin and the remote's path boundary | Done | `resolveRemoteEntry` is unit-tested with 22 cases: another origin, protocol-relative, another or sibling prefix, `..` and `%2e%2e`, backslashes, `%2F`, another file, query, fragment, `javascript:`, missing or empty entries. At runtime, an `https://example.com/…` entry was refused with "must be a same-origin /apps/operations/…/remoteEntry.js URL": nothing was registered, no request left the origin, and the fallback was shown |
| Retry recovers after Operations restarts without reloading the Shell | Done | Criterion 7. Chromium fetches a failed module URL again, so no cache-busting is needed (see L5) |
| No caching for `remotes.json` and `remoteEntry.js`; chunks and CSS resolve under the prefix | Done | `no-store` on both, in the table above. The remote's chunks and CSS load from `/apps/operations/assets/…`, and from `/apps/operations/canary/assets/…` when the same build runs under the canary prefix |
| Verify singleton instances at runtime | Done | Criterion 2 |
| Reproducible commands and evidence for all ten criteria | Done | Under Verification, below |

### Fixes from the independent review of `5b36c45`

| Fix | Change | Evidence |
| --- | --- | --- |
| R1: failed asset responses must not be cached long-term | In both `nginx.conf`, `map $status $hashed_asset_cache_control` gives `immutable` only for 200, 206 and 304, and `no-store` for anything else. The Shell's `/config/` is `no-store` with a real 404 | The table above: missing hashed assets are 404 with `no-store`; served, ranged and revalidated assets stay `immutable`; `remotes.json` and `remoteEntry.js` stay `no-store`. Both configurations pass `nginx -t` |
| R2: no local secrets in Docker build contexts | `.dockerignore` excludes `**/.env`, `**/.env.*`, `**/.npmrc`, `**/.netrc`, `**/*.pem`, `**/*.key`, `**/*.p12`, `**/*.pfx`, `**/id_rsa*` and `**/id_ed25519*` | Eight dummy files were planted at the root and in apps and packages: `.env`, `.env.local`, `apps/shell/.env`, `apps/shell/.env.production`, `packages/ui/.npmrc`, `.netrc`, a `.pem` and a `.key`. A probe build that copies the whole context listed 59 files and none of them. The dummies were deleted afterwards |
| R3: health checks that make `up --wait` meaningful | Health checks on the edge, Shell, Operations and canary, using the image's own `wget` as `nginx`; the edge `depends_on` a healthy Shell and Operations | All services were healthy after `up --wait`. A Shell started without `remotes.json`, with the same health command, became **unhealthy** (`wget: server returned error: HTTP/1.1 404 Not Found`). The Operations check exits 0 for `remoteEntry.js` and 1 for a missing file. Stopping Operations left the edge and Shell healthy |

## Limitations, workarounds and deviations

- **L1: no federated development mode.**
  - **Symptom:** the Operations dev server's `remoteEntry.js` imports root-relative URLs such as `/node_modules/.vite/deps/…`. Served through the Shell's origin, those resolve against the Shell's dev server and fail (404, 504).
  - **What works instead:** develop Operations standalone (HMR verified), and test the composition with the production images (`spike/compose.yml`). The owner accepted this for S11; F2 schedules the fix.
  - **Ways to make it work:** a development-only base path `/apps/operations/` for the Operations dev server plus a WebSocket-capable proxy, which also needs a router `basename` in standalone mode; or a development-only cross-origin exception in the manifest check. Neither was done, because both go beyond a minimal spike, and the second weakens the boundary.
  - **Deviation:** a dev proxy for `/apps/operations/` was tried and removed because of this.
- **L2: duplicated base styles.** The remote's CSS repeats Tailwind's base layer and the theme tokens, which are identical. After a remote's URL changes in the same document, both builds' stylesheets stay until the next reload.
- **L3: a rendered Mini App keeps its build.** A changed manifest takes effect when the Mini App is next opened (or after a reload), not while it is on screen.
- **L4: duplicated contract type.** `MiniAppProps` is identical in `apps/shell/src/federation/contract.ts` and `apps/operations/src/contract.ts`. F1 resolves it before the next Mini App.
- **L5: Retry checked only in Chromium.** Retry relies on the browser fetching a failed module URL again; it was verified only in the Chromium-based browser pane. If another browser keeps failed module imports, the fix is to add a cache-busting query to the entry on retries. F5 verifies this before the first public release.
- **L6: image details.**
  - The images inherit `EXPOSE 80` from the nginx base image, although nginx listens on 8080.
  - The base image's startup script logs that it cannot modify `/etc/nginx/conf.d/default.conf`; that file is not used.
  - The Operations image also serves its standalone `index.html`.
- **W1: install step in the images.** `pnpm install --offline` after `pnpm fetch` fails with pnpm 12, because its lockfile supply-chain check needs registry metadata that `pnpm fetch` does not cache. The Dockerfiles use `--prefer-offline`: packages come from the cached layer, and only metadata is fetched.
- **W2: Compose may not recreate a rebuilt container.** With Docker Compose 2.38.1, `up -d --build` twice rebuilt an image but left the running container on the previous one. The verification commands therefore use `--force-recreate`, and the container's image ID is checked against the tag.
- **D1: `spike/` is committed so the checks can be repeated.** It is throwaway: S13's edge replaced it, and S13 removed it (`a2737a0` has it).

## Consequences

- **Positive:**
  - Mini Apps deploy independently, and their URLs are runtime configuration.
  - Each library exists once at runtime.
  - A failed Mini App only affects its own slot, and it recovers without a reload.
- **Trade-offs accepted:** L1 to L6, and W1 and W2.
- **Follow-ups, not implemented in S11.** F1, F2 and F5 were set by the owner's review; each design still needs approval before it is built.

| ID | Follow-up | Target |
| --- | --- | --- |
| F2 | Federated development mode: the Shell and the Mini Apps' dev servers composed with hot reload (L1). The options are under L1 | Before or during S12 |
| F1 | One shared contract for `MiniAppProps` instead of two copies (L4). Proposal: a type-only `packages/mini-app-contract`, or federation type generation once P5 allows it | Before the next Mini App: Management, M1-5 |
| F5 | Verify Retry recovery (criterion 7) in Firefox and in Safari/WebKit; add a cache-busting entry query on retries if one of them keeps failed module imports (L5) | Before the first public release, at the M4 release check |
| F3 | Build both images in CI | Done in S13: the `images` job runs `scripts/smoke-test-images.sh` |
| F4 | The real edge with the Content-Security-Policy and security headers | Done in S13, in HookFerry-Backend (its ADR 0005) |

## Verification

From the repository root of HookFerry-Frontend at commit `a2737a0` (S13 removed `spike/`), with Docker Desktop running and port 8080 free:

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build                       # criterion 10 and the unit tests

docker compose -f spike/compose.yml up -d --build --force-recreate --wait   # criterion 8: returns once all are healthy
docker compose -f spike/compose.yml ps                           # every service "(healthy)"
for p in /assets/missing-abc123.js /apps/operations/assets/missing-abc123.css; do
  printf '%s ' "$p"; curl -sI "http://127.0.0.1:8080$p" | grep -i '^cache-control'
done                                                             # R1: a failed asset is no-store, not immutable
docker compose -f spike/compose.yml exec shell sh -c 'ps -o user,comm'   # nginx processes run as nginx
for p in / /operations/events/123 /config/remotes.json /apps/operations/remoteEntry.js; do
  printf '%s ' "$p"; curl -sI "http://127.0.0.1:8080$p" | grep -i '^cache-control'
done                                                             # no-store on remotes.json and remoteEntry.js
```

Open `http://127.0.0.1:8080` in a Chromium-based browser and use the DevTools console.

```js
// Criterion 2: run on /operations after Operations has rendered.
const fed = globalThis.__FEDERATION__;
const shell = fed.__INSTANCES__.find((i) => i.name === "shell");
const ops = fed.__INSTANCES__.find((i) => i.name === "operations");
console.log("same share scope:", ops.shareScopeMap.default === shell.shareScopeMap.default);
for (const pkg of ["react", "react-dom", "react-router"]) {
  const versions = Object.keys(shell.shareScopeMap.default[pkg]);
  const entry = shell.shareScopeMap.default[pkg][versions[0]];
  console.log(pkg, versions, "from", entry.from, "loaded", Boolean(entry.loaded),
    "same entry in operations:", ops.shareScopeMap.default[pkg][versions[0]] === entry);
}
console.log("fallback copies requested:", performance.getEntriesByType("resource")
  .filter((e) => e.name.includes("/apps/operations/") && e.name.includes("prebuild__react")).length);
```

```js
// Criterion 9: run on /operations.
const cell = document.querySelector("[data-mini-app] td");
console.log(getComputedStyle(cell).height, [...document.styleSheets].map((s) => s.href));
```

- **Criterion 1:** open `/`, look at the Network panel (filter `apps`), then click **Operations**: `remotes.json`, then `/apps/operations/remoteEntry.js` and its assets appear only now.
- **Criterion 3:** on `/operations`, click "Open a sample event", then reload `/operations/events/123`.
- **Criterion 7 and Retry:**
  1. `docker compose -f spike/compose.yml stop operations`, then open `/operations`. The fallback appears.
  2. In the console, run `window.probe = 1`.
  3. `docker compose -f spike/compose.yml start operations`. Wait until `docker compose -f spike/compose.yml ps` shows it healthy, then click **Retry**. Operations renders, and `window.probe` is still `1`.
- **Criterion 5:**
  1. Note `docker image inspect --format '{{.Id}}' hookferry-shell:spike`.
  2. Change the "Events" heading in `apps/operations/src/App.tsx`.
  3. Run `docker compose -f spike/compose.yml build operations && docker compose -f spike/compose.yml up -d --no-deps --force-recreate --wait operations`, then reload.
  4. The change is visible, and the Shell's image ID is unchanged. Revert the heading afterwards.
- **Criterion 4:**
  1. Before step 3 of criterion 5, run `docker tag hookferry-operations:spike hookferry-operations:canary`.
  2. Run `docker compose -f spike/compose.yml --profile canary up -d --no-deps --wait operations-canary`.
  3. Set `spike/config/remotes.json` to `{"operations": "/apps/operations/canary/remoteEntry.js"}`.
  4. Open Operations again. The canary build loads, and the Shell is neither rebuilt nor restarted. Restore the file afterwards.
- **Manifest boundary:** set the entry to `https://example.com/apps/operations/remoteEntry.js`. The fallback appears, the console shows the refusal, and no request leaves the origin.
- **Criterion 6:** `pnpm --filter @hookferry/operations dev`, open `http://127.0.0.1:5174/operations`, and edit the heading.
- **Clean up:** `docker compose -f spike/compose.yml --profile canary down`, which removes containers only; there are no volumes.
