# Phase 0 spikes

Six short, runnable proofs. They were written after the fact (the work they de-risk already shipped in Phase 1), so each verdict states what the script actually demonstrates and what it does not. Run from `apps/aegis-idp`: `bun run spikes/<file>`.
Spikes 4 to 6 create their own throwaway database (`aegis_test*`) through the test helpers and need the dev Postgres (`docker compose -f docker-compose.dev.yml up -d`).

## 1. Fastify + Prisma on Bun: `spikes/01-fastify-prisma-bun.ts`

Run on Bun 1.3.14 from TS source (no bundling): Fastify 5, Prisma 7 with the `pg` driver adapter, 200 concurrent requests all 200, an interactive transaction and a raw query against PostgreSQL 17.
**Proven:** the stack boots and serves queries and transactions without a build step. **Not proven:** behaviour under production load or long-running pools; Prisma engine-less mode was only exercised through the adapter.

## 2. Zod to OpenAPI to Scalar: `spikes/02-zod-swagger-scalar.ts`

`fastify-type-provider-zod` validates (400 on a bad slug), serializes the response, and `@fastify/swagger` emits the same regex into the OpenAPI body schema; `@scalar/fastify-api-reference` serves an HTML page (200).
**Proven:** one Zod schema drives validation, types and the spec. **Not proven:** that Scalar _renders_ the spec (no browser was available; only the HTTP response was checked).

## 3. SimpleWebAuthn options: `spikes/03-webauthn-options.ts`

Registration options come out with rp "Aegis", `residentKey: required`, `userVerification: required`, a 32-byte challenge and algs -8/-7/-257; authentication options have no `allowCredentials` (discoverable login).
**Proven:** options generation matches the Phase 2 requirements. **Not proven:** any verification here; that is covered in Phase 2 by tests using a software authenticator, which is still not a real browser/authenticator.

## 4. Minimal OIDC with `jose`: `spikes/04-oidc-jose-flow.ts`

Full authorization-code + PKCE flow in-process: registers an app, org, role and permission, signs a user in, gets a code, exchanges it, and verifies the RS256 `at+jwt` with a plain `jose` local JWKS. Claims show `org_slug` and `spike:items:read`; a refresh token is issued. `examples/e2e.ts` is the same flow over real HTTP with a separate relying-party process.
**Proven:** the flow and token format work end to end with only `jose`. **Not proven:** interoperability with a third-party OIDC client library or certification suite.

## 5. SSR login + typed client: `spikes/05-ssr-login-and-typed-client.ts`

The Eta login page renders with its CSRF field; `openapi-fetch` typed by `@aegis/contracts` (`paths`) signs in, lists orgs, creates an org (201) and receives a typed `conflict` error on the duplicate.
**Proven:** the generated types and the cookie+CSRF auth work from a real HTTP client. **Not proven:** the React console in a browser (it is only type-checked and built).

## 6. Histogram p95 under load: `spikes/06-metrics-p95-under-load.ts`

3000 requests at concurrency 50 against `/jwks.json`. Self-contained run: p50 6.7 ms, p95 20.5 ms, p99 41.9 ms from the scraped buckets. Against a running IdP scraped by Prometheus (`TARGET=... METRICS_TOKEN=...`): local bucket p95 27.2 ms vs `histogram_quantile(0.95, increase(...[3m]))` 24.8 ms.
**Proven:** the buckets (5 ms to 5 s) resolve latencies in this range, and Prometheus' answer agrees with a direct computation to within one bucket's interpolation error. **Not proven:** behaviour at production traffic, or multi-instance aggregation.
