const { Schema, model } = require('mongoose');

const ACTORS = ['system', 'user'];

const timelineEntry = new Schema(
  {
    at: { type: Date, default: Date.now },
    type: { type: String, required: true }, // opened | acknowledged | resolved | update
    actor: { type: String, enum: ACTORS, default: 'system' },
    message: { type: String, default: '' },
  },
  { _id: false }
);

const noteEntry = new Schema(
  {
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    author: { type: String, enum: ACTORS, default: 'user' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const incidentSchema = new Schema({
  service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
  status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open' },
  openedAt: { type: Date, default: Date.now },
  acknowledgedAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  failureCount: { type: Number, default: 0 },
  timeline: { type: [timelineEntry], default: [] },
  notes: { type: [noteEntry], default: [] },
});

// At most ONE open/acknowledged incident per service, enforced by the database itself.
incidentSchema.index(
  { service: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['open', 'acknowledged'] } } }
);
incidentSchema.index({ service: 1, openedAt: -1 }); // listing per service
incidentSchema.index({ status: 1, openedAt: -1 }); // listing by status

module.exports = model('Incident', incidentSchema);
