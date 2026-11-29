# 0002. Compose Mini Apps at runtime with @module-federation/vite

- **Status:** Proposed. All ten spike criteria pass; criterion 6 passes for standalone development only (see L1). Awaiting the owner's review.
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
  - `remotes.json` and `remoteEntry.js` are sent with `Cache-Control: no-store`.
  - Hashed assets are `immutable`.
  - The Shell sends unknown paths to `index.html`, for deep links.
- **Spike edge:** `spike/compose.yml` adds a throwaway edge that serves `/` from the Shell and `/apps/operations/` from Operations on `127.0.0.1:8080`. S13's Nginx edge replaces it.

The contract type `MiniAppProps` is duplicated in both apps during the spike (approved decision 2); see F1.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Static remotes in the Shell's Vite config | Simplest configuration | The remote URL is fixed at build time, which fails criterion 4 | Runtime manifest required |
| Build-time composition (apps as workspace packages) | No runtime loading | No independent deployment of Mini Apps | Only a fallback if federation had failed (B9) |
| A second runtime instance created by the Shell (`createInstance`) | Independent of the plugin's bootstrap | Two share scopes, so the risk of two Reacts | The S11 approval requires reusing the plugin's instance |

## Results

Evidence was collected in the desktop app's Chromium-based browser pane against `http://127.0.0.1:8080`, with the final images:
- Shell `sha256:5018a3db…`, serving bundle `assets/index-DlhUjbkw.js`
- Operations `sha256:73c6d159…`, serving `assets/App-D4N4R69X.css`

The browser checks for criteria 4, 5 and 7 ran on earlier builds of the same sources. Those served the same content-hashed bundles, so the evidence applies to these images.

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | The remote entry loads at runtime from `/apps/operations/` | Pass | Before Operations is opened, no `/apps/` request and no `remotes.json` request. After clicking Operations: `/config/remotes.json`, then `/apps/operations/remoteEntry.js`, its chunks and `/apps/operations/assets/App-D4N4R69X.css` |
| 2 | React, React DOM and React Router are singletons, one copy each in the page | Pass | At runtime: one share scope object shared by both instances (`operations.shareScopeMap.default === shell.shareScopeMap.default`). One entry each, `react@19.3.1`, `react-dom@19.3.1`, `react-router@8.5.3`, provided and loaded by `shell`, and the same entry object seen by `operations`. None of Operations' bundled fallback copies (`…prebuild__react…`) was requested. Hooks (`useParams`) and router context work inside the remote, which fails with a second React or React Router |
| 3 | `/operations/events/123` works when clicked and after a reload | Pass | Clicking the sample link renders "Event 123" in the same document (one navigation entry). A full reload of the URL returns `index.html` (200, `no-cache`) and renders "Event 123" inside the Shell's layout |
| 4 | Pointing `remotes.json` at another URL changes what the Shell loads, without rebuilding the Shell | Pass | A canary build served at `/apps/operations/canary/`. Changing the mounted `spike/config/remotes.json` to `/apps/operations/canary/remoteEntry.js` made the Shell load the canary on the next opening of Operations: heading "Events (rebuilt)" became "Events", in the same document, with no reload. The Shell image (`sha256:71972106…`) and container (`c979aa45bcb0`) were unchanged |
| 5 | Rebuilding only the Operations image shows a visible change after a reload; the Shell image's digest stays the same | Pass | A temporary heading change, then `docker compose build operations` and `up -d --no-deps operations`. The page showed "Events (rebuilt)" after a reload. The Shell image ID before and after: `sha256:71972106…`, the same; Shell container `c979aa45bcb0`, the same. Local images have no registry digest, so the image ID (config digest) is compared. The change was reverted afterwards |
| 6 | Editing an Operations component during `pnpm dev` updates the page | Pass, standalone only | `pnpm --filter @hookferry/operations dev` at `http://127.0.0.1:5174/operations`. Editing the heading updated the page without a reload (a probe variable survived; one navigation entry). Shell and Operations together in development do not work; see L1 |
| 7 | Stopping Operations shows "Operations is unavailable" with Retry; the rest of the Shell works | Pass | With the `operations` container stopped (`remoteEntry.js` gives 502): the fallback heading and Retry button appear, and the start page and navigation still work. After `docker compose start operations`, **Retry recovered without reloading the Shell**: the probe variable set before the restart survived, there was one navigation entry, `remoteEntry.js` answered 502, 502, then 200, and "Events" rendered |
| 8 | Both Docker images build and serve | Pass | `docker compose -f spike/compose.yml up -d --build --wait`: both images build (102 MB each), and every nginx process runs as `nginx`. HTTP results are in the table below |
| 9 | Tailwind styles from the remote render correctly inside the Shell | Pass | `.h-24` exists only in Operations' CSS, not in the Shell's. Inside the Shell, the empty-state cell computes to 96 px tall with the theme's muted colour `oklch(0.556 0 0)`, the remote section to `max-width: 1024px`, and the link is underlined. The same holds when the remote is served under `/apps/operations/canary/` |
| 10 | Type-checking passes with TypeScript 5.9 | Pass | `pnpm typecheck`: all 5 projects pass with TypeScript 5.9.3, with federation type generation off (P5) |

HTTP through the spike edge, final images:

```text
/                                         200  text/html               no-cache
/operations/events/123                    200  text/html               no-cache
/config/remotes.json                      200  application/json        no-store
/apps/operations/remoteEntry.js           200  application/javascript  no-store
/apps/operations/assets/App-D4N4R69X.css  200  text/css                public, max-age=31536000, immutable
/assets/index-DlhUjbkw.js                 200  application/javascript  public, max-age=31536000, immutable
/apps/operations/missing.js               404  text/html               no-cache
```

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

## Limitations, workarounds and deviations

- **L1: no federated development mode.**
  - **Symptom:** the Operations dev server's `remoteEntry.js` imports root-relative URLs such as `/node_modules/.vite/deps/…`. Served through the Shell's origin, those resolve against the Shell's dev server and fail (404, 504).
  - **What works instead:** develop Operations standalone (HMR verified), and test the composition with the production images (`spike/compose.yml`).
  - **Ways to make it work:** a development-only base path `/apps/operations/` for the Operations dev server plus a WebSocket-capable proxy, which also needs a router `basename` in standalone mode; or a development-only cross-origin exception in the manifest check. Neither was done, because both go beyond a minimal spike, and the second weakens the boundary.
  - **Deviation:** a dev proxy for `/apps/operations/` was tried and removed because of this.
- **L2: duplicated base styles.** The remote's CSS repeats Tailwind's base layer and the theme tokens, which are identical. After a remote's URL changes in the same document, both builds' stylesheets stay until the next reload.
- **L3: a rendered Mini App keeps its build.** A changed manifest takes effect when the Mini App is next opened (or after a reload), not while it is on screen.
- **L4: duplicated contract type.** `MiniAppProps` is identical in `apps/shell/src/federation/contract.ts` and `apps/operations/src/contract.ts`; see F1.
- **L5: Retry checked only in Chromium.** Retry relies on the browser fetching a failed module URL again; it was verified only in the Chromium-based browser pane. If another browser keeps failed module imports, the fix is to add a cache-busting query to the entry on retries.
- **L6: image details.**
  - The images inherit `EXPOSE 80` from the nginx base image, although nginx listens on 8080.
  - The base image's startup script logs that it cannot modify `/etc/nginx/conf.d/default.conf`; that file is not used.
  - The Operations image also serves its standalone `index.html`.
- **W1: install step in the images.** `pnpm install --offline` after `pnpm fetch` fails with pnpm 12, because its lockfile supply-chain check needs registry metadata that `pnpm fetch` does not cache. The Dockerfiles use `--prefer-offline`: packages come from the cached layer, and only metadata is fetched.
- **D1: `spike/` is committed so the checks can be repeated.** It is throwaway: S13's edge replaces it.

## Consequences

- **Positive:**
  - Mini Apps deploy independently, and their URLs are runtime configuration.
  - Each library exists once at runtime.
  - A failed Mini App only affects its own slot, and it recovers without a reload.
- **Trade-offs accepted:** L1 to L6.
- **Risks and follow-ups (each needs approval):**
  - **F1:** a permanent home for the contract type. Proposal: a type-only `packages/mini-app-contract`, or federation type generation once P5 allows it.
  - **F2:** federated development mode (L1), if day-to-day work on Shell and Operations together needs it.
  - **F3:** build both images in CI.
  - **F4:** the real edge, CSP and security headers in S13.

## Verification

From the repository root of HookFerry-Frontend, with Docker Desktop running and port 8080 free:

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build                       # criterion 10 and the unit tests

docker compose -f spike/compose.yml up -d --build --wait         # criterion 8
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
  3. `docker compose -f spike/compose.yml start operations`, then click **Retry**. Operations renders, and `window.probe` is still `1`.
- **Criterion 5:**
  1. Note `docker image inspect --format '{{.Id}}' hookferry-shell:spike`.
  2. Change the "Events" heading in `apps/operations/src/App.tsx`.
  3. Run `docker compose -f spike/compose.yml build operations && docker compose -f spike/compose.yml up -d --no-deps operations`, then reload.
  4. The change is visible, and the Shell's image ID is unchanged. Revert the heading afterwards.
- **Criterion 4:**
  1. Before step 3 of criterion 5, run `docker tag hookferry-operations:spike hookferry-operations:canary`.
  2. Run `docker compose -f spike/compose.yml --profile canary up -d operations-canary`.
  3. Set `spike/config/remotes.json` to `{"operations": "/apps/operations/canary/remoteEntry.js"}`.
  4. Open Operations again. The canary build loads, and the Shell is neither rebuilt nor restarted. Restore the file afterwards.
- **Manifest boundary:** set the entry to `https://example.com/apps/operations/remoteEntry.js`. The fallback appears, the console shows the refusal, and no request leaves the origin.
- **Criterion 6:** `pnpm --filter @hookferry/operations dev`, open `http://127.0.0.1:5174/operations`, and edit the heading.
- **Clean up:** `docker compose -f spike/compose.yml --profile canary down`, which removes containers only; there are no volumes.
