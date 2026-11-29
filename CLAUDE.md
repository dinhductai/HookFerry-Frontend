# HookFerry Frontend: instructions for Claude Code

HookFerry is a self-hosted webhook reliability and testing gateway. This repository holds its web UI: a Shell and Mini Apps composed at runtime with Module Federation. It is a personal engineering and portfolio project built by one developer. A finished, working product comes first; every change must be explainable in a technical interview.

Approved sources of truth (28 Nov 2026). Never change their decisions silently:

- PRD: https://claude.ai/artifact/GigS4UDMyemnYLCacEMspq
- Architecture: https://claude.ai/artifact/L5pL5DWKgiYuwex9u1J1xR
- Implementation plan (task IDs S10–S12, M1-1 onwards): https://claude.ai/artifact/YSuCKmLLCY9PiXUsjMn8qS

## Architecture constraints

- Apps: `shell`, `operations`, `management` (M1-5), `testing` (M3). Packages: `ui`, `api-client`, `telemetry` (M2), `config`. Nothing else without approval.
- Runtime Module Federation with `@module-federation/vite`. `react`, `react-dom` and `react-router` are shared singletons. Remote URLs come from a runtime manifest. Each Mini App is independently built and deployed.
- Mini Apps receive only the versioned contract props: `contractVersion`, `basePath`, `session` view, `onUnauthorized`, `telemetry`.
- Apps never import from each other. There is no shared global business store.
- All API calls go through `packages/api-client` to the BFF on the same origin. The browser never sees access or refresh tokens.
- Webhook data is untrusted and renders as text only.
- Stack: pnpm 12.23.0 (Corepack), Node 22.22.2+ locally (24 LTS in CI and images), TypeScript 5.9.3, React 19.3, React Router 8.5, Vite 8.4, TanStack Query 5, Tailwind CSS 4, shadcn/ui, Vitest 5. Versions are pinned in the pnpm catalog.

## Skills: consult before the matching work

| Skill | Consult when |
| --- | --- |
| `git-workflow` | Creating, syncing or merging a branch; any history or remote operation |
| `commit-conventions` | Staging files or writing a commit message |
| `pull-request` | Preparing a PR or writing review comments |
| `clean-code` | Writing or refactoring any code |
| `frontend-development` | React, TypeScript, Microfrontends, styling, API usage |
| `testing` | Writing tests, running suites, reporting results |
| `security` | Sessions, API calls, rendering data, telemetry, Docker, dependencies |
| `documentation` | README, ADRs, contracts, TSDoc |
| `review-checklist` | Self-review before reporting any task as done |

## Conventions

- Commits follow Conventional Commits. Scopes: `shell`, `operations`, `management`, `testing`, `ui`, `api-client`, `telemetry`, `config`, `build`, `ci`, `docs`.
- Branches are named like `feature/s12-operations-ui` or `chore/s10-frontend-workspace`, one task per branch (prefixes in the `git-workflow` skill).
- Code, comments, docs and commit messages are in English.
- No secrets in code, configuration or commits. `.env*` files are git-ignored, except `.env.example`.
- Commands: `pnpm install --frozen-lockfile`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm --filter @hookferry/shell dev`.

## Task workflow

1. Read the task card in the implementation plan, then state its objective and the important decisions.
2. Create a branch from an up-to-date `main`.
3. Implement only the task's scope, in small steps.
4. Run the task's verification steps and the format check, lint, type-check, tests and build, and record the actual output.
5. Self-review with the `review-checklist` skill and fix the findings.
6. Report the files changed, the verification results (verified versus assumed), blockers and open issues.
7. Stop. Wait for the owner's review before starting the next task.

## Definition of Done

- The task's acceptance criteria and verification steps pass.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass (`pnpm format` fixes formatting).
- The self-review is done, and its findings are fixed or reported.
- The diff has no secrets, generated artifacts or unrelated changes.
- Docs are updated where behaviour, contracts, setup or decisions changed, with an ADR when a decision had alternatives.
- Actual results and remaining limitations have been reported to the owner.

## Approvals: ask first

| Action | Rule |
| --- | --- |
| Commit | On the task branch, after the owner has reviewed the task or asked for the commit |
| Push, open or merge a PR, delete a branch, rewrite history | Only with the owner's explicit approval |
| New dependency, tool or container image | Only after approval, then pinned in the catalog |
| Architecture change, new app or package, MF contract break | Only after approval, recorded in an ADR |
| System-wide settings (Node versions, global tools, WSL, Docker) | Never without separate approval. Enabling pnpm through Corepack is approved for S10 |
