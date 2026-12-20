'use strict';

const { app } = require('./app');
const { env } = require('./config/env');
const { pool } = require('./database/pool');

const server = app.listen(env.PORT, () => {
  process.stdout.write('Blood Bank API listening on port ' + env.PORT + ' (' + env.NODE_ENV + ')\n');
});

async function shutdown(signal) {
  process.stdout.write(signal + ' received; shutting down gracefully.\n');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = { server };
