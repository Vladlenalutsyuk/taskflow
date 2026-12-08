import test from 'node:test';
import assert from 'node:assert/strict';
import { TaskService } from '../../src/application/services.js';

function makeService({ role = 'manager', statusBoard = '10', assigneeMember = true, task = null } = {}) {
  const boardService = {
    requireBoardRole: async () => ({ board: { id: '10' }, role }),
  };
  const taskRepo = {
    findStatus: async () => ({ id: '20', boardId: statusBoard }),
    isMember: async () => assigneeMember,
    getById: async () => task,
    create: async (value) => ({ id: '31', ...value }),
    update: async (id, value) => ({ id, ...value }),
  };
  const timeEntries = { create: async (value) => value, listForTask: async () => [] };
  return new TaskService({ boards: boardService, tasks: taskRepo, timeEntries });
}

test('manager can create a task on a status from the same board', async () => {
  const service = makeService();
  const result = await service.create('10', '1', { title: 'Build API', statusId: '20' });
  assert.equal(result.title, 'Build API');
});

test('executor cannot create a task', async () => {
  const service = makeService({ role: 'executor' });
  await assert.rejects(() => service.create('10', '1', { title: 'Build API', statusId: '20' }), { status: 403 });
});

test('task status must belong to the same board', async () => {
  const service = makeService({ statusBoard: '99' });
  await assert.rejects(() => service.create('10', '1', { title: 'Build API', statusId: '20' }), { status: 404 });
});

test('assignee must be a board member', async () => {
  const service = makeService({ assigneeMember: false });
  await assert.rejects(() => service.create('10', '1', { title: 'Build API', statusId: '20', assigneeId: '2' }), { status: 409 });
});

test('assigned executor may only change task status', async () => {
  const task = { id: '31', boardId: '10', assigneeId: '2' };
  const service = makeService({ role: 'executor', task });
  await assert.rejects(() => service.update('31', '2', { title: 'Changed' }), { status: 403 });
});
