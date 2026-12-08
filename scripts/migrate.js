import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrlFromEnv } from '../src/config.js';

const { Pool } = pg;
const here = dirname(fileURLToPath(import.meta.url));
const migrationDir = join(here, '..', 'migrations');
const direction = process.argv[2] ?? 'up';
if (!['up', 'down'].includes(direction)) throw new Error('Use: node scripts/migrate.js up|down');
const pool = new Pool({ connectionString: databaseUrlFromEnv(), max: 3 });
const client = await pool.connect();
try {
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const files = (await readdir(migrationDir)).filter((name) => name.endsWith(`.${direction}.sql`)).sort();
  if (direction === 'up') {
    for (const file of files) {
      const version = basename(file, '.up.sql');
      const { rowCount } = await client.query('SELECT version FROM schema_migrations WHERE version = $1', [version]);
      if (rowCount) continue;
      const sql = await readFile(join(migrationDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [version]);
        await client.query('COMMIT');
        console.log(`Applied ${version}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } else {
    const { rows } = await client.query('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1');
    const version = rows[0]?.version;
    if (!version) {
      console.log('No migration to roll back');
    } else {
      const file = `${version}.down.sql`;
      const sql = await readFile(join(migrationDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('DELETE FROM schema_migrations WHERE version = $1', [version]);
        await client.query('COMMIT');
        console.log(`Rolled back ${version}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  }
} finally {
  client.release();
  await pool.end();
}
