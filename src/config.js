export function databaseUrlFromEnv(env = process.env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Missing database configuration: ${missing.join(', ')}`);
  const port = Number(env.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT must be a valid TCP port');
  const user = encodeURIComponent(env.DB_USER);
  const password = encodeURIComponent(env.DB_PASSWORD);
  const database = encodeURIComponent(env.DB_NAME);
  return `postgres://${user}:${password}@${env.DB_HOST}:${port}/${database}`;
}

export function loadConfig(env = process.env) {
  const required = ['JWT_SECRET'];
  for (const key of required) {
    if (!env[key]) throw new Error(`${key} is required`);
  }
  if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');
  const dbConnectAttempts = Number(env.DB_CONNECT_ATTEMPTS ?? 10);
  if (!Number.isInteger(dbConnectAttempts) || dbConnectAttempts < 1 || dbConnectAttempts > 60) throw new Error('DB_CONNECT_ATTEMPTS must be an integer from 1 to 60');
  return {
    nodeEnv: env.NODE_ENV ?? 'development',
    port,
    databaseUrl: databaseUrlFromEnv(env),
    jwtSecret: env.JWT_SECRET,
    jwtTtl: env.JWT_TTL ?? '1h',
    logLevel: env.LOG_LEVEL ?? 'info',
    dbConnectAttempts,
  };
}
