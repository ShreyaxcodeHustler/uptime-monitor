const { Schema, model } = require('mongoose');

const serviceSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, unique: true, trim: true },
    intervalSec: { type: Number, required: true, min: 5 },
    failureThreshold: { type: Number, required: true, min: 1 },
    timeoutMs: { type: Number, required: true, default: 5000, min: 100 },
    consecutiveFailures: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true }, // soft delete = false
    lastCheckedAt: { type: Date, default: null },
    lastStatus: { type: String, enum: ['up', 'down', null], default: null },
  },
  { timestamps: true }
);

module.exports = model('Service', serviceSchema);
