const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { assertTransition } = require('./incidentTransitions');

const ACTIVE = ['open', 'acknowledged'];

async function findIncidentOrThrow(id) {
  const incident = await Incident.findById(id);
  if (!incident) throw new AppError(404, 'Incident not found', 'NOT_FOUND');
  return incident;
}

// Applies one state change: guard, timestamp, timeline entry, save.
async function transition(incident, to, actor, message) {
  assertTransition(incident.status, to);
  const now = new Date();
  incident.status = to;
  if (to === 'acknowledged') incident.acknowledgedAt = now;
  if (to === 'resolved') incident.resolvedAt = now;
  incident.timeline.push({ at: now, type: to, actor, message });
  return incident.save();
}

// Called by the worker after a failed check has been counted on the service.
// Opens an incident only when failures >= threshold AND none is active yet.
// If two checks race, the partial unique index rejects the second insert (code 11000).
async function openIncidentIfNeeded(service) {
  if (service.consecutiveFailures < service.failureThreshold) return null;
  try {
    return await Incident.create({
      service: service._id,
      failureCount: service.consecutiveFailures,
      timeline: [
        { type: 'opened', actor: 'system', message: `${service.consecutiveFailures} consecutive failed checks` },
      ],
    });
  } catch (err) {
    if (err.code === 11000) return null; // an active incident already exists
    throw err;
  }
}

// Called by the worker after a successful check. Returns the resolved incident or null.
async function resolveActiveIncident(serviceId, actor = 'system', message = 'Service recovered') {
  const incident = await Incident.findOne({ service: serviceId, status: { $in: ACTIVE } });
  if (!incident) return null;
  return transition(incident, 'resolved', actor, message);
}

async function acknowledgeIncident(id, actor = 'user') {
  return transition(await findIncidentOrThrow(id), 'acknowledged', actor, 'Incident acknowledged');
}

async function resolveIncident(id, actor = 'user') {
  return transition(await findIncidentOrThrow(id), 'resolved', actor, 'Incident resolved manually');
}

async function addNote(id, body, author = 'user') {
  const incident = await findIncidentOrThrow(id);
  incident.notes.push({ body, author });
  return incident.save();
}

async function addTimelineEvent(id, message, actor = 'user') {
  const incident = await findIncidentOrThrow(id);
  incident.timeline.push({ type: 'update', actor, message });
  return incident.save();
}

module.exports = {
  findIncidentOrThrow,
  openIncidentIfNeeded,
  resolveActiveIncident,
  acknowledgeIncident,
  resolveIncident,
  addNote,
  addTimelineEvent,
};
