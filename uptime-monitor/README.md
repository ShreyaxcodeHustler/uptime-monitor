# Uptime Monitor

A small full-stack MERN app that watches web endpoints, opens an **incident** when a service fails several checks in a row, and resolves it automatically when the service recovers. Built as a technical task for an SDE intern application.

**Problem it solves:** small teams find out a site is down from users, not from tooling. This app pings registered URLs on a schedule, avoids alert noise by requiring N consecutive failures, and keeps an incident history with a timeline.


## Features

- Register a service (name, URL, check interval, failure threshold, timeout).
- Background worker checks every active service when it is due, and records each result (status code, latency, error).
- Incident lifecycle: `open -> acknowledged -> resolved` (or `open -> resolved` automatically on recovery). `resolved` is terminal.
- Duplicate-incident protection: a partial unique index on Incident guarantees at most one open/acknowledged incident per service, even if two checks race.
- URL validation against SSRF: only `http`/`https`, no credentials in the URL, and no loopback/private/link-local addresses (hostnames are resolved and every address checked).
- Soft delete for services, so history is kept.
- Check history expires automatically (TTL index, 30 days).
- React dashboard: service cards, incident list with status filter, add-service form with server validation errors, acknowledge/resolve actions, and a Break/Fix toggle for the built-in demo endpoint. Loading, error and empty states are handled on each panel.

## Tech stack

MongoDB (Atlas) + Mongoose, Express.js, React (Vite), Node.js (20+), Zod for request validation, Jest for tests 

## Architecture

```mermaid
flowchart LR
  UI[React dashboard] -->|/api via Vite proxy| API[Express API]
  API --> SVC[Services layer: incidentService, transitions]
  API --> DB[(MongoDB)]
  W[Pinger worker, 1s tick] --> SVC
  W -->|HTTP GET, timeout| T[Monitored URLs]
  SVC --> DB
```

- `server/src/routes`, `controllers`: thin HTTP layer.
- `server/src/validators`, `utils/urlGuard.js`: input validation and the SSRF guard.
- `server/src/services`: business logic (incident transitions, stats), kept out of controllers.
- `server/src/workers/pinger.js`: scheduler and checks. Runs inside the API process.
- `server/src/models`: `Service`, `CheckResult` (TTL), `Incident` (embedded timeline and notes).

### Incident state machine

```mermaid
stateDiagram-v2
  [*] --> open: failures >= threshold and no active incident
  open --> acknowledged: user acknowledges
  open --> resolved: recovery or manual resolve
  acknowledged --> resolved: recovery or manual resolve
  resolved --> [*]
```

### Worker logic

1. Every second, find active services whose `lastCheckedAt + intervalSec` has passed.
2. Check each with `fetch`, an `AbortController` timeout and `redirect: 'manual'`. A check fails on a timeout, a network error, or a status outside 200-399.
3. Save a `CheckResult`. On failure increment `consecutiveFailures`; when it reaches the threshold and no open/acknowledged incident exists, open one. On success reset the counter and resolve any active incident.
4. An in-flight guard (keyed by service id string) stops a slow check from overlapping the next one.

## Setup

Requirements: Node 20+, a MongoDB database (Atlas free tier works; the partial index needs MongoDB 6.0+).

```bash
git clone [[FILL: repo url]]
cd uptime-monitor

# backend
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
# edit .env: set MONGODB_URI (and PORT, default 5000)
npm run seed                # creates the demo "flaky" service
npm run dev                 # API on http://localhost:5000

# frontend (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

### Environment variables (`server/.env`)

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string, including the database name |
| `PORT` | API port, default 5000 |

## Running the demo

1. Open the dashboard. The seeded demo service checks every 5 s with a threshold of 2.
2. Press **Break / Fix demo service**. After about 10-15 s the card turns red and an incident opens.
3. Acknowledge it, then press the toggle again. The next successful check resolves the incident automatically.
4. Try to add `http://localhost:27017` or `file:///etc/passwd`. The API rejects them.

## API

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | API and DB status |
| GET / POST | `/api/services` | List / create service |
| GET / PATCH / DELETE | `/api/services/:id` | Read / update / soft delete |
| POST | `/api/services/:id/ping` | Run a check now |
| GET | `/api/services/:id/checks?limit=` | Recent check results |
| GET | `/api/incidents?status=` | List incidents |
| GET | `/api/incidents/:id` | Incident with timeline |
| POST | `/api/incidents/:id/acknowledge` | [[FILL: verify method]] |
| POST | `/api/incidents/:id/resolve` | Manual resolve |
| GET | `/api/stats/overview` | [[FILL: keep only if implemented]] |
| GET / POST | `/api/demo/flaky`, `/api/demo/flaky/toggle` | Dummy target returning 200 or 500, and the switch |

Errors use one JSON shape: `{ "error": { "code", "message", "details?" } }`.

## Testing

[[FILL: what you actually ran. Example: `cd server && npm test` runs N tests covering ... If tests are minimal, say so and list what was verified manually.]]

Manual verification that was performed is recorded with real outputs in [DEVLOG.md](./DEVLOG.md): the incident open/resolve cycle with exactly one incident while broken, slow-endpoint timeout, soft delete, and URL validation attempts.

## Screenshots

![Dashboard](docs/screenshots/dashboard.png)
![URL validation error](docs/screenshots/validation-error.png)
![Incidents](docs/screenshots/incidents.png)


## AI development experience (Code0)

I used the Code0 VS Code extension (OpenRouter free model, Normal mode so every diff is reviewed before it is applied) for the backend tasks below. I committed Code0's output untouched before editing it, so the git history shows exactly what I changed. A separate general-purpose AI chat assistant (Claude) helped me plan the project, review Code0's output and write the frontend and these docs; the frontend was **not** written with Code0. Full prompts, findings and diffs are in [DEVLOG.md](./DEVLOG.md).

| # | Task with Code0 | What I verified | Outcome |
|---|---|---|---|
| 1 | Design plan (data model, state machine, API) in Planned mode | Compared against my own design; checked each requested fix in the text | Plan had a misplaced unique index, a self-alternating demo endpoint and an illegal `resolved -> open` path. Needed two revision rounds. Approved plan is `PLAN.md`. |
| 2 | Pinger worker | Ran it, read it, ran slow and stalled endpoints, demo toggle, soft delete | Draft did not load (duplicate declaration), never saved results and used stale service snapshots. Rewritten; live tests pass. |
| 3 | `POST /api/services` endpoint | Posted `file://`, localhost, metadata IP, loopback IPv6, decimal IP | Draft accepted every URL (SSRF) and dropped a required import. Added a URL guard; Code0's own validator rewrite was rejected because it threw on every input. |
| 4 | Missing import found in Code0's output | Reproduced the crash on manual ping, restored the line | Separate fix commit. 

## Known limitations

- No authentication; single-user. Anyone who can reach the API can add or delete services.
- No cap on the number of services.
- The worker runs inside the API process. It would need separating and a job lock to scale to multiple instances.
- The URL check happens when a service is created. A hostname could later resolve to a private address (DNS rebinding); a production version would re-check at ping time.
- No alert notifications (email/Slack/webhooks). The dashboard polls every 5 s rather than using push.
- Check timing has up to 1 s of jitter because the scheduler ticks once per second.
- 
- Not deployed. Free hosts sleep when idle, which would stop the background worker, so the demo runs locally.

## Future work

deploys, per-service uptime history charts, notification channels, authentication and per-user services, and a separate worker process.