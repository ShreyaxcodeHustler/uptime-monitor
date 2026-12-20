# DEVLOG: AI-assisted development with Code0

Each entry was written from what actually happened. Code0 output was committed as-is first (`Code0 draft` commits), so `git log -p` shows my changes separately.

Setup used: Code0 VS Code extension, provider OpenRouter, free model (Auto), Normal mode (every diff reviewed before applying). The free tier has a daily request limit, so prompts were kept specific.

Tooling disclosure: I also used a separate AI chat assistant (Claude) to plan the project, review Code0's output and write the React frontend and docs. Where it found something rather than me or Code0, the entry says so.

---

## Activity 1: Design plan (Planned mode, empty repo)

- **Task / prompt:** Propose the data model, incident state machine and API for an uptime monitor. Plan a MERN uptime monitor. Services have a URL, interval, and failure threshold N. A background worker pings them. After N consecutive failures it opens an incident; on recovery it resolves it. Incidents move open → acknowledged → resolved and keep a timeline and notes. Propose the Mongoose models, the allowed state transitions, the API endpoints, and the questions worth settling first.
- **What Code0 produced:** A design plan with models, endpoints and decisions.
- **What I verified:** Compared it with my own design notes, then checked each requested fix in the revised text rather than trusting the summary.
- **What I changed / rejected:**
  - The unique index that prevents duplicate incidents was placed on `Service`. It belongs on `Incident`, on `service`, with `partialFilterExpression: { status: { $in: ['open','acknowledged'] } }`. Part of this came from my own ambiguous prompt. The fix needed a second, explicit instruction.
  - The demo endpoint was described as alternating on its own. Changed to a manual toggle.
  - The worker "reopened" incidents, which contradicts `resolved` being terminal. Changed to "opens a new incident".
  - First-person phrasing leaked into the design document; removed. Already-answered open questions were still listed; settled them (TTL 30 days, default timeout 5000 ms, uptime % = successful checks / total checks over 24 h).
  - Added `lastCheckedAt` / `lastStatus` to `Service` (the worker needs them to find due services).
- **Outcome:** Approved plan committed as `PLAN.md`. I confirmed the indexes exist in Atlas (`incidents.service_1` unique and partial, `checkresults.at_1` TTL 2592000 s, `services.url_1` unique).

---

## Activity 2: Pinger worker

- **Task / prompt:** "Implement pingService(service), startWorker() and stopWorker() in server/src/workers/pinger.js, following the contract in the comment at the top of that file. Use Node's built-in fetch and AbortController (no new dependencies). Reuse the existing models and the functions in services/incidentService.js. Do not change any other file."
- **What Code0 produced:** A worker with an `AbortController` timeout (cleared in `finally`), an in-flight guard released in `finally`, and separate handling of timeout, network error and bad status. Committed untouched as `feat: pinger worker (Code0 draft)`.
- **What I verified:** Read it against a checklist, then ran it. Findings:
  1. Duplicate `latencyMs` declaration (`let` then `const`): SyntaxError, the file could not load.
  2. The `CheckResult` was never saved, and the model was not imported.
  3. Services loaded with `.lean()` (no `.save()`), so counters and incidents could never update.
  4. Services were loaded once at startup: newly added services would never be checked, soft-deleted ones would keep being pinged, PATCHed intervals were ignored.
  5. The overlap guard used a `Set` of ObjectIds, which compares by identity, so the guard failed for manual pings.
  6. `response.ok` means 200-299, not the 200-399 in the contract.
  7. `startWorker()` was async but called without `await`/`catch`: possible unhandled rejection.
  8. Redirects were followed by default, and a response whose body stalls could hang a check.
- **What I changed / rejected:** Rewrote the scheduling: a 1-second tick re-reads due services from the database each time, with the in-flight guard keyed by `String(id)`. Checks use `redirect: 'manual'` and the body is cancelled. `performCheck` is exported so it can be tested without a database. ["rewritten with help from the AI chat assistant after my review; I read and tested every line"]
- **Outcome / evidence:** Live demo test. With the demo service broken (threshold 2, interval 5 s) exactly one incident opened and stayed at one across repeated failing checks; after fixing it the next successful check resolved it automatically, and the timeline recorded the transitions. Check spacing was 5-6 s because of the 1-second tick (expected). 


at                         ok statusCode latencyMs
--                         -- ---------- ---------
2026-12-20T04:06:31.039Z True        200         7
2026-12-20T04:06:25.098Z True        200        29
2026-12-20T04:06:19.161Z True        200         6
2026-12-20T04:06:13.012Z True        200         6
2026-12-20T04:06:06.971Z True        200         9
2026-12-20T04:06:01.959Z True        200        10
2026-12-20T04:05:56.220Z True        200         9
2026-12-20T04:05:50.176Z True        200         8
2026-12-20T04:05:44.546Z True        200         9
2026-12-20T04:05:38.812Z True        200         9
2026-12-20T04:05:33.076Z True        200        16
2026-12-20T04:05:28.060Z True        200         9
2026-12-20T04:05:21.921Z True        200        10
2026-12-20T04:05:16.707Z True        200       167

data            
----            
@{healthy=False}

status failureCount openedAt                
------ ------------ --------                
open              2 2026-12-20T04:08:58.783Z


data           
----           
@{healthy=True}

name                 url                                 
----                 ---                                 
Example              https://example.com                 
Demo service (flaky) http://localhost:5000/api/demo/flaky

status   service              openedAt                
------   -------              --------                
resolved Demo service (flaky) 2026-12-20T04:08:58.783Z
---

## Activity 3: `POST /api/services` and a security review

- **Task / prompt:** Implement `createService` using `parseCreateService` from the validator, responding 201 with `{ data: service }`. 
- **What Code0 produced:** A working create endpoint. Committed untouched as the Code0 draft.
- **What I verified (found by me, before running any reviewer):**
  - The endpoint accepted every URL I tried: `file:///etc/passwd`, `not a url`, `http://localhost:27017`, `http://169.254.169.254/latest/meta-data/`, `http://127.0.0.1:5000/api/health`, `http://[::1]/` and `http://2130706433/`. The validator only required a non-empty string. The worker then started checking them. The check results showed that my own API answered `200` for the loopback URL and `ECONNRESET` for the Mongo port: the monitor could be used to probe things only the server can reach (SSRF).
  - Code0's change removed the `pingService` import from `serviceController.js`, so `POST /api/services/:id/ping` crashed with `pingService is not defined` (INTERNAL_ERROR). Restored in a separate commit.
- **Security Reviewer (Code0) triage.** I ran it afterwards and checked each claim:

  | Claim | Verdict |
  |---|---|
  | SSRF via loopback URL | Real, but "arbitrary code execution" is wrong: the worker only does a GET |
  | `javascript:` URL gives XSS | False. Server-side fetch does not run JS and nothing renders the URL. The valid point is that non-web schemes should be rejected |
  | `intervalSec: 1` floods the worker | False. Minimum is 5 (I proved it: validation error). There is no cap on service count: a known limitation |
  | `name` over 100 chars accepted | False. I proved it: `VALIDATION_ERROR` |
  | `timeoutMs` default / DB-bypass issues, PATCH `isActive` | Noise or by design |
  | Error text leaks internal details | By design for a monitor; the fix is URL validation |

  It missed the actual hole (the validator accepts any non-empty string as a URL).
- **What I changed / rejected:**
  - Rejected the reviewer's recommendations to use a domain allowlist (cannot work for a monitor of arbitrary sites) and the `is-url` library.
  - Asked Code0 to rewrite the validator. Its draft was rejected: it read `parsedUrl.url` before assigning `parsedUrl`, so every URL threw "Invalid URL", and its IPv6 checks ignored the brackets Node keeps in `hostname` (`new URL('http://[::ffff:127.0.0.1]/').hostname` is `[::ffff:7f00:1]`).
  - Replaced it with `utils/urlGuard.js`, built on Node's `net.BlockList`: http/https only, no credentials, hostnames resolved with `dns.lookup({ all: true })` and every address checked, IPv4-mapped IPv6 handled. Also added the missing upper bounds (interval, threshold, timeout, URL length) to the create schema, and added `await` where the async parser is called.
- **Outcome:** [[FILL after re-test: list each URL and the response. Expected: all 8 bad URLs return 400, `https://example.org` returns 201.]] Known remaining gap: the check runs at creation only (DNS rebinding), listed in the README.

---

## Activity 4: Debugging a missing import

- **Task / prompt:**found by reading server log
- **What happened:** After applying Code0's Activity 3 draft, manual ping returned INTERNAL_ERROR. The server log showed `pingService is not defined`. Cause: Code0's diff deleted line 5 of `serviceController.js` (`const { pingService } = require('../workers/pinger')`).
- **What I verified:** Reproduced the error before the fix and confirmed `POST /api/services/:id/ping` returns a check result after restoring the line.
- **Outcome:** Separate fix commit: `fix: restore pingService import removed by Code0 draft`.

---

other prompts used :
Please revise the plan with these decisions: (1) use intervalSec (min 5) and add timeoutMs; (2) the worker runs in the same Node process, started from server.js; (3) Timeline and Notes are embedded in Incident, not separate models; (4) on recovery, resolve any open or acknowledged incident; (5) open a new incident only if failures ≥ N and no open/acknowledged incident exists, enforced with a partial unique index on service; (6) add lastCheckedAt and lastStatus to Service; (7) add a TTL index to CheckResult and rename PingResult to CheckResult; (8) add GET /api/stats/overview for uptime %, MTTA and MTTR; (9) add demo endpoints GET /api/demo/flaky and POST /api/demo/flaky/toggle; (10) soft delete for services; (11) manual resolve is allowed and the worker may reopen if still failing. Answers to your questions: in-process worker, embedded timeline, soft delete, failure means non-2xx/3xx, timeout or network error, no notifications, no auth, no webhooks, seconds precision, single user.

Implement createService in uptime-monitor/server/src/controllers/serviceController.js and parseCreateService in uptime-monitor/server/src/validators/serviceValidator.js, following the comments in those files. The request body is { name, url, intervalSec, failureThreshold, timeoutMs? }. Use Zod (already installed) and the existing error handler. Respond 201 with { data: service }. Do not change any other file.

Have the Security Reviewer review POST /api/services (the controller and validator) and the health checker in workers/pinger.js for security issues. Rate each finding by severity and say how to reproduce it.
