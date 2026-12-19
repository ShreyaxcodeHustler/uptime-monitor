# MERN uptime monitor — design plan (revised)

## Context

A plan for a MERN uptime-monitoring service; the checkout `uptime-monitor/` is empty, nothing built yet. Scope: the Mongoose models, the allowed state transitions, the API endpoints, and the questions worth settling first. Implementation is deferred until the plan is approved.

Requested behaviour:
- Services have a URL, an interval, and a failure threshold N.
- A background worker pings each service on its interval.
- After N consecutive failures it opens an incident; on recovery it resolves it.
- Incidents move open → acknowledged → resolved and keep a timeline and notes.

## Resolved decisions (all provided by the user)

1. `intervalSec` (seconds, minimum 5) replaces interval; `timeoutMs` is added to Service.
2. The worker runs in the same Node process, started from `server.js`.
3. Timeline and Notes are embedded in Incident (no separate TimelineEvent/Note models).
4. On recovery, resolve any open or acknowledged incident.
5. A new incident is opened only if failures ≥ N and no open/acknowledged incident exists for that service; enforced with a partial unique index on the Incident collection on the `service` field, `partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } }`, declared schema-level as `incidentSchema.index({ service: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } } })`.
6. Service gains `lastCheckedAt` and `lastStatus`.
7. `PingResult` is renamed `CheckResult`; CheckResult gets a TTL index (30 days).
8. Add `GET /api/stats/overview` for uptime %, MTTA and MTTR.
9. Add demo endpoints: `GET /api/demo/flaky` and `POST /api/demo/flaky/toggle`.
10. Services are soft-deleted (`isActive: false`), data retained.
11. Manual resolve is allowed; the worker opens a new incident if the service is still failing.

Answers to the original questions:
- Worker architecture: in-process (same Node process, started from server.js).
- Timeline vs notes: embedded in Incident.
- Delete semantics: soft delete.
- Failure definition: non-2xx/3xx response, timeout, or network error.
- Notifications: none.
- Authentication: none.
- Webhooks: none.
- Interval precision: seconds.
- Multi-tenant: single user (no userId on models).
- Open questions settled: TTL 30 days for CheckResult; `timeoutMs` default 5000; uptime % = successful checks ÷ total checks over 24 hours per service; timeline/note `actor` is `"system"` or `"user"`.

## Approach

### 1. Mongoose models

**Service**
- `url` (String, required, unique) — monitored endpoint.
- `intervalSec` (Number, required, min 5).
- `failureThreshold` (Number, required) — N consecutive failures before an incident opens.
- `timeoutMs` (Number, required, default 5000).
- `consecutiveFailures` (Number, default 0) — running count, reset on success.
- `isActive` (Boolean, default true) — soft delete is `isActive: false`; worker stops pinging inactive services.
- `lastCheckedAt` (Date, nullable) and `lastStatus` (String, nullable) — last check outcome per service.
- `createdAt`, `updatedAt` timestamps.

**Incident**
- `service` (ObjectId → Service, required, indexed).
- `status` (String enum: `open | acknowledged | resolved`, default `open`).
- `openedAt` (Date, default now).
- `acknowledgedAt` (Date, nullable), `resolvedAt` (Date, nullable).
- `failureCount` (Number) — failures observed when opened.
- `timeline` (embedded array of subdocuments: `{ at: Date, type: String, actor?: String, message?: String, meta?: Mixed }`), actor `"system"` or `"user"`.
- `notes` (embedded array of subdocuments: `{ body: String, author?: String, createdAt: Date }`), author `"system"` or `"user"`.
- Schema-level index: `incidentSchema.index({ service: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } } })` — at most one open or acknowledged incident per service.

**CheckResult** (renamed from PingResult; append-only check log)
- `service` (ObjectId → Service, required, indexed).
- `at` (Date, default now).
- `ok` (Boolean).
- `statusCode` (Number, nullable).
- `latencyMs` (Number, nullable).
- `error` (String, nullable — set when the check failed).
- TTL index on `at` (30 days).

### 2. Allowed state transitions

Service: `isActive` may be toggled any time (soft delete via `isActive: false`).

Incident (strict, enforced in a transition guard / pre-save validation):
- `open → acknowledged` (sets `acknowledgedAt`).
- `open → resolved` (manual resolve allowed; sets `resolvedAt`).
- `acknowledged → resolved` (sets `resolvedAt`).
- `resolved → open` is NOT allowed — a new incident must be created instead, if needed.
- Any other transition is rejected.

Worker-driven semantics:
- A successful ping resets `consecutiveFailures` to 0, updates `lastCheckedAt`/`lastStatus`, and resolves any `open` or `acknowledged` incident for that service (decision 4).
- A failed ping increments `consecutiveFailures`, updates `lastCheckedAt`/`lastStatus`; when `consecutiveFailures >= N` and no `open`/`acknowledged` incident exists for the service, a new incident opens (status `open`, `failureCount = consecutiveFailures`). The partial unique index on the Incident collection (`service`, unique, `partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } }`) enforces at most one open/acknowledged incident per service.
- Manual resolve (via API) is allowed; if the service is still failing, the worker opens a new incident (resolved → open is not allowed).
- When an incident resolves (worker-driven recovery or manual resolve), a timeline entry is recorded with actor `"system"`.

### 3. API endpoints (Express)

| Method | Path | Purpose |
|--------|------|---------|
| POST | /api/services | Create a service (url, intervalSec ≥ 5, failureThreshold, timeoutMs) |
| GET | /api/services | List services |
| GET | /api/services/:id | Get one service |
| PATCH | /api/services/:id | Update intervalSec/failureThreshold/timeoutMs/isActive |
| DELETE | /api/services/:id | Soft delete (isActive = false) |
| POST | /api/services/:id/ping | Manual on-demand check |
| GET | /api/services/:id/checks | CheckResult history for a service |
| GET | /api/incidents | List incidents (filter by status, service) |
| GET | /api/incidents/:id | Get one incident |
| POST | /api/incidents/:id/acknowledge | Transition open → acknowledged |
| POST | /api/incidents/:id/resolve | Transition to resolved (manual resolve) |
| POST | /api/incidents/:id/timeline | Add a timeline event |
| POST | /api/incidents/:id/notes | Add a note |
| GET | /api/stats/overview | Uptime %, MTTA, MTTR |
| GET | /api/demo/flaky | Dummy target returning 200 when healthy and 500 when broken, based on an in-memory switch |
| POST | /api/demo/flaky/toggle | Flip the in-memory switch between healthy and broken |
| GET | /api/health | Liveness |

The demo service is registered like any other service (seed script seeds it; `GET /api/demo/flaky` is the dummy target the seeded service pings). It does not alternate on its own: `POST /api/demo/flaky/toggle` flips the in-memory switch between healthy (200) and broken (500). Because the demo target is `localhost`/private address, the service needs an exemption from private-address URL validation.

Stats: uptime % = successful checks ÷ total checks over the last 24 hours per service; MTTA = mean time from open to acknowledged; MTTR = mean time from open to resolved.

### 4. Remaining questions

All original questions are now settled or answered above. The remaining details are implementation-level and deferred.

## Risks

- No existing code, tests, or CI in the empty checkout — verification will be manual (start the server, hit endpoints, inspect MongoDB) until a test runner is added.
- In-process worker: if the API process is stopped, pings stop; acceptable by design.
- Embedded timeline/notes grow the Incident document; unbounded arrays can hit MongoDB's 16 MB doc limit if a service flails for months.
- The partial unique index must be declared schema-level on the Incident schema (`incidentSchema.index({ service: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } } })`), not via `syncIndexes({ Service: ... })`, so at most one open/acknowledged incident per service is guaranteed at the collection level.
- The demo service needs an exemption from private-address URL validation (`localhost` target); without it the seeded demo service cannot be created.
- Stats window (24 h) is fixed by decision; aggregate vs per-service is per-service by decision.

## Verification

No test runner or build step exists yet in the empty checkout. After the plan is approved and models/endpoints are written, verify by hand:
- `npm install` (Express + Mongoose) and `node server.js` start without error; the in-process worker starts with it.
- POST `/api/services` creates a document; GET `/api/services` lists it.
- Incident transitions obey the guard: open → acknowledged → resolved works; resolved → open is rejected.
- Worker ping loop increments `consecutiveFailures` and opens an incident after N failures (use a short intervalSec and low N to test quickly); a second incident cannot be opened while one is open/acknowledged (index error expected if attempted directly).
- Soft delete: DELETE /api/services/:id sets isActive false; the worker stops pinging it.
- Demo: POST /api/demo/flaky/toggle flips the dummy target; the seeded service's checks flip accordingly; uptime % moves.

The only command the project currently has to run is none. Verification commands: none to pass; `npm test` can be added later.

## Tasks (one phase)

1. Write the revised design document into the repo (this plan becomes the design doc in the checkout) with models, transitions, endpoints, resolved decisions, and remaining questions.
2. Get user sign-off on the design and the remaining questions.
3. (Deferred to a later plan) Implement models, transition guard, in-process worker, routes, stats, demo endpoints, and tests.