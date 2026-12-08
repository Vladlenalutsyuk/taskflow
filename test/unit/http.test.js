import test from 'node:test';
import assert from 'node:assert/strict';
import pino from 'pino';
import { createApp } from '../../src/app.js';

const config = { databaseUrl: 'unused', jwtSecret: 'unit-test-secret-that-is-long-enough', jwtTtl: '1h' };

async function withServer(run, query = async () => ({ rows: [{ '?column?': 1 }], rowCount: 1 })) {
  const pool = { query, end: async () => {} };
  const { app } = createApp({ config, pool, logger: pino({ enabled: false }) });
  const server = app.listen(0);
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health returns 200, database state, and request id when the database responds', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i);
    assert.deepEqual(await response.json(), { status: 'UP', database: 'UP', service: 'taskflow' });
  });
});

test('health returns 503 and keeps the response safe when the database is unavailable', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 503);
    assert.match(response.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i);
    assert.deepEqual(await response.json(), { status: 'DOWN', database: 'DOWN', service: 'taskflow' });
  }, async () => { throw new Error('database connection refused'); });
});

test('malformed JSON receives a safe 400 response with a request id', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
    });
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error.code, 'MALFORMED_JSON');
    assert.equal(body.error.requestId, response.headers.get('x-request-id'));
    assert.doesNotMatch(JSON.stringify(body), /stack|SyntaxError/);
  });
});

test('unknown JSON properties are rejected before reaching the database', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.test', password: 'secret', role: 'manager' }),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'MALFORMED_JSON');
  });
});
