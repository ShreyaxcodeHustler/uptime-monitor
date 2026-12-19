const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24-character id');

const listQuerySchema = z.object({
  status: z.enum(['open', 'acknowledged', 'resolved']).optional(),
  service: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const noteSchema = z.object({ body: z.string().trim().min(1).max(2000) }).strict();
const timelineSchema = z.object({ message: z.string().trim().min(1).max(500) }).strict();

module.exports = { listQuerySchema, noteSchema, timelineSchema };
