---
name: frontend-development
description: "React, TypeScript and Microfrontend conventions for HookFerry: Shell versus Mini App ownership, the versioned MF contract, strict types, components and hooks, TanStack Query server state, loading, empty and error states, accessibility, and BFF-only API access. Use when writing or changing code in any app or package of HookFerry-Frontend."
---

# Frontend development

## Ownership and boundaries

- `apps/shell` owns bootstrap, routing, layout, navigation, theme, the session context, Mini App loading and error boundaries. It holds no business features.
- Mini Apps (`operations`, `management`, `testing`) own their features and data fetching under their `basePath`.
- Apps never import from other apps. Shared code lives only in `packages/*` (`ui`, `api-client`, `telemetry`, `config`) and is bundled at build time.
- No global business store and no cross-app events. Apps link to each other by URL.

## Microfrontend contract

Each Mini App exposes `./App`:

```ts
export type MiniAppProps = {
  contractVersion: 1;
  basePath: string;              // e.g. "/operations"
  session: SessionView;          // { username: string; roles: readonly string[] } – never tokens
  onUnauthorized: () => void;    // the Shell restarts login
  telemetry: Telemetry;          // a no-op until M2
};

export default function App(props: MiniAppProps): JSX.Element;
```

- Changes are additive within a version. A breaking change raises `contractVersion`, and the Shell supports both versions during the transition.
- Only `react`, `react-dom` and `react-router` are shared runtime singletons.
- Remote URLs come from `/config/remotes.json` at runtime, never from build-time constants.
- Every remote renders inside an error boundary and `Suspense`, with a fallback that keeps the Shell usable.

## TypeScript

- `strict` and `noUncheckedIndexedAccess` are on. No `any`: use `unknown` and narrow it. Every non-null assertion (`!`) needs a comment explaining why it is safe.
- API data uses types from `packages/api-client`; untrusted data is checked at the boundary.
- Model UI states as discriminated unions rather than combinations of booleans.

## React

- Function components with typed props; compose small components (`EventTable`, `EventRow`, `AttemptTimeline`).
- Follow the rules of hooks. Extract reusable stateful logic into `useX` hooks.
- Server state goes only through TanStack Query: query keys like `["delivery", "events", filter]`; never copy query data into `useState`; poll with `refetchInterval`; mutations invalidate the affected keys.
- Local UI state uses `useState` or `useReducer`. Derive values instead of duplicating state, and use `useEffect` only to synchronise with external systems.
- Every data view handles loading, empty and error states explicitly. Error states show the correlation ID from the Problem Details response.

```tsx
const events = useEvents(filter);
if (events.isPending) return <EventTableSkeleton />;
if (events.isError) return <ErrorState error={events.error} onRetry={() => events.refetch()} />;
if (events.data.items.length === 0) return <EmptyState message="No events yet" />;
return <EventTable items={events.data.items} />;
```

## UI and accessibility

- Build from `packages/ui` (shadcn/ui on Radix) and Tailwind theme tokens; no ad-hoc colours.
- Semantic HTML first. Every control has an accessible name, is reachable by keyboard and shows visible focus. Tables have header cells. Colour is never the only signal for a status.
- Payloads, headers and IDs render as text (monospace and copyable), never as HTML.

## API access

- Only through `packages/api-client`: same-origin BFF paths, `credentials: "same-origin"`, the CSRF header on state-changing requests, and an `X-Correlation-ID` per user action.
- On 401 call `onUnauthorized`; on 403 show a permission message. Never read, store or pass tokens.

## Checklist

- [ ] No imports across apps; shared code sits in `packages/*`.
- [ ] No `any`, and `pnpm -r typecheck` passes.
- [ ] Loading, empty and error states exist; controls have accessible names and work by keyboard.
- [ ] Server state lives in TanStack Query, with no duplicated state.
- [ ] The MF contract is unchanged or versioned, and the remote still loads in the Shell.
