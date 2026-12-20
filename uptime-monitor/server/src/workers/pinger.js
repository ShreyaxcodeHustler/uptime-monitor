// Background health checker. It runs inside the API process (started from server.js).
//
// pingService(service)  one HTTP check: saves a CheckResult, updates the service's
//                       counters, then opens or resolves an incident.
// startWorker()         once a second, starts a check for every active service that is due.
// stopWorker()          stops scheduling (used on shutdown and in tests).

const CheckResult = require('../models/CheckResult');
const Service = require('../models/Service');
const { openIncidentIfNeeded, resolveActiveIncident } = require('../services/incidentService');

const TICK_MS = 1000;

let timer = null;
let running = false;
const checking = new Set(); // ids (as strings) of services with a check in flight

// One HTTP request. Never throws: every outcome becomes a plain result object.
// "Up" means a 2xx/3xx status arrives within timeoutMs. Redirects are not followed
// (a 3xx counts as up, and a monitored URL cannot bounce the server elsewhere),
// and the body is never downloaded because only the status matters.
async function performCheck(service) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), service.timeoutMs);
  const startedAt = new Date();
  let ok = false;
  let statusCode = null;
  let error = null;

  try {
    const response = await fetch(service.url, { signal: controller.signal, redirect: 'manual' });
    statusCode = response.status;
    ok = statusCode >= 200 && statusCode < 400;
    try {
      await response.body?.cancel(); // free the socket
    } catch {
      /* the status is already known */
    }
  } catch (err) {
    error = err.name === 'AbortError' ? 'Timeout' : err.cause?.code || err.cause?.message || err.message || 'Network error';
  } finally {
    clearTimeout(timeout);
  }

  return { ok, statusCode, error, startedAt, latencyMs: Date.now() - startedAt.getTime() };
}

async function pingService(service) {
  const key = String(service._id);
  if (checking.has(key)) return null; // a check for this service is already running
  checking.add(key);

  try {
    const { ok, statusCode, error, startedAt, latencyMs } = await performCheck(service);

    const saved = await CheckResult.create({
      service: service._id,
      at: startedAt,
      ok,
      statusCode,
      latencyMs,
      error,
    });

    // Atomic update, so a concurrent PATCH is never overwritten by a stale copy.
    const updated = await Service.findByIdAndUpdate(
      service._id,
      ok
        ? { $set: { consecutiveFailures: 0, lastStatus: 'up', lastCheckedAt: startedAt } }
        : { $set: { lastStatus: 'down', lastCheckedAt: startedAt }, $inc: { consecutiveFailures: 1 } },
      { new: true }
    );
    if (!updated || !updated.isActive) return saved; // deleted or deactivated while the check ran

    if (ok) await resolveActiveIncident(updated._id, 'system', 'Service recovered');
    else await openIncidentIfNeeded(updated); // reads the fresh consecutiveFailures

    return saved;
  } finally {
    checking.delete(key);
  }
}

// Re-reads the database every tick, so new, edited and deleted services are picked up.
async function tick() {
  const services = await Service.find({ isActive: true });
  const now = Date.now();

  for (const s of services) {
    const due = !s.lastCheckedAt || now - s.lastCheckedAt.getTime() >= s.intervalSec * 1000;
    if (!due || checking.has(String(s._id))) continue;
    // Not awaited on purpose: one slow service must never delay the others.
    pingService(s).catch((err) => console.error(`Check failed for "${s.name}":`, err));
  }
}

function startWorker() {
  if (running) return;
  running = true;
  const loop = async () => {
    try {
      await tick();
    } catch (err) {
      console.error('Worker tick failed:', err);
    }
    if (running) timer = setTimeout(loop, TICK_MS);
  };
  loop();
}

function stopWorker() {
  running = false;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

module.exports = { pingService, startWorker, stopWorker, performCheck };