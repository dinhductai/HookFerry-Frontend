# @hookferry/api-client

The only way the apps call the backend. It is bundled into each app at build time.

## What it guarantees

- **Same origin, under `/api/`.** A path is resolved against the page's origin, and anything else throws, because that is a programming error: other origins, dot segments that escape, encoded slashes or backslashes. A federated Mini App's calls go to the Shell page's origin.
- **Redirects are never followed.** They come back as a `redirect` error.
- **A correlation ID per call** (`X-Correlation-ID`). Every error carries one: from the Problem Details or the response header when it is in the backend's format, otherwise the one sent.
- **Errors are returned, not thrown,** as `ApiResult<T>`: `http` (with checked Problem Details), `redirect`, `invalid-response` or `network`. `ApiRequestError` turns one into an exception for TanStack Query; `isTransient` says whether a retry can help (no response, or a 5xx).
- **A 10-second timeout** on every call, body included (`REQUEST_TIMEOUT_MILLIS`), combined with the caller's `AbortSignal`.
- **Checked responses.** Generated types are compile-time only, so `listEvents`, `getEvent` and `revealEvent` also check each response at run time (`src/contract.ts`, `src/delivery.ts`):
  - required fields are present;
  - `null` appears only where the contract allows it;
  - UUIDs, UTC timestamps, numeric ranges, and the exact run statuses, attempt outcomes and encodings are what they should be.

  A response that fails becomes `invalid-response` naming the field, never its value. Fields the contract does not declare are dropped.
- **Checked Problem Details.** Fields are kept only with the expected type, format and length (`parseProblem`), because the UI shows them as text.
- **CSRF token on every change** (M1-3): `postJson`, `patchJson` and `deleteResource` (M1-5) read the BFF's `XSRF-TOKEN` cookie and send it as `X-XSRF-TOKEN`; a GET never carries it. Without the cookie the request goes without the header, and the BFF answers 403 `csrf-token-invalid`.
- **No token in the browser.** The BFF's session cookie is `HttpOnly`: the client never reads it, and no call returns an access, refresh or ID token.

## The BFF's sign-in and session (since M1-3)

| Function | What it does |
| --- | --- |
| `getSession({ signal })` | `GET /api/session`: `{ username, roles }`, or a 401 `http` error without a session (503 when the session store is down) |
| `signOut()` | `POST /api/auth/logout` with the CSRF header: ends the BFF's session and Keycloak's, and answers `{ providerSignedOut }`, false when Keycloak could not be reached |
| `signInUrl(returnTo)` | The path to navigate to (never fetch) to sign in: `/api/auth/login?returnTo=…` |
| `safeReturnTo(path)` | The BFF's own rule for the place to return to: a dashboard path of at most 512 printable ASCII characters, not under `/api`, `/auth` or `/login`; anything else becomes `/` |

## Delivery's query API (since S12)

| Function | Request |
| --- | --- |
| `listEvents({ limit, signal })` | `GET /api/delivery/events?limit=…` (1 to 200, default 50): the newest events first |
| `getEvent(eventId, { signal })` | `GET /api/delivery/events/{eventId}`: one event with its runs and attempts. Check the ID with `isEventId` first |
| `revealEvent(eventId, { signal })` | `POST /api/delivery/events/{eventId}/reveal` (M1-7), with the CSRF header and no body: the values the detail masks, unmasked. Keep the answer in memory only |

The contract itself is documented in HookFerry-Backend, `docs/api/delivery-query-api.md`.

## Management's admin API (since M1-5)

Through the BFF's `/api/management` routes. Every change carries the CSRF header and sends the version the caller read as `If-Match: "<version>"`; a 412 (`isVersionMismatch`) means another change came first, so read the resource again. `problemType` gives the Problem Details `type` after `urn:hookferry:problem:`.

| Function | Request |
| --- | --- |
| `listProjects()`, `getProject(id)` | `GET /api/management/projects[/{id}]` |
| `createProject(name)` | `POST /api/management/projects` |
| `renameProject(project, name)`, `deleteProject(project)` | `PATCH` or `DELETE /api/management/projects/{id}` (a delete answers 204, returned as `undefined`) |
| `listEndpoints(projectId)` | `GET /api/management/projects/{id}/endpoints` |
| `getEndpoint(id)` | `GET /api/management/endpoints/{id}`, with its ingest token |
| `createEndpoint(projectId, { name, destinationUrl })` | `POST /api/management/projects/{id}/endpoints` |
| `editEndpoint(endpoint, { name?, destinationUrl? })`, `deleteEndpoint(endpoint)` | `PATCH` or `DELETE /api/management/endpoints/{id}` |
| `changeEndpoint(endpoint, "disable" \| "enable" \| "rotate-token")` | `POST /api/management/endpoints/{id}/<action>` |

The contract itself is documented in HookFerry-Backend, `docs/api/management-api.md`. IDs are checked to be UUIDs before any call.

## The OpenAPI snapshots and the generated types

One snapshot per service: `delivery` (since S12) and `management` (since M1-5). The list is in `scripts/services.js`.

| File | What it is |
| --- | --- |
| `openapi/<service>.json` | The service's OpenAPI 3.1 document (`GET /v3/api-docs`), with sorted keys |
| `openapi/<service>.source.json` | The HookFerry-Backend commit it came from, currently `51b3749` (M1-5) for both |
| `src/generated/<service>.ts` | Types generated from the snapshot by openapi-typescript. Do not edit |

Prettier and ESLint skip these artefacts, because reformatting them would break the checks below.

```bash
pnpm check:api-types                                   # the committed types are what the snapshots generate (CI runs this)
pnpm --filter @hookferry/api-client generate:types     # regenerate every service's types from its snapshot

# Against a service you started yourself (Delivery on http://127.0.0.1:8093, Management on http://127.0.0.1:8091,
# or HOOKFERRY_DELIVERY_URL / HOOKFERRY_MANAGEMENT_URL):
pnpm --filter @hookferry/api-client compare:openapi management
pnpm --filter @hookferry/api-client update:openapi management <40-character backend commit> http://127.0.0.1:8091
```

- **`check:api-types`** needs no backend and no network. It fails with a message if the types are stale.
- **`compare:openapi`** reports which paths and schemas differ, and exits 1 if anything does.
- **After the backend changes its contract:**
  1. Run `update:openapi` with the backend's commit.
  2. Run `generate:types`.
  3. Fix whatever no longer compiles: each validator lists every field.
  4. Commit all of it together.

## Tests

`pnpm --filter @hookferry/api-client test` (Vitest, Node). Fetch is stubbed; type assertions in `src/generated-types.test.ts` are checked by `pnpm typecheck`.
