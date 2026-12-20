// ACTIVITY 2 (Code0): implement this file. Everything else it needs already exists.

// Contract
// --------
// pingService(service)
//   - perform ONE HTTP check of service.url, giving up after service.timeoutMs
//   - failure = timeout, network error, or a status outside 200-399
//   - save a CheckResult { service, ok, statusCode, latencyMs, error }
//   - update the service: lastCheckedAt, lastStatus ('up' | 'down'), consecutiveFailures
//       success -> consecutiveFailures = 0, then call resolveActiveIncident(service._id)
//       failure -> consecutiveFailures += 1, then call openIncidentIfNeeded(service)
//   - return the saved CheckResult
//
// startWorker()
//   - check every active service at its own intervalSec
//   - a service must never have two checks running at the same time
//   - one failing service must not stop the others
// stopWorker()
//   - stop all scheduling (used on shutdown and in tests)

const CheckResult = require('../models/CheckResult');
const Service = require('../models/Service');
const { openIncidentIfNeeded, resolveActiveIncident } = require('../services/incidentService');

let timer = null;
let running = false;
const checking = new Set();

async function pingService(service) {
  const key = String(service._id);
  if (checking.has(key)) {
    return null;
  }
  checking.add(key);
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), service.timeoutMs);
    const start = Date.now();

    let ok = false;
    let statusCode = null;
    let error = null;

    try {
      const response = await fetch(service.url, { signal: controller.signal });
      statusCode = response.status;
      ok = response.status >= 200 && response.status < 400;
    } catch (err) {
      if (err.name === 'AbortError') {
        error = 'Timeout';
      } else {
        error = err.message || 'Network error';
      }
    } finally {
      clearTimeout(timeout);
    }

    const latencyMs = Date.now() - start;

    const result = {
      service: service._id,
      ok,
      statusCode,
      latencyMs,
      error: error ? String(error) : null,
    };

    const savedResult = await CheckResult.create(result);

    const updated = await Service.findByIdAndUpdate(
      service._id,
      ok
        ? { $set: { consecutiveFailures: 0, lastStatus: 'up', lastCheckedAt: new Date() } }
        : { $inc: { consecutiveFailures: 1 }, $set: { lastStatus: 'down', lastCheckedAt: new Date() } },
      { new: true }
    );

    if (ok) {
      await resolveActiveIncident(service._id, 'system', 'Service recovered');
    } else {
      await openIncidentIfNeeded(updated);
    }

    return savedResult;
  } finally {
    checking.delete(key);
  }
}

async function tick() {
  const services = await Service.find({ isActive: true });
  const due = services.filter(
    (s) => !s.lastCheckedAt || Date.now() - s.lastCheckedAt >= s.intervalSec * 1000
  );
  await Promise.allSettled(due.map((s) => pingService(s)));
}

function startWorker() {
  if (running) return;
  running = true;
  const loop = async () => {
    try {
      await tick();
    } catch (e) {
      console.error('worker tick failed', e);
    }
    if (running) {
      timer = setTimeout(loop, 1000);
    }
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

module.exports = { pingService, startWorker, stopWorker };
