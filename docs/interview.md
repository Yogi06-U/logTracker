# Interview walkthrough

I built LogTrack because investigating a failure is slower when logs are spread across services and machines. LogTrack collects the events centrally and lets a developer search and monitor them from one screen.

The React client calls Express through a typed Axios layer. Express applies middleware and validates the request before calling services. Mongoose models define data and indexes. TypeScript checks contracts while writing code, and Zod validates actual values as they enter the API.

Ingestion uses the service key to identify the application. The API hashes the key, checks that the application is active, validates the event, and assigns its own timestamp. A read of the database reveals hashes rather than reusable credentials. Admins authenticate separately through a short-lived HTTP-only cookie. Exact-origin validation protects admin writes.

Compound indexes let MongoDB find records by application or severity in timestamp order. The TTL index tells MongoDB to delete logs older than 30 days in the background. Aggregations group records by level, application, and time bucket. The service fills empty buckets and calculates error rate from the severity counts.

I verified the API with Jest and Supertest against an isolated MongoDB instance. Coverage includes auth, key rotation, validation, filtering, aggregation, persistence, and the actual TTL configuration. I would add cursor pagination for deeper searches and shared rate limits for a multi-instance deployment.
