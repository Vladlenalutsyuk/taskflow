import pino from 'pino';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { waitForDatabase } from './infrastructure/database.js';

const config = loadConfig();
const logger = pino({
  level: config.logLevel,
  redact: { paths: ['password', 'passwordHash', 'authorization', 'token', 'req.headers.authorization', 'req.headers.cookie'], censor: '[REDACTED]' },
  base: { service: 'taskflow-api', environment: config.nodeEnv },
});
const { app, pool } = createApp({ config, logger });
await waitForDatabase(pool, { attempts: config.dbConnectAttempts });
const server = app.listen(config.port, () => logger.info({ port: config.port }, 'TaskFlow API listening'));

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
