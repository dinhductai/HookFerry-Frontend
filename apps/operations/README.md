# @hookferry/operations

The Operations Mini App: the webhooks HookFerry received and what happened to their deliveries. Since S12 it shows the event list and the event detail from Delivery's query API (HookFerry-Backend S9). It is exposed to the Shell as `operations/App` (Module Federation, see ADR 0002) and also runs standalone for development.

## Run it

You need HookFerry-Backend's container stack with its sign-in (`--profile app --profile auth`): Operations calls the BFF through the edge, by default `http://hookferry.localhost:8080` (`HOOKFERRY_DASHBOARD_URL` overrides it). Sign in through the Shell or the edge first, and open the servers as `hookferry.localhost`, so the browser sends the session cookie (see the [root README](../../README.md#running-against-the-backend)). Without a session the screens show the BFF's 401; with no stack running, "Couldn't reach HookFerry".

**Standalone**, with hot reload:

```bash
pnpm --filter @hookferry/operations dev        # http://hookferry.localhost:5174/operations
HOOKFERRY_DASHBOARD_URL=http://hookferry.localhost:32100 pnpm --filter @hookferry/operations dev   # another stack's edge
```

**Through the Shell**, as production composes it, from production builds:

```bash
pnpm build
pnpm --filter @hookferry/operations preview    # Operations' build on 127.0.0.1:5174
pnpm --filter @hookferry/shell preview         # the Shell on http://hookferry.localhost:5173, in another terminal
```

How the composition works:
- The Shell's dev and preview servers send `/apps/operations/` to Operations' preview server (`HOOKFERRY_OPERATIONS_URL` overrides it), so `/config/remotes.json` resolves on one origin.
- They also send `/api/` and `/auth/` to the stack's edge, because a federated Mini App's requests go to the Shell page's origin.
- `pnpm --filter @hookferry/shell dev` works the same way, against Operations' build.
- Hot reload of Operations inside the Shell is not available yet (ADR 0002, L1 and F2).

**The development proxy:**
- It is only Vite's development and preview configuration, never the production routing: that is the edge (S13), and the BFF from M1-1.
- The servers listen on 127.0.0.1 only.
- `HOOKFERRY_DASHBOARD_URL` and `HOOKFERRY_OPERATIONS_URL` are read from the environment or a git-ignored `.env` file in the app's folder. They never reach the browser's code.

## Screens

| Route | Shows |
| --- | --- |
| `/operations` | 50 events a page, newest first, in the backend's order; **Older events** opens the next page (`?before=<cursor>`), Back or **Newest events** returns (M1-12). For each: run status, short event ID (the link; the whole row opens the event; a button copies the full ID), endpoint name or "Name unknown", time received, content type, size, attempts, the last HTTP status, and the last attempt's latency |
| `/operations/events/:eventId` | The overview (IDs, times, source IP, content type, size, SHA-256, delivery state), every run with its attempts on a timeline, and the request: query string, header lines and body. The body can be copied, downloaded as the exact stored bytes, and, when it is JSON, shown indented (M1-12) |

**What is shown, and how:**
- **Statuses** always have text and an icon, never colour alone: Queued, Retrying (with the time of the next attempt, M2-1), In progress, Succeeded, Failed, Exhausted (M2-1), Cancelled (with its reason, M1-5), No run; Succeeded, HTTP error, Timed out, Connection error, Blocked, Interrupted, In flight.
- **HTTP status codes** are shown apart from the run status: a code alone never decides success.
- **Missing values** are named, never filled in: `null` shows as "Unknown", "None sent", "Not finished" or "Duration not recorded".
- **Query strings** keep three cases apart: absent, empty, and masked whole.
- **Header lines** keep their order and duplicates. Masked values (`***`, `Bearer ***`) are shown exactly as the API returns them.
- **Reveal** (M1-7, FR-50): on the event screen, Reveal masked values asks Delivery for the request's headers and query string and each response's headers, unmasked, with a POST that Delivery logs (who asked, never a value). They replace the masked ones in place until Hide, or until the user leaves the event. They are kept in that screen's state only: never in the query cache, storage or the URL. A later refresh of the event keeps them shown.
- **A run's destination** is never shown: the API does not return it.

**Every data view handles each state:**
- loading, with a skeleton;
- empty;
- a failed first load, with the problem type, detail and correlation ID, plus Try again where it can help;
- not found (404), an invalid ID (400, or refused before any request), sign-in required (401) and no permission (403);
- a failed refresh while data is on screen (a 5xx or a lost connection; a 401 or 403 takes the data off the screen, see below).

## Polling

| Screen | Refreshes | Stops |
| --- | --- | --- |
| List | Every 2 s, and at once when the tab regains focus or the network comes back | While paused (Pause updates), while the tab is hidden, after a failure a retry cannot fix (401, 403, 400, a redirect, a response that breaks the contract) |
| Detail | The same, while a run is queued or in progress; an event with no run at most 30 times | Once every run has succeeded or failed, while the tab is hidden, after a permanent failure; a detail that failed to load waits for Try again or Refresh |

- **One rule per screen** drives the 2-second poll and the refresh on focus or reconnect (`src/events/queries.ts`). A paused list, a finished event or a refused screen stays quiet when the tab regains focus or the network comes back. TanStack Query's own focus and reconnect refetching is off in Operations' `QueryClient`.
- **Refresh** always works, and **Resume updates** refreshes at once. Opening a screen always asks the API.
- **One request at a time.** Leaving a screen, or opening another event, aborts its unfinished request.
- **Failures.** A transient one (no response, or a 5xx) is retried twice. Every call times out after 10 s.
- **Refused (401, 403).** Operations forgets every event it holds (`src/queryClient.ts`): the screen drops its data and shows the refusal in its place, and any other screen's cached data is removed, so returning to a screen shows a loading state, never data from before the refusal. Data comes back only with a later successful answer. The first 401 calls the Shell's `onUnauthorized` once; a 403 shows the permission error without restarting the login. Neither is retried or refreshed by itself.
- **Out-of-date data is never shown as fresh.** After a failed refresh, or when live data is more than 6 s (three polls) old, the indicator says "Out of date" with the time of the last successful load, and the data stays readable.
- **Announcements.** Each screen has one live region. It announces new events, a change of delivery state, or a refresh starting to fail; it never speaks on a routine poll.

## Security

- **Webhook data is untrusted** and renders as text only. Bodies and response excerpts sit in a `<pre>` as React text nodes, never parsed, decoded or rendered as HTML, images or SVG.
- **Base64** is shown as Base64, labelled with the number of bytes it stands for.
- **Large text** (over 64 Ki characters) shows its start with an explicit notice and "Show all"; Copy copies everything. Nothing is cut silently.
- **Lint** forbids `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function` (`eslint.config.js`).
- **Nothing is stored or logged.**
  - Data lives only in the app's in-memory query cache: a detail leaves it 30 s after its screen closes, everything goes after a 401 or 403, and everything goes when the app unmounts.
  - Nothing goes to localStorage, sessionStorage, IndexedDB or telemetry, and nothing is logged.
- **Every request goes through `@hookferry/api-client`:** same origin only, redirects never followed, responses checked against the contract.

## Code

| Path | What it holds |
| --- | --- |
| `src/App.tsx` | The routes, and the app's own `QueryClient` (`src/queryClient.ts`: retries, the 401 callback, forgetting data after a 401 or 403) |
| `src/events/queries.ts` | `useEventList`, `useEventDetail` and the polling rules, which also decide the refresh on focus and reconnect |
| `src/events/status.ts`, `format.ts`, `errors.ts` | How statuses, values and failures are put into words |
| `src/events/*Page.tsx`, `EventTable.tsx`, `EventOverview.tsx`, `DeliveryHistory.tsx`, `RequestSection.tsx`, `parts.tsx` | The screens and their parts |
| `src/test/` | Fetch stubs, contract-typed fixtures and the focus and network signals (`browser.ts`); `render.tsx` mounts the app as the Shell does |

Shared, Delivery-agnostic components come from `@hookferry/ui`: `StatusBadge`, `CodeBlock`, `CopyButton`, `Alert`, `Skeleton`, `Icon`, `Table`. Design decisions and alternatives: `docs/adr/0003-operations-event-screens.md`.

## Tests

`pnpm --filter @hookferry/operations test` (Vitest, jsdom, Testing Library). Fetch is stubbed below the API client, so the real client, contract checks and query code run. Polling tests use fake timers that also advance with real time.

## Limitations

- **No filtering, search or total count.** Generic webhooks have no event type or delivery ID to show; GitHub's arrive in M3.
- **Formatted JSON** is offered up to 1 Mi characters and 32 levels deep; past that, a small untrusted body could ask for a huge indentation.
- **Strict enums.** An enum value the snapshot does not know (a new run status or outcome) makes a response invalid until the snapshot and types are updated.
- **Polling adds delay.** A webhook appears after Delivery has stored it plus up to one 2-second poll. S12 measured 0.76 to 1.71 s; that is not a guarantee.
- **Standalone deep links.** The standalone production build (`preview`) serves `/operations` but not deep links such as `/operations/events/…`, because its asset URLs are relative for federation. Standalone deep links work with `dev`, and federated ones always work.
- **No login yet (M1-3, M1-4).** The 401 and 403 states, including forgetting loaded data, are ready and tested, but nothing triggers them until the BFF arrives.
- **Protected data does not yet follow the session (M1-4).** M1-4 must drop cached data whenever the session ends or changes, abort protected requests in flight, and discard answers that arrive after a refusal. The requirements are in ADR 0003, under Consequences.
