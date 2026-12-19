const app = require('./app');
const connectDB = require('./config/db');
const { port } = require('./config/env');
const { startWorker, stopWorker } = require('./workers/pinger');

async function main() {
  await connectDB();
  const server = app.listen(port, () => console.log(`API listening on :${port}`));
  startWorker(); // the worker lives in this same process

  const shutdown = () => {
    stopWorker();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
