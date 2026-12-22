# Testing

On 22 December 2026, the following checks were run in this workspace.

- TypeScript checks passed for client and server.
- ESLint passed.
- Jest and Supertest passed 53 tests across two suites with MongoDB 8.2.1 supplied by the local system binary.
- Client and server production builds passed.
- Production dependency audit reported zero vulnerabilities. The full audit reported 18 moderate advisories in the Jest development dependency tree.
- A Chromium walkthrough at 1440px and 390px passed login, empty states, application creation, key copying and rotation, ingestion, search, filtering, pagination, metadata, analytics, activation, session expiry, logout, and network error recovery.
- The sample generator submitted 36 events successfully. Screenshots were captured from the running application using those events.

Run the checks with:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Tests use MongoDB Memory Server with a randomly named isolated database and drop only that database. The package may download a MongoDB binary on first use. To use an installed binary instead:

```bash
MONGOMS_SYSTEM_BINARY="$(command -v mongod)" MONGOMS_VERSION=8.2.1 npm test
```

Alternatively, provide a dedicated MongoDB server through `TEST_MONGODB_URI`. The suite overrides the database name with a random test name and drops it after the run. The user must have permission to create and drop that database. Jest uses Node's experimental VM modules flag because the MongoDB driver dynamically imports its runtime adapter.

The tests verify TTL index settings rather than waiting for expiration. The desktop and mobile walkthrough was performed with Chromium. Other browsers and deployed TLS proxy configurations were not exercised.

## Manual checklist

- [ ] Sign in with valid and invalid credentials.
- [ ] Register applications and store their one-time keys.
- [ ] Submit logs and inspect filtering, sorting, metadata and charts.
- [ ] Rotate a key and verify the old key fails.
- [ ] Deactivate and reactivate an application.
- [ ] Confirm deletion of an inactive application and inspect historical logs.
- [ ] Check empty, network error, and expired-session states.
- [ ] Check the layout on desktop and mobile widths.
