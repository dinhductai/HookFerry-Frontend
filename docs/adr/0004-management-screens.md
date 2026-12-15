# 0004. Build the Management screens on versioned changes, Radix confirmations and Operations' session rules

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** project owner
- **Related:** M1-5 (implementation plan; design approved 2026-12-14, Q2 to Q4), ADR 0002 (Module Federation), ADR 0003 (Operations screens), HookFerry-Backend `docs/api/management-api.md` and ADR 0011

## Context

M1-5 adds `apps/management`, the Mini App the plan reserves for projects and endpoints (FR-5 to FR-7, FR-10). It is the first screen that changes configuration rather than only reading it. Management's admin API, merged in HookFerry-Backend #31:

- answers every change with a new `version` and needs it back in `If-Match`: 428 without it, 412 when another change came first (Q2);
- returns an endpoint's ingest token in plain text, because the operator needs it to configure the provider (Q3, until M1-8);
- reaches the browser only through the BFF's `/api/management` routes, with the session and the CSRF token.

Destructive changes (deleting a project or an endpoint, rotating a token) need a confirmation, and `packages/ui` had no dialog.

## Decision

**Every change sends the version the screen read, and a 412 is shown, not retried.**
- The api-client sends `If-Match: "<version>"` with each change. On a 412 the screen says that someone changed it first, reads the resource again and shows the server's version; the user decides whether to repeat the change.
- Changes are never retried by TanStack Query. A change whose answer was lost may have been applied; the message says so and asks the user to reload.

**Confirmations use shadcn/ui's Dialog on `@radix-ui/react-dialog` 1.3.4** (Q4), in `packages/ui`. It keeps focus inside, closes with Escape and returns focus to its trigger. Delete and rotate ask first; disable and enable do not, as each undoes the other.

**The ingest token is treated as a secret in the UI.** It appears only on the endpoint's own page, never in a list; every cached response holding it, the project's endpoint list included, is dropped 30 s after its screen closes, and everything is dropped after a 401 or 403.

**The session rules are Operations'** (ADR 0003, M1-4), repeated in Management's own `QueryClient` because apps cannot import each other, and extended to changes: a refused change also forgets everything and aborts the requests in flight.

**The forms check what Management checks** before sending anything, and show the localhost hint (FR-10). Management stays the authority: its 400 detail is shown as it comes.

## Alternatives considered

| Option | Pros | Cons | Why not chosen |
| --- | --- | --- | --- |
| Native `<dialog>` with our own focus handling | No dependency | Focus return, inert background and scroll locking to write and test ourselves | The owner approved Radix (Q4); it is what shadcn/ui builds on |
| Retry a 412 automatically with the new version | Fewer clicks | Silently overwrites another tab's change, which `If-Match` exists to prevent | Defeats Q2 |
| Move the QueryClient rules to a shared package | One copy | A new package needs approval, and TanStack Query in `packages/*` widens what every app bundles | Two short copies, noted in both files, are cheaper for now |
| Show the ingest token only once, at creation | The token is seen less | Losing it needs a rotation, which breaks the provider | Rejected in Q3 until M1-8 encrypts tokens |

## Consequences

- **Positive:** two tabs cannot overwrite each other; destructive changes say what they do before they happen; the MF contract is unchanged.
- **Trade-offs accepted:** 24 small packages from Radix enter the lockfile (MIT, bundled only where a dialog is used); the QueryClient rules live in two apps and must be kept in step.
- **Risks and follow-ups:**
  - The ingest URL assumes the edge's default webhook port, 8081; the page cannot know `HOOKFERRY_WEBHOOK_PORT`.
  - The edge must allow `PATCH` and `DELETE` on `/api/` and route `/apps/management/`: HookFerry-Backend's M1-5 pin bump, which also runs the stack checks (group M) against these screens.

## Verification

- Unit and component tests in `apps/management`, `packages/api-client` and `packages/ui` (If-Match, 412, CSRF, confirmations, focus, refusals).
- The image smoke test covers the Management image.
- The M1-5 pin bump's stack run in HookFerry-Backend, against the real BFF and edge.
