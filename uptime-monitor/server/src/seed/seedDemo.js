const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { port } = require('../config/env');
const Service = require('../models/Service');

async function seed() {
  await connectDB();
  const demo = await Service.findOneAndUpdate(
    { url: `http://localhost:${port}/api/demo/flaky` },
    { name: 'Demo service (flaky)', intervalSec: 5, failureThreshold: 2, timeoutMs: 2000, isActive: true },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log('Demo service ready:', demo.url);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
