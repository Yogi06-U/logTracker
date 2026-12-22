# REST API

The local API base URL is `http://localhost:5000/api`. Send JSON bodies with `Content-Type: application/json`. Admin requests use the `logtrack_session` cookie. Admin POST, PATCH and DELETE requests, including login and logout, require an `Origin` header equal to the configured `CLIENT_ORIGIN`. The browser sends it on mutations. Set it explicitly in Postman or curl.

| Method | Path                               | Auth            | Input and result                                                                                               |
| ------ | ---------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`                          | Public          | Server and database status. Returns 503 when MongoDB is unavailable.                                           |
| POST   | `/auth/login`                      | Trusted origin  | `{"password":"…"}`. Sets session cookie and returns `authenticated: true`.                                     |
| GET    | `/auth/session`                    | Admin           | Returns `authenticated: true` for a valid session.                                                             |
| POST   | `/auth/logout`                     | Trusted origin  | Clears the cookie and returns `authenticated: false`.                                                          |
| POST   | `/applications`                    | Admin           | `{"name":"auth-service","description":"optional"}`. Returns `application` and one-time `apiKey` with 201.      |
| GET    | `/applications`                    | Admin           | Application summaries with `logCount`.                                                                         |
| GET    | `/applications/:id`                | Admin           | One application summary.                                                                                       |
| PATCH  | `/applications/:id`                | Admin           | At least one of `name` and `description`. An empty description clears it.                                      |
| PATCH  | `/applications/:id/status`         | Admin           | `{"isActive":false}` or `true`. Returns updated application.                                                   |
| POST   | `/applications/:id/regenerate-key` | Admin           | Returns new `apiKey`. The previous key stops authenticating.                                                   |
| DELETE | `/applications/:id`                | Admin           | Requires deactivation. Returns deleted `id`. Logs remain until expiry.                                         |
| POST   | `/logs`                            | Application key | `x-api-key` header and level, message, optional metadata. Returns ID, severity, and server timestamp with 201. |
| GET    | `/logs`                            | Admin           | Log results and pagination. Filters below.                                                                     |
| GET    | `/logs/:id`                        | Admin           | One stored log and its metadata.                                                                               |
| GET    | `/stats/overview`                  | Admin           | Log total, app counts, severity counts, error rate, and recent errors.                                         |
| GET    | `/stats/timeline`                  | Admin           | UTC `{timestamp,count}` buckets in order, including empty buckets.                                             |
| GET    | `/stats/applications`              | Admin           | Up to ten `{applicationId,name,count}` entries ordered by volume.                                              |

Application names are trimmed, unique, case-sensitive, and limited to 80 characters. Descriptions are limited to 500 characters. IDs are 24 hexadecimal characters. Levels are DEBUG, INFO, WARN, and ERROR. Messages must contain 1–2,000 characters after trimming. Metadata must be a JSON object with up to 8 KiB of serialized data, 250 nodes, and five nesting levels. Property names have a 100-character limit and exclude dots, leading dollar signs, and prototype-related names. Ingestion rejects additional fields, including client-supplied IDs and timestamps. The JSON body limit is 16 KiB.

## Log query parameters

| Parameter       | Format                                                      |
| --------------- | ----------------------------------------------------------- |
| `applicationId` | Application ObjectId, including a historical application ID |
| `level`         | DEBUG, INFO, WARN, ERROR                                    |
| `search`        | Literal case-insensitive substring, maximum 200 characters  |
| `startDate`     | Inclusive ISO timestamp with UTC suffix or timezone offset  |
| `endDate`       | Inclusive ISO timestamp, at or after start                  |
| `sort`          | `asc` or `desc`, default `desc`. ObjectId breaks ties.      |
| `page`          | Integer from 1 to 1,000,000, default 1                      |
| `limit`         | Integer from 1 to 100, default 20                           |

Statistics routes accept `range=24h|7d|30d`, default `24h`. The range affects log metrics. Application totals reflect current state. Query routes reject unknown and repeated parameters.

## Examples

```bash
curl -c cookies.txt http://localhost:5000/api/auth/login \
  -H 'Origin: http://localhost:5173' \
  -H 'Content-Type: application/json' \
  -d '{"password":"YOUR_ADMIN_PASSWORD"}'

curl -b cookies.txt 'http://localhost:5000/api/logs?level=ERROR&page=1&limit=20'
```

Use a temporary private cookie file for this session and remove it after logout.

```json
{
  "success": true,
  "message": "Log recorded successfully",
  "data": {
    "id": "675000000000000000000001",
    "level": "ERROR",
    "timestamp": "2026-12-22T10:00:00.000Z"
  }
}
```

```json
{
  "success": true,
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "message", "message": "Message is required" }]
}
```

| Status | Meaning                                                           |
| ------ | ----------------------------------------------------------------- |
| 200    | Successful read, update, deletion, or auth request                |
| 201    | Application or log created                                        |
| 400    | Invalid fields, query, or JSON                                    |
| 401    | Invalid admin session, password, or application key               |
| 403    | Disallowed admin origin or inactive application                   |
| 404    | Missing endpoint or resource                                      |
| 409    | Duplicate name or application must be deactivated before deletion |
| 413    | Body exceeds the byte limit                                       |
| 415    | Unsupported ingestion media type, charset, or content encoding    |
| 429    | Rate limit exceeded                                               |
| 500    | Unexpected server error                                           |
| 503    | Database unavailable                                              |

The login limit is ten requests per IP per 15 minutes. The ingestion limit is 300 requests per IP per minute.
