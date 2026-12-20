const { z } = require('zod');
const AppError = require('../utils/AppError');

function parseCreateService(body) {
  const schema = z.object({
    name: z.string().trim().max(100),
    url: z.string().trim().min(1),
    intervalSec: z.number().int().min(5),
    failureThreshold: z.number().int().min(1),
    timeoutMs: z.number().int().min(100).optional(),
  });
  return schema.parse(body);
}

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