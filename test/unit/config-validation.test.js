import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../src/config.js';
import { listQuerySchema, loginSchema, parse, registerSchema } from '../../src/http/validation.js';

const validEnv = { DB_HOST: 'localhost', DB_PORT: '5432', DB_USER: 'taskflow', DB_PASSWORD: 'secret', DB_NAME: 'taskflow', JWT_SECRET: 'a-secret-that-is-long-enough-for-tests', PORT: '3000' };

test('config rejects a short JWT secret', () => {
  assert.throws(() => loadConfig({ ...validEnv, JWT_SECRET: 'short' }), /at least 32 characters/);
});

test('config parses a valid port and uses safe defaults', () => {
  const config = loadConfig(validEnv);
  assert.equal(config.port, 3000);
  assert.equal(config.jwtTtl, '1h');
  assert.equal(config.databaseUrl, 'postgres://taskflow:secret@localhost:5432/taskflow');
});

test('registration normalizes email and enforces password length', () => {
  const input = parse(registerSchema, { name: '  Lena  ', email: 'LENA@example.com', password: 'strong-pass-123' });
  assert.equal(input.name, 'Lena');
  assert.equal(input.email, 'lena@example.com');
  assert.throws(() => parse(registerSchema, { name: 'Lena', email: 'lena@example.com', password: 'short' }), { status: 400 });
});

test('unknown JSON properties are rejected', () => {
  assert.throws(() => parse(loginSchema, { email: 'lena@example.com', password: 'secret', role: 'manager' }), { code: 'MALFORMED_JSON', status: 400 });
});

test('pagination defaults are bounded and query values are parsed as integers', () => {
  assert.deepEqual(parse(listQuerySchema, { limit: '2', offset: '3' }), { limit: 2, offset: 3 });
  assert.deepEqual(parse(listQuerySchema, {}), { limit: 50, offset: 0 });
  assert.throws(() => parse(listQuerySchema, { limit: '101' }), { status: 400 });
});

test('user serialization never includes the password hash', async () => {
  const { User } = await import('../../src/domain/models.js');
  const user = new User({ id: 1, name: 'Lena', email: 'lena@example.com', passwordHash: 'secret-hash' });
  assert.deepEqual(JSON.parse(JSON.stringify(user)), { id: '1', name: 'Lena', email: 'lena@example.com' });
});
