// ACTIVITY 2 (Code0): implement this file. Everything else it needs already exists.
//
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

// eslint-disable-next-line no-unused-vars
const { openIncidentIfNeeded, resolveActiveIncident } = require('../services/incidentService');

async function pingService(service) {
  throw new Error('pingService is not implemented yet (Activity 2)');
}

function startWorker() {
  console.warn('Worker not implemented yet (Activity 2): no services are being checked');
}

function stopWorker() {}

module.exports = { pingService, startWorker, stopWorker };
