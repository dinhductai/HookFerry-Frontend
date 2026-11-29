---
name: security
description: "Security rules for the HookFerry frontend: no tokens in the browser, BFF-only API access with CSRF, XSS-safe rendering of webhook data, safe telemetry, trusted remotes, dependency and container hygiene. Use when handling API calls, sessions, rendering server or webhook data, URLs, telemetry, Dockerfiles or dependencies in HookFerry-Frontend."
---

# Security (frontend)

Follow the approved security baseline in the architecture doc. The browser is untrusted, so keep it free of secrets.

## Tokens and sessions

- Access and refresh tokens never reach JavaScript. Never put them in `localStorage`, `sessionStorage`, URLs, MF props or telemetry.
- The BFF's session cookie is `HttpOnly`; the frontend never reads it.
- The `SessionView` passed to Mini Apps holds only display data: username and roles.

## API calls

- Only through `packages/api-client`, to same-origin BFF paths, with `credentials: "same-origin"`.
- Send the CSRF header on every state-changing request.
- A 401 calls `onUnauthorized` and the Shell restarts login. A 403 shows a permission message; never retry it automatically.

## Rendering untrusted data

- Webhook bodies, headers, query strings and every other server value render as text.
- Never use `dangerouslySetInnerHTML`, `eval` or `new Function`.
- URLs taken from data go into `href` or `src` only if their scheme is `http:` or `https:`.
- Masked values stay masked until the user explicitly reveals them; never cache revealed values.

## Telemetry and logging

- Never log payloads, headers, cookies or tokens to the console or to telemetry.
- Scrub URLs before sending telemetry: no webhook tokens, no query strings.

## Microfrontends

- Load remotes only from the runtime manifest on the same origin, never from user-supplied URLs.
- A remote is trusted code, not a sandbox, so review its dependencies as carefully as the Shell's.

## Dependencies and containers

- Use only approved packages, pinned exactly through the pnpm catalog (`catalogMode: strict`), with the lockfile committed. CI runs `pnpm install --frozen-lockfile`.
- pnpm itself is pinned with its SHA-512 in `packageManager`, which Corepack and CI verify.
- Pin GitHub Actions to full commit SHAs with the release in a comment (`uses: actions/checkout@<sha> # v7.0.1`), never to a tag or branch. Dependabot proposes updates weekly.
- Before proposing a package, check its maintenance, licence and known vulnerabilities.
- Images are pinned to a version tag and its verified multi-platform index digest (`nginx:1.30.8-alpine@sha256:…`), and serve static files with Nginx as a non-root user. Security headers (Content-Security-Policy, `X-Content-Type-Options`, `frame-ancestors`) are set at the edge.

## Checklist

- [ ] No token or secret is reachable from JavaScript, URLs or telemetry.
- [ ] State-changing requests send the CSRF header; 401 and 403 are handled.
- [ ] Untrusted data renders as text only.
- [ ] No new dependency without approval.
