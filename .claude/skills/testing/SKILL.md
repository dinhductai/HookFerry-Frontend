---
name: testing
description: "Frontend testing conventions for HookFerry (Vitest, plus Testing Library pending approval): what to test at which level, naming, determinism, failure states, commands and honest result reporting. Use when writing or changing tests, running test suites, or reporting test results in HookFerry-Frontend."
---

# Testing (frontend)

## Levels

| Level | Tools | Use for |
| --- | --- | --- |
| Unit | Vitest | API client parsing and errors, formatting, masking display, hooks logic, MF contract helpers |
| Component | Vitest with Testing Library and jsdom (pending approval) | Rendering; loading, empty and error states; roles and labels |
| Microfrontend integration | Spike checks (S11), then scripted checks | The Shell loading a remote; the fallback when a remote is down |
| End to end | Playwright, in M4, if approved | Login and critical journeys |

## Conventions

- Arrange, Act, Assert.
- Names read as behaviour: `it("shows the error state with the correlation ID when the API fails")`.
- Query the DOM by role and label, as a user would; never by CSS classes or test-only structure.
- Deterministic: fake timers and fixed dates; no real network. Stub `fetch` at the API-client boundary, never internal functions.
- Independent: no shared mutable state between tests; reset stubs after each test.
- Cover failure states: 401 (calls `onUnauthorized`), 403, 5xx, network error, empty list, a remote that fails to load.
- No large snapshot tests; assert on what matters.

```ts
it("returns the Problem Details correlation ID on a 500", async () => {
  stubFetch(500, { title: "Internal error", correlationId: "c-123" });

  const result = await getEvents({ limit: 50 });

  expect(result).toEqual({ ok: false, error: expect.objectContaining({ correlationId: "c-123" }) });
});
```

## Commands

- Everything: `pnpm -r test`, plus `pnpm -r typecheck`. Type-checking counts as a check.
- One package: `pnpm --filter operations test -- --run src/events`

## Rules

- Never report tests as passing without running them. Quote the actual result: files, tests, failures.
- Never commit `.only` or `.skip`, weaken an assertion, or loosen types to make a build pass.
- Start a bug fix with a failing test that reproduces the bug.
- A flaky test is a bug: fix it, or quarantine it only with the owner's approval.
