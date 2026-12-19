const Incident = require('../models/Incident');
const asyncHandler = require('../utils/asyncHandler');
const incidents = require('../services/incidentService');
const { listQuerySchema, noteSchema, timelineSchema } = require('../validators/incidentValidator');

exports.listIncidents = asyncHandler(async (req, res) => {
  const { status, service, page, limit } = listQuerySchema.parse(req.query);
  const filter = {};
  if (status) filter.status = status;
  if (service) filter.service = service;
  const [data, total] = await Promise.all([
    Incident.find(filter).sort({ openedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('service', 'name url'),
    Incident.countDocuments(filter),
  ]);
  res.json({ data, page, limit, total });
});

exports.getIncident = asyncHandler(async (req, res) => {
  const incident = await incidents.findIncidentOrThrow(req.params.id);
  res.json({ data: await incident.populate('service', 'name url') });
});

exports.acknowledge = asyncHandler(async (req, res) => {
  res.json({ data: await incidents.acknowledgeIncident(req.params.id) });
});

exports.resolve = asyncHandler(async (req, res) => {
  res.json({ data: await incidents.resolveIncident(req.params.id) });
});

exports.addTimeline = asyncHandler(async (req, res) => {
  const { message } = timelineSchema.parse(req.body);
  res.status(201).json({ data: await incidents.addTimelineEvent(req.params.id, message) });
});

exports.addNote = asyncHandler(async (req, res) => {
  const { body } = noteSchema.parse(req.body);
  res.status(201).json({ data: await incidents.addNote(req.params.id, body) });
});
