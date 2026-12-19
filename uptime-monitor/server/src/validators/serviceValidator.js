const { z } = require('zod');
const AppError = require('../utils/AppError');

// ACTIVITY 3 (Code0): implement parseCreateService(body).
// Expected body: { name, url, intervalSec, failureThreshold, timeoutMs? }
// It should return the cleaned values to store, or throw a validation error.
// eslint-disable-next-line no-unused-vars
function parseCreateService(body) {
  throw new AppError(501, 'Service creation is not implemented yet', 'NOT_IMPLEMENTED');
}

// PATCH only accepts these fields: the URL cannot be changed after creation.
const updateServiceSchema = z
  .object({
    intervalSec: z.number().int().min(5).optional(),
    failureThreshold: z.number().int().min(1).max(20).optional(),
    timeoutMs: z.number().int().min(100).max(30000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: 'Provide at least one field to update' });

module.exports = { parseCreateService, updateServiceSchema };
