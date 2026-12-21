# Webhooks: an application learns at once that access changed

Status: built (2026-12-15). Step 2 of 4 of the helpdesk integration.

## Why

An application keeps its own session (helpdesk: Supabase). When someone is suspended or removed in Aegis, that session
stays open until the application asks again. Aegis has to tell it.

## Decisions

- **The event carries the state, not the change.** `member.updated` says "this person, in this org: access yes or no, these
  roles", read when it is sent. A lost, repeated or late event is harmless: the next one tells the whole truth.
- **Three events:** `member.updated`, `org.updated` (name, access) and `user.signed_out` (password or factors reset: end the
  sessions that began before `before`, so a late event never ends a new one). An application gets only events about its own access.
- **Database triggers fill the outbox**, in the transaction of the change. No code path can forget it, and a crash between the
  change and the event loses nothing. Rejected: calls next to each audit record (easy to miss, not atomic).
- **One waiting event per person and org.** A new change refreshes it (new id, sent now), so a burst sends once.
- **Standard Webhooks signature** (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,...`, HMAC-SHA256, `whsec_` secret).
  After a rotation both secrets sign for 24 hours. The secret is sealed at rest and shown once.
- **Retries** for about two days, then the event is marked failed; staff can send the failed ones again.
- One endpoint per application, set by platform staff (`catalog:manage`).
- The application's own `/v1` changes are announced too: the state is the same, so nothing is lost by handling them.

## Safety

- Redirects are not followed, 10 seconds per call, the answer's body is never read or shown.
- Production: https only, and never an address that resolves to loopback or link-local (cloud metadata).
- The payload has ids, role names and the org's name. No email, no person's name.
- A suspended application gets nothing until it is active again; its events wait.

## Not now

More than one endpoint, event filters, a delivery log with bodies.
