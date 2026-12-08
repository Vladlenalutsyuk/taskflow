import test from 'node:test';
import assert from 'node:assert/strict';
import pino from 'pino';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/infrastructure/database.js';
import { UserRepository } from '../../src/infrastructure/repositories.js';

const databaseUrl = process.env.TEST_DATABASE_URL;
test('TaskFlow API integration scenarios (requires an isolated, migrated PostgreSQL test database)', { skip: !databaseUrl }, async (t) => {
  const pool = createPool(databaseUrl);
  const config = { databaseUrl, jwtSecret: 'integration-test-secret-at-least-32-characters', jwtTtl: '1h' };
  const { app } = createApp({ config, pool, logger: pino({ enabled: false }) });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const managerEmail = `manager-${crypto.randomUUID()}@example.test`;
  const executorEmail = `executor-${crypto.randomUUID()}@example.test`;
  const state = {};
  const request = async (path, { method = 'GET', token, body, rawBody } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...(body || rawBody ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: rawBody ?? (body ? JSON.stringify(body) : undefined),
    });
    return { response, data: response.status === 204 ? null : await response.json() };
  };

  try {
    await t.test('register and authenticate a manager', async () => {
      const registration = await request('/api/v1/auth/register', { method: 'POST', body: { name: 'Test Manager', email: managerEmail, password: 'long-enough-password' } });
      assert.equal(registration.response.status, 201);
      const login = await request('/api/v1/auth/login', { method: 'POST', body: { email: managerEmail, password: 'long-enough-password' } });
      assert.equal(login.response.status, 200);
      state.managerId = registration.data.data.id;
      state.managerToken = login.data.data.accessToken;
      const duplicate = await request('/api/v1/auth/register', { method: 'POST', body: { name: 'Duplicate', email: managerEmail, password: 'another-long-password' } });
      assert.equal(duplicate.response.status, 409);
    });

    await t.test('repository lookup is parameterized and missing IDs return ErrNotFound', async () => {
      const users = new UserRepository(pool);
      assert.equal(await users.getByEmail("' OR '1'='1"), null);
      await assert.rejects(() => users.getById('9223372036854775807'), { domainKind: 'ErrNotFound' });
    });

    await t.test('create a board with default statuses and verify pagination', async () => {
      const board = await request('/api/v1/boards', { method: 'POST', token: state.managerToken, body: { name: 'Test board' } });
      assert.equal(board.response.status, 201);
      state.boardId = board.data.data.id;
      const boardRead = await request(`/api/v1/boards/${state.boardId}`, { token: state.managerToken });
      assert.equal(boardRead.response.status, 200);
      const boardUpdate = await request(`/api/v1/boards/${state.boardId}`, { method: 'PATCH', token: state.managerToken, body: { description: 'Integration test board' } });
      assert.equal(boardUpdate.response.status, 200);
      const statuses = await request(`/api/v1/boards/${state.boardId}/statuses`, { token: state.managerToken });
      assert.deepEqual(statuses.data.data.map((item) => item.name), ['К выполнению', 'В работе', 'Готово']);
      state.statuses = statuses.data.data;
      const page = await request('/api/v1/boards?limit=1&offset=0', { token: state.managerToken });
      assert.equal(page.data.data.length, 1);
    });

    await t.test('register an executor and add them to the board', async () => {
      const registration = await request('/api/v1/auth/register', { method: 'POST', body: { name: 'Test Executor', email: executorEmail, password: 'long-enough-password' } });
      assert.equal(registration.response.status, 201);
      state.executorId = registration.data.data.id;
      const login = await request('/api/v1/auth/login', { method: 'POST', body: { email: executorEmail, password: 'long-enough-password' } });
      state.executorToken = login.data.data.accessToken;
      const member = await request(`/api/v1/boards/${state.boardId}/members`, { method: 'POST', token: state.managerToken, body: { email: executorEmail, role: 'executor' } });
      assert.equal(member.response.status, 201);
    });

    await t.test('create and retrieve an assigned task', async () => {
      const created = await request(`/api/v1/boards/${state.boardId}/tasks`, {
        method: 'POST', token: state.managerToken,
        body: { title: 'Test task', statusId: String(state.statuses[0].id), assigneeId: state.executorId },
      });
      assert.equal(created.response.status, 201);
      state.taskId = created.data.data.id;
      assert.ok(state.taskId);
      assert.ok(created.data.data.createdAt);
      const second = await request(`/api/v1/boards/${state.boardId}/tasks`, {
        method: 'POST', token: state.managerToken,
        body: { title: 'Second test task', statusId: String(state.statuses[0].id), assigneeId: state.executorId },
      });
      state.secondTaskId = second.data.data.id;
      assert.equal((await request(`/api/v1/tasks/${state.taskId}`, { token: state.executorToken })).response.status, 200);
      const list = await request(`/api/v1/boards/${state.boardId}/tasks?limit=1&offset=0`, { token: state.executorToken });
      assert.equal(list.data.data.length, 1);
      assert.equal(String(list.data.data[0].id), String(state.taskId));
    });

    await t.test('executor changes the assigned task status and records time', async () => {
      const changed = await request(`/api/v1/tasks/${state.taskId}`, { method: 'PATCH', token: state.executorToken, body: { statusId: String(state.statuses[1].id) } });
      assert.equal(changed.response.status, 200);
      assert.equal(changed.data.data.statusId, String(state.statuses[1].id));
      const entry = await request(`/api/v1/tasks/${state.taskId}/time-entries`, { method: 'POST', token: state.executorToken, body: { minutes: 25, comment: 'Worked on the task' } });
      assert.equal(entry.response.status, 201);
      assert.equal(entry.data.data.minutes, 25);
      const entries = await request(`/api/v1/tasks/${state.taskId}/time-entries`, { token: state.managerToken });
      assert.equal(entries.data.data.length, 1);
    });

    await t.test('reject unauthorized task creation and unknown JSON properties', async () => {
      const denied = await request(`/api/v1/boards/${state.boardId}/tasks`, { method: 'POST', token: state.executorToken, body: { title: 'Denied', statusId: String(state.statuses[0].id) } });
      assert.equal(denied.response.status, 403);
      const malformed = await request(`/api/v1/boards/${state.boardId}/tasks`, { method: 'POST', token: state.managerToken, body: { title: 'Bad', statusId: '1', role: 'manager' } });
      assert.equal(malformed.response.status, 400);
      assert.equal(malformed.data.error.code, 'MALFORMED_JSON');
      const invalidJson = await request('/api/v1/auth/login', { method: 'POST', rawBody: '{' });
      assert.equal(invalidJson.response.status, 400);
      assert.equal(invalidJson.data.error.code, 'MALFORMED_JSON');
    });

    await t.test('manager deletes the task and board', async () => {
      assert.equal((await request(`/api/v1/tasks/${state.taskId}`, { method: 'DELETE', token: state.managerToken })).response.status, 204);
      assert.equal((await request(`/api/v1/tasks/${state.secondTaskId}`, { method: 'DELETE', token: state.managerToken })).response.status, 204);
      assert.equal((await request(`/api/v1/boards/${state.boardId}`, { method: 'DELETE', token: state.managerToken })).response.status, 204);
    });
  } finally {
    if (state.boardId) {
      await pool.query('DELETE FROM tasks WHERE status_id IN (SELECT id FROM statuses WHERE board_id=$1)', [state.boardId]);
      await pool.query('DELETE FROM boards WHERE id=$1', [state.boardId]);
    }
    await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [[managerEmail, executorEmail]]);
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
