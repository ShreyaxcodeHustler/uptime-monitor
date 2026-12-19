const { Schema, model } = require('mongoose');

const THIRTY_DAYS_SEC = 30 * 24 * 60 * 60;

const checkResultSchema = new Schema({
  service: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
  at: { type: Date, default: Date.now },
  ok: { type: Boolean, required: true },
  statusCode: { type: Number, default: null },
  latencyMs: { type: Number, default: null },
  error: { type: String, default: null },
});

checkResultSchema.index({ at: 1 }, { expireAfterSeconds: THIRTY_DAYS_SEC }); // TTL: old checks expire
checkResultSchema.index({ service: 1, at: -1 }); // history + 24h uptime queries

module.exports = model('CheckResult', checkResultSchema);
