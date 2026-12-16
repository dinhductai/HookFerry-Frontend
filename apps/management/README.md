# @hookferry/management

The Management Mini App (M1-5): projects and their endpoints, through Management's admin API behind the BFF (`/api/management`, HookFerry-Backend `docs/api/management-api.md`). It is exposed to the Shell as `management/App` (Module Federation, ADR 0002) and also runs standalone for development.

## Screens

| Path | What it shows |
| --- | --- |
| `/management` | The projects, by name. Create, rename and delete one (FR-5) |
| `/management/projects/{projectId}` | A project's endpoints, by name, with their status and destination host, and the form that adds one |
| `/management/endpoints/{endpointId}` | An endpoint: its ingest URL with Copy (FR-7), its name, its destination for display, a field to change the destination, and Disable or Enable, Rotate token and Delete |

## Rules

- **Every change sends the version it read** (`If-Match`). When someone else changed it first, Management answers 412: the screen says so, reads it again and shows the version the server has now, and the user decides whether to try again. A change is never retried by itself: one whose answer was lost may have been applied.
- **Confirmations** (a modal from `@hookferry/ui`, on Radix's dialog): deleting a project (its endpoints go with it), deleting an endpoint, and rotating a token, which says that the old URL stops working as soon as Ingestion has the change, with no grace period. Disabling and enabling need none: each undoes the other.
- **The ingest URL** is the edge's webhook listener on the page's host, port 8081 (`HOOKFERRY_WEBHOOK_PORT` changes it, which the page cannot know). The token in it is the endpoint's only credential: it is shown only on the endpoint's own page, never in a list, and every response holding it (a project's endpoint list too) is dropped from memory 30 s after its screen closes.
- **The destination is write-only once saved** (FR-51, M1-7): Management answers only its host and a display form such as `https://hooks.example.com/…`, never its path or query, which may hold credentials. The endpoint page shows that form, and "Change destination" starts empty: left empty, the destination is kept; filled in, the new URL replaces it whole.
- **The localhost hint** (FR-10): while the destination typed is `localhost`, `127.x.x.x`, `[::1]` or a `*.localhost` name, the form explains that Delivery runs in a container, where that is Delivery itself, and suggests `host.docker.internal`.
- **The forms check what Management checks** (name 1 to 100 characters, an absolute http or https URL without user information, at most 2,048 characters) before sending anything. Whether the destination's host is allowed is Management's decision (`HOOKFERRY_DELIVERY_ALLOWED_HOSTS` until M1-6), and its 400 is shown with its detail.
- **Sessions:** the same rules as Operations (ADR 0003, M1-4). A 401 or 403, from a read or a change, makes the app forget every project and endpoint it holds and abort its requests; a 401 also asks the Shell to sign in again.
- **Untrusted text:** names and URLs render as text only. Errors show fixed sentences plus the validated Problem Details fields and the correlation ID; a destination is never quoted in an error.

## Run it

You need HookFerry-Backend's container stack with an edge that routes Management's admin API (the M1-5 pin bump): Management calls the BFF through the edge, by default `http://hookferry.localhost:8080` (`HOOKFERRY_DASHBOARD_URL` overrides it). Sign in through the Shell or the edge first, as for Operations.

```bash
pnpm --filter @hookferry/management dev        # standalone: http://hookferry.localhost:5175/management
pnpm build
pnpm --filter @hookferry/management preview    # Management's build on 127.0.0.1:5175, for the Shell's dev and preview servers
```

## Files

| File | What it does |
| --- | --- |
| `src/App.tsx` | The routes and the app's own QueryClient |
| `src/queryClient.ts` | Retries, and forgetting everything after a refusal: the same rules as Operations', repeated because apps cannot import each other |
| `src/queries.ts` | Reads and changes through TanStack Query; each change puts its answer in the cache and invalidates the lists it affects |
| `src/projects/`, `src/endpoints/` | The three screens |
| `src/parts.tsx` | The status badge, form field, localhost hint and confirmation dialog |
| `src/validation.ts` | The form checks, the localhost check and the ingest URL |
| `src/errors.ts`, `src/ProblemAlert.tsx` | Failures in fixed sentences, with the correlation ID |

## Tests

`pnpm --filter @hookferry/management test` (Vitest, jsdom). Fetch is stubbed below the API client, so the real client, validators and query code run.
