const Service = require('../models/Service');
const Incident = require('../models/Incident');
const CheckResult = require('../models/CheckResult');

const WINDOW_HOURS = 24;

// Pure helper: percentage with 2 decimals, or null when there is nothing to divide by.
function toUptimePct(okCount, total) {
  if (!total) return null;
  return Math.round((okCount / total) * 10000) / 100;
}

// successful checks / total checks, per service, over the last 24 hours
async function uptimeByService(since) {
  return CheckResult.aggregate([
    { $match: { at: { $gte: since } } },
    { $group: { _id: '$service', total: { $sum: 1 }, ok: { $sum: { $cond: ['$ok', 1, 0] } } } },
  ]);
}

// mean of (endField - openedAt) over incidents that have reached that state
async function meanDuration(endField) {
  const [row] = await Incident.aggregate([
    { $match: { [endField]: { $ne: null } } },
    { $group: { _id: null, meanMs: { $avg: { $subtract: [`$${endField}`, '$openedAt'] } }, count: { $sum: 1 } } },
  ]);
  return row ? { meanMs: Math.round(row.meanMs), count: row.count } : { meanMs: null, count: 0 };
}

async function getOverview(now = new Date()) {
  const since = new Date(now.getTime() - WINDOW_HOURS * 3600 * 1000);
  const [services, uptimeRows, mtta, mttr, activeIncidents] = await Promise.all([
    Service.find({ isActive: true }).sort({ createdAt: 1 }),
    uptimeByService(since),
    meanDuration('acknowledgedAt'),
    meanDuration('resolvedAt'),
    Incident.countDocuments({ status: { $in: ['open', 'acknowledged'] } }),
  ]);

  const byId = new Map(uptimeRows.map((r) => [String(r._id), r]));
  return {
    windowHours: WINDOW_HOURS,
    activeIncidents,
    mtta, // { meanMs, count }
    mttr, // { meanMs, count }
    services: services.map((s) => {
      const row = byId.get(String(s._id));
      return {
        id: s._id,
        name: s.name,
        url: s.url,
        lastStatus: s.lastStatus,
        uptimePct: toUptimePct(row ? row.ok : 0, row ? row.total : 0),
        checks: row ? row.total : 0,
      };
    }),
  };
}

module.exports = { toUptimePct, getOverview, WINDOW_HOURS };
