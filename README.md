# LogTrack

Centralized application logging and monitoring made simple.

LogTrack gives small teams a single place to inspect events from services running on different hosts. Registered services submit structured events over HTTP. An administrator can investigate failures, inspect metadata, and monitor log volume from a React dashboard.

## Features

- Register and manage applications with one-time ingestion keys and key rotation.
- Collect DEBUG, INFO, WARN, and ERROR events with server-assigned timestamps.
- Search messages, combine filters, sort and paginate, and inspect JSON metadata.
- View volume, severity distribution, error rate, top applications, and recent errors.
- Expire logs automatically after 30 days using MongoDB TTL.

## Architecture

```mermaid
flowchart TD
    Apps[External applications] --> Ingest[Log ingestion REST API]
    Ingest --> Keys[API key authentication]
    Keys --> Validation[Zod request validation]
    Validation --> Service[Log processing service]
    Service --> Mongo[(MongoDB)]
    Mongo --> Query[Query and analytics APIs]
    Query --> React[React dashboard]
    React --> Session[Admin cookie session]
    Session --> Query
```

Express applies security middleware, parses requests using Zod, and delegates to services. Services use Mongoose models or aggregations and serialize records into the shared TypeScript contracts. Express sends errors through a central handler.

| Area                   | Technology                                                        |
| ---------------------- | ----------------------------------------------------------------- |
| API                    | Node.js, Express, TypeScript, Zod, Helmet, express-rate-limit     |
| Database               | MongoDB and Mongoose                                              |
| Admin authentication   | Signed JWT in an HTTP-only cookie                                 |
| Service authentication | Per-application API keys generated with Node.js Crypto            |
| Dashboard              | React, Vite, React Router, Tailwind CSS, Axios, Recharts, Lucide  |
| Verification           | Jest, Supertest, MongoDB Memory Server, ESLint, Prettier, Postman |

```text
client/src/    React pages, components, API client
server/src/    Express routes, middleware, validation, services, models
server/tests/  HTTP integration tests and database checks
server/scripts/generateLogs.ts
shared/        TypeScript API contracts
docs/          Architecture, API, testing, Code0 and interview notes
postman/       Importable REST collection
screenshots/   Running application with sample data
```

### Database design

Applications store a unique name, optional description, activation status, key hash, and creation and update times. Logs store an application ObjectId, the application name at ingestion, severity, message, optional metadata, and timestamp.

| Collection   | Index                            | Purpose                                                            |
| ------------ | -------------------------------- | ------------------------------------------------------------------ |
| Applications | Unique name                      | Prevents duplicate registrations, including concurrent requests    |
| Applications | Unique key hash                  | Finds the application during ingestion and enforces key uniqueness |
| Logs         | Application, timestamp, ID       | Supports application-based queries and stable ordering             |
| Logs         | Severity, timestamp, ID          | Supports severity-based queries and recent errors                  |
| Logs         | Timestamp, ID                    | Supports unfiltered chronological browsing and tie-breaking        |
| Logs         | Timestamp TTL, 2,592,000 seconds | Deletes expired logs asynchronously                                |

Permanent deletion requires an inactive application. Historical logs retain the recorded application ID and name until expiry. MongoDB runs the TTL monitor asynchronously. See [architecture](docs/architecture.md).

## Run with Docker Compose

With Docker and Docker Compose installed, run from the repository root:

```bash
docker compose up --build -d --wait
docker compose exec -T app cat /var/lib/logtrack/admin-password
```

Open **http://localhost:8080** and sign in with the printed password. Compose builds and serves the dashboard and API on the same port and starts MongoDB on its private network. The app generates a password and session signing secret on its first start. Named Docker volumes retain both credentials and MongoDB data across container restarts and ordinary `docker compose down`.

Use `docker compose logs -f app` to view application logs. To choose a different port, set `LOGTRACK_PORT` in a root `.env` file or run `LOGTRACK_PORT=8090 docker compose up --build -d --wait` and open **http://localhost:8090**. For the bundled Postman collection, set `baseUrl` to `http://localhost:8080/api` and `clientOrigin` to `http://localhost:8080`, adjusting the port if needed.

## Local development without Docker

Install Node.js 22.12 or newer, npm, Git, and MongoDB 6.0 or newer. Run a local MongoDB instance or create an Atlas database. Grant the database user permissions to read, write, and create indexes.

```bash
npm install
cp server/.env.example server/.env
cp client/.env.example client/.env
node -e 'console.log(require("node:crypto").randomBytes(48).toString("hex"))'
```

Set a unique `ADMIN_PASSWORD` and put the generated value in `SESSION_SECRET` in `server/.env`. Set `MONGODB_URI` for your local or Atlas database. Vite proxies `/api` to port 5000. If you change the API port, update `client/vite.config.ts` or set a direct `VITE_API_BASE_URL`.

```bash
npm run dev
curl http://localhost:5000/api/health
```

Open **http://localhost:5173**, enter the admin password, and register an application. Copy its key from the one-time dialog.

| Variable            | Purpose                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| `PORT`              | HTTP port, default 5000                                                 |
| `NODE_ENV`          | `development`, `test`, or `production`                                  |
| `MONGODB_URI`       | MongoDB connection URI                                                  |
| `CLIENT_ORIGIN`     | Exact frontend origin, default local example is `http://localhost:5173` |
| `ADMIN_PASSWORD`    | Single admin password, minimum 12 characters                            |
| `SESSION_SECRET`    | Session signing secret, minimum 32 characters                           |
| `TRUST_PROXY_HOPS`  | Optional count of trusted reverse proxies, default 0                    |
| `VITE_API_BASE_URL` | Client API base path or URL, default `/api`                             |

## Send logs

With Compose, use the published port (8080 by default) in the API URL and set the same port in `LOGTRACK_API_URL` if you run the sample generator from the host. Admin requests use a session cookie. Services authenticate with `x-api-key`. Admin mutations also require an `Origin` matching `CLIENT_ORIGIN`. The [API reference](docs/api.md) lists every endpoint and includes login examples. Import the [Postman collection](postman/LogTrack.postman_collection.json) to try the requests interactively.

```bash
curl -X POST http://localhost:5000/api/logs \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_APPLICATION_API_KEY" \
  -d '{
    "level": "ERROR",
    "message": "Database connection failed",
    "metadata": {"statusCode": 500}
  }'
```

### Generate sample data

Register `auth-service`, `user-service`, and `payment-service` and copy their keys into your shell environment or ignored `server/.env` file. Set at least one key.

```dotenv
AUTH_SERVICE_API_KEY=your-auth-service-key
USER_SERVICE_API_KEY=your-user-service-key
PAYMENT_SERVICE_API_KEY=your-payment-service-key
```

```bash
npm run generate:logs -- --count 24
npm run generate:logs -- --continuous --interval 1000
```

The interval is in milliseconds and defaults to 300. Press Ctrl+C to stop continuous mode. Use `LOGTRACK_API_URL` to override the default `http://localhost:5000/api/logs`. The generator submits over HTTP and prints success and failure totals.

## Verification and deployment

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

The two Jest suites passed all 53 tests. See [testing results and manual checklist](docs/testing.md) for details and isolated MongoDB options.

For a same-origin deployment, build both workspaces, set `NODE_ENV=production` and `CLIENT_ORIGIN` to the public HTTPS origin, then run `npm start`. Express serves the built client and `/api`. Keep the client API base at `/api`. Terminate TLS at your reverse proxy. Set `TRUST_PROXY_HOPS` only when the deployment controls the proxy chain and prevents direct access to Node.

### Security and limits

- Service keys use 32 random bytes, are hashed with SHA-256, and are shown once on creation or rotation.
- Admin cookies expire after 30 minutes and use HttpOnly and SameSite Strict. HTTPS origins also use Secure cookies. The Compose setup binds to the host loopback interface and explicitly enables HTTP for its loopback origin. Logout clears the cookie. A copied session remains valid until expiry or a signing-secret change.
- Login and ingestion limits are per IP and per API process. Shared limits would help a deployment with multiple instances.
- Literal case-insensitive substring search can scan candidate records. Narrow searches with an application, severity, or time filter. Deep offset pagination can be slow.
- Dashboard charts use rolling UTC windows, while application counts reflect current state. Dates are displayed and entered in UTC.
- Future improvements include cursor pagination, shared rate limiting, and request tracing.

## Demonstration and submission

See the [dashboard](screenshots/dashboard.png), [log explorer](screenshots/log-explorer.png), [applications](screenshots/applications.png), and [mobile dashboard](screenshots/mobile.png) screenshots. The [interview walkthrough](docs/interview.md) describes design and testing decisions.

Codex assisted with implementation and verification. All five [Code0 activity records](docs/code0-experience.md) are pending personal completion.

To publish, create an empty GitHub repository named `logtrack-mern`, review `git status` and `git log --oneline`, then run:

```bash
git remote add origin https://github.com/YOUR_USERNAME/logtrack-mern.git
git push -u origin HEAD:main
```

Complete the Code0 activities and record any changes in follow-up commits before submission.
