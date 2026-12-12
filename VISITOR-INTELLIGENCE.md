# Visitor Intelligence

## Architecture and privacy

Visitor analytics is enabled by default on public pages unless a browser has a
saved declined preference. The Privacy Preferences toggle is enabled by
default, and changes take effect when saved. Public page tracking excludes
admin, auth, account-linking, and API routes. Only the explicit public route
allowlist is tracked. Dynamic project, knowledge, achievement, and skill paths
are stored as safe route templates; certificate paths and unknown routes are
excluded. The server assigns fixed titles to allowed routes rather than
trusting browser titles. Query strings, fragments, and dynamic path values are
never stored. Referrers are reduced to external hostnames, and the user-agent
is parsed transiently into a browser family/major version, operating system,
and device category. Raw IP addresses and raw user-agent strings are not
stored.

The server issues cryptographically random visitor and session UUIDs in
HttpOnly, SameSite=Lax cookies, signed with
`VISITOR_ANALYTICS_COOKIE_SECRET`. The secret must be at least 32 bytes and
must remain server-side. The ingestion route uses `SUPABASE_SERVICE_ROLE_KEY`
only in server-only code, validates signed cookie possession and same-origin
requests, and calls RPCs that are executable only by `service_role`. Requests
are serialized in-browser and carry database-enforced idempotency keys.
Withdrawal records a server-side revocation marker so an in-flight request
cannot recreate deleted history. Anonymous and authenticated browser roles have
no direct privileges on analytics tables. The admin app uses its existing
authenticated Supabase client and `private.is_admin()`-guarded RLS policies.

An optional account link is a separate Google sign-in and explicit
confirmation. Sign-in itself never links history. The linked record stores an
account UUID and provider, not email/profile details. Deleting a visitor record
deletes sessions, page views, and its identity link through foreign-key
cascades.

Session boundaries are 30 minutes of inactivity. A new page request after an
expired session closes the prior session at its last observed activity; this
is an approximate end time, not browser-close telemetry. Retention defaults to
180 inactive days and is configurable using `VISITOR_ANALYTICS_RETENTION_DAYS`
(30–730). The ingestion RPC performs a throttled daily cleanup.

## Supabase setup

Apply `supabase/migrations/20261206103700_visitor_intelligence.sql`, followed by
`supabase/migrations/20261206111000_visitor_intelligence_privacy_reliability.sql`,
to the intended Supabase project using the established migration workflow.
The second migration scrubs existing page paths and titles to the safe
allowlist, adds idempotency keys, and installs transactional identity
registration and withdrawal handling. Review both migration files before
applying them. Do not grant anonymous table access or disable RLS. Configure these server-side environment variables for collection:

- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role/secret key. Never prefix
  this variable with `NEXT_PUBLIC_` or expose its value to the browser.
- `VISITOR_ANALYTICS_COOKIE_SECRET`: independent cryptographically random
  secret of at least 32 bytes. Rotating it invalidates existing analytics
  cookies; returning browsers will receive a new visitor identity.
- `VISITOR_ANALYTICS_RETENTION_DAYS`: optional integer from 30 to 730;
  defaults to 180.

`SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) and the existing public anon key
settings are also used by the application. If the service-role key or signing
secret is missing/invalid, identity initialization and ingestion fail closed
with HTTP 503, and the public site remains usable.

The Google OAuth provider must permit the `/visitor/link` callback destination
and allow the desired sign-in/signup behavior. The account-link page does not
create a public sign-in requirement; an unauthenticated visitor is free to
leave without linking.
