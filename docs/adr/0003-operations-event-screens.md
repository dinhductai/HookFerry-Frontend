# 0003. Build the Operations event screens on a per-app QueryClient, checked responses and text-only rendering

- **Status:** Proposed
- **Date:** 2026-11-30
- **Deciders:** project owner
- **Related:** S12 (implementation plan), the S12 design review (30 Nov 2026), ADR 0002 (Module Federation), HookFerry-Backend S9 (Delivery query API) and TD-23

## Context

S12 builds the first business screens: the Operations event list and event detail, on Delivery's query API (S9). The owner approved the design and the dependencies `@tanstack/react-query` and `openapi-typescript` in principle. Several decisions had real alternatives:

- where server state lives in a microfrontend;
- how far to trust responses typed only at compile time;
- how to poll without hiding stale data;
- how to show webhook data that is untrusted and can be large.

Facts that shaped them:

- Delivery returns whole bodies, up to about 12 MiB in base64 (TD-43).
- It has no statement or socket timeout yet (TD-23). The acceptance run showed a request hanging for 20 s while the database was paused.
- A federated Mini App's requests go to the Shell page's origin.

## Decision

**Server state belongs to the Mini App.**
- Operations creates one TanStack Query `QueryClient` per mounted app: in memory, never persisted, and not a Module Federation shared module.
- Transient failures (no response, 5xx) are retried at most twice; client errors, redirects and contract violations never are.
- The first 401 calls `onUnauthorized` once.

**API types are generated; responses are also checked at run time.**
- `packages/api-client` commits Delivery's OpenAPI document from a known backend commit, plus the types openapi-typescript generates from it. CI checks they match, offline.
- A small hand-written validator per schema checks every list and detail response before the UI sees it. Every validator map names every field of the generated type, so a contract change does not compile until it is checked.
- Problem Details fields are kept only when well formed.
- Every call times out after 10 s.

**Polling is honest.**
- The list polls every 2 s unless paused, which WCAG 2.2.2 requires. The detail polls every 2 s while a run is queued or in progress; an event with no run is polled at most 30 times.
- Polling stops while the tab is hidden and after a failure a retry cannot fix.
- Data is called "Out of date" after a failed refresh, or when live data is more than three polls (6 s) old.

**Webhook data is text only.**
- Bodies, headers, query strings and response excerpts render as React text nodes. Base64 is shown as Base64 with the stored byte count.
- Text longer than 64 Ki characters shows its start with an explicit notice and "Show all"; Copy copies everything.
- Lint forbids `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function`.

**Look and theme.**
- The approved design tokens live in `packages/ui`: status tones, system font stacks, about 20 hand-drawn icons, and no icon library.
- The Shell owns the theme: it follows the system's colour scheme through the `dark` class on `<html>`.

**Development integration.**
- Vite's dev and preview servers proxy `/api/delivery` (and, for the Shell, `/apps/operations/` to Operations' preview server).
- Hot reload across the Shell and Mini Apps (ADR 0002, F2) stays deferred.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| One QueryClient shared by the Shell through Module Federation | One cache for all Mini Apps | A shared business store across apps; couples apps' TanStack versions | The architecture forbids shared business state; the approval forbids sharing TanStack Query |
| Trust the generated types (cast the JSON) | No runtime code | A malformed response crashes deep in a component, or shows wrong data | The approval asks for runtime validation at the boundary |
| A validation library (Zod, Valibot) | Less code, schema reuse | A new runtime dependency; it duplicates the OpenAPI schema by hand anyway | No new validation framework without approval; about 200 lines of checks suffice |
| Generate validators from the OpenAPI document | One source of truth | Another generator, and new tooling to approve and review | Too much for two endpoints; reconsider with Management's API (M1-5) |
| Server-sent events or WebSockets instead of polling | Instant updates | Not in S9's API; needs the BFF (M1-1) | The S12 card specifies 2 s polling |
| Relative times ("12 s ago") | Familiar | They change on every poll: layout churn, screen reader noise | Absolute local times; full UTC on the detail |
| Pretty-printing JSON bodies | Easier to read | `JSON.parse` rounds large integers and drops duplicate keys: the body would not be what was received | Raw text only; a labelled formatted view may come later |
| Web fonts (JetBrains Mono, IBM Plex Sans) and an icon library | Distinct look | A third-party request from a local dashboard, the S13 CSP, new packages | System font stacks and hand-drawn SVG icons |
| A theme toggle in S12 | User choice | A new feature; a stored preference | Follow the system now; a toggle can be added in the Shell later |
| Federated hot-reload development now (F2) | Faster Shell-and-Operations work | Needs a dev-only base path and WebSocket proxy, or a weaker manifest check (ADR 0002) | The approved design keeps it deferred; the preview integration mode proves the composition |

## Consequences

- **Positive:**
  - A backend that answers something unexpected cannot crash or mislead the screens.
  - Old data is never shown as fresh.
  - Nothing a webhook sends can run in the dashboard.
  - CI catches drift between the snapshot and the types without a backend.
- **Trade-offs accepted:**
  - An unknown enum value (a run status or outcome added by a later backend) makes the whole response invalid until the snapshot is updated. That is strict, but visible.
  - A 12 MiB body is held in memory once and rendered on request.
  - Polling costs one request every 2 s per open screen.
- **Risks and follow-ups:**
  - **Polling and timing.** The list's own polling adds up to 2 s to "webhook to visible"; S12 measured 0.76 to 1.71 s on a quiet machine, which is not a guarantee.
  - **Contract updates.** When the backend changes the contract, run `update:openapi` and `generate:types`. CI checks only snapshot-to-types, not snapshot-to-backend.
  - **Standalone deep links.** Operations' standalone production build cannot serve deep links (its asset URLs are relative, for federation); develop standalone with `vite dev`.
  - **Still open:** F2 (federated hot-reload development) and the server-side timeouts (TD-23).

## Verification

- Unit and component tests in `packages/api-client`, `packages/ui` and `apps/operations`. Fetch is stubbed below the API client; the run statuses, attempt outcomes, error kinds, polling, cancellation and the XSS case are all covered.
- `pnpm check:api-types` in CI.
- The S12 acceptance run against a disposable backend at HookFerry-Backend `2c8188a`, in a real browser, standalone and federated. Results are in the S12 pull request.
