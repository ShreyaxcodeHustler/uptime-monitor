const Service = require('../models/Service');
const CheckResult = require('../models/CheckResult');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { parseCreateService, updateServiceSchema } = require('../validators/serviceValidator');
const { pingService } = require('../workers/pinger');

async function findServiceOrThrow(id) {
  const service = await Service.findById(id);
  if (!service || !service.isActive) throw new AppError(404, 'Service not found', 'NOT_FOUND');
  return service;
}

// ACTIVITY 3 (Code0): implement createService (use parseCreateService from the validator).
// Respond 201 with { data: service }.
exports.createService = asyncHandler(async (req, res) => {
  const { name, url, intervalSec, failureThreshold, timeoutMs } = await parseCreateService(req.body);
  const service = await Service.create({ name, url, intervalSec, failureThreshold, timeoutMs: timeoutMs || 5000 });
  res.status(201).json({ data: service });
});

exports.listServices = asyncHandler(async (req, res) => {
  const services = await Service.find({ isActive: true }).sort({ createdAt: -1 });
  res.json({ data: services });
});

exports.getService = asyncHandler(async (req, res) => {
  res.json({ data: await findServiceOrThrow(req.params.id) });
});

exports.updateService = asyncHandler(async (req, res) => {
  const changes = updateServiceSchema.parse(req.body);
const service = await Service.findOneAndUpdate(
  { _id: req.params.id, isActive: true },
  changes,
  { new: true, runValidators: true });
    if (!service) throw new AppError(404, 'Service not found', 'NOT_FOUND');
  res.json({ data: service });
});

// Soft delete: history (checks, incidents) stays intact.
exports.deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!service) throw new AppError(404, 'Service not found', 'NOT_FOUND');
  res.status(204).end();
});

exports.pingNow = asyncHandler(async (req, res) => {
  const service = await findServiceOrThrow(req.params.id);
  res.json({ data: await pingService(service) });
});

exports.listChecks = asyncHandler(async (req, res) => {
  if (!require('mongoose').isValidObjectId(req.params.id)) throw new AppError(400, 'Invalid id', 'INVALID_ID');
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const checks = await CheckResult.find({ service: req.params.id }).sort({ at: -1 }).limit(limit);
  res.json({ data: checks });
});