# Architecture

LogTrack runs as one Express API backed by MongoDB, with a React dashboard. Vite serves the client in development. Express serves the built client in production.

## Request lifecycle

1. Express applies Helmet, CORS for the configured origin, and API cache controls.
2. Dashboard routes validate a signed admin cookie. Admin mutations require the exact configured origin. Ingestion rate-limits requests and resolves the application from its key.
3. Route handlers parse bounded bodies, route IDs, and query parameters with Zod. They serve as thin HTTP controllers.
4. Services implement application changes, log writes, indexed lookups, and aggregation. Mongoose defines schema constraints and indexes.
5. Routes send typed responses. The central error handler maps validation, duplicate key, and database errors to HTTP statuses.

## Authentication

At startup the dashboard checks `/api/auth/session`. Login compares fixed-size password digests and issues an HS256 JWT with `jsonwebtoken`, scoped to the admin subject, expected issuer, and dashboard audience. The cookie is HTTP-only, scoped to `/api`, and Secure for HTTPS origins. The Compose setup enables HTTP for its loopback origin explicitly. SameSite Strict and exact-origin validation protect cookie-authenticated mutations, including login and logout. Logout clears the local cookie. Rotating the signing secret invalidates all sessions.

Ingestion uses individual service keys. The API hashes the full key, finds its owner using the unique index, checks activation, and validates the body. The application ID and name come from the key lookup. The server sets the timestamp. Rotation replaces the hash in one write. Requests authenticating after rotation or deactivation see the new state. An already-authenticated request can finish.

## Storage, indexing, and retention

Each application holds its name, description, hash, status, and timestamps. Each log holds an ObjectId reference, name snapshot, level, message, optional JSON metadata, and timestamp. Unique indexes prevent duplicate names and hashes. Normal responses omit hashes.

The `(applicationId, timestamp, _id)` and `(level, timestamp, _id)` indexes support filtered scans and chronological ordering. `(timestamp, _id)` supports unfiltered chronological queries. The ID breaks timestamp ties. A separate single-field TTL index expires records after 2,592,000 seconds. The MongoDB monitor runs asynchronously, so counts represent documents still present.

Permanent deletion requires an inactive app. It removes the application and its credential. Historical logs remain queryable through their stored ObjectId and name snapshot until TTL expiry. This supports standalone MongoDB without a multi-collection delete. Renaming changes the current application name, while historical events retain their original labels.

Message search escapes regex metacharacters and runs a bounded literal case-insensitive substring query. Substring searches typically scan all candidate records. Filter by service, level, or timestamp to reduce the scan. Offset pagination is suitable for shallow pages. Separate count and result queries can observe slightly different instants during ingestion or TTL cleanup.

## Analytics

Pipelines match the rolling time window before grouping by severity, UTC bucket, or application. The overview computes error rate as `ERROR / total × 100`, rounded to two decimals, and returns zero for an empty interval. Top applications prefer current names and fall back to the newest stored name snapshot.

MongoDB uses `$dateTrunc` for UTC hour or day boundaries. The service emits chronological points and fills buckets without logs with zero. Rolling windows can include partial first and last buckets. MongoDB stores timestamps as instants, and the UI uses UTC for display and date input.
