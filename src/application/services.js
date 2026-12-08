import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { conflict, forbidden, notFound, unauthorized } from '../domain/errors.js';
import { inTransaction } from '../infrastructure/database.js';

export class AuthService {
  constructor(users, { jwtSecret, jwtTtl }) { this.users = users; this.jwtSecret = jwtSecret; this.jwtTtl = jwtTtl; }
  async register(input) {
    const passwordHash = await bcrypt.hash(input.password, 12);
    return this.users.create({ name: input.name, email: input.email, passwordHash });
  }
  async login({ email, password }) {
    const user = await this.users.getByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw unauthorized();
    const accessToken = jwt.sign({}, this.jwtSecret, { subject: String(user.id), issuer: 'taskflow', expiresIn: this.jwtTtl, algorithm: 'HS256' });
    return { accessToken, tokenType: 'Bearer', expiresIn: this.jwtTtl, user: { id: String(user.id), name: user.name, email: user.email } };
  }
}

export class BoardService {
  constructor({ pool, boards }) { this.pool = pool; this.boards = boards; }
  async create(userId, input) {
    return inTransaction(this.pool, (client) => this.boards.create(input, userId, client));
  }
  list(userId, { limit = 50, offset = 0 } = {}) { return this.boards.listForUser(userId, limit, offset); }
  async get(boardId, userId) {
    const { board, role } = await this.requireBoardRole(boardId, userId);
    return { ...board, role };
  }
  async update(boardId, userId, input) {
    const { role } = await this.requireBoardRole(boardId, userId);
    if (role !== 'manager') throw forbidden();
    const updated = await this.boards.update(boardId, input);
    if (!updated) throw notFound('Board not found');
    return updated;
  }
  async delete(boardId, userId) {
    const { role } = await this.requireBoardRole(boardId, userId);
    if (role !== 'manager') throw forbidden();
    if (!(await this.boards.delete(boardId))) throw notFound('Board not found');
  }
  async requireBoardRole(boardId, userId) {
    const board = await this.boards.getById(boardId);
    if (!board) throw notFound('Board not found');
    const role = await this.boards.roleFor(boardId, userId);
    if (!role) throw forbidden();
    return { board, role };
  }
  async addMember(boardId, userId, input) {
    const { role } = await this.requireBoardRole(boardId, userId);
    if (role !== 'manager') throw forbidden();
    const member = await this.boards.findMemberByEmail(boardId, input.email);
    if (!member) throw notFound('User not found; the user must register first');
    if (member.role) throw conflict('User is already a member of this board');
    return this.boards.addMember(boardId, member.id, input.role);
  }
  async listMembers(boardId, userId) {
    await this.requireBoardRole(boardId, userId);
    return this.boards.listMembers(boardId);
  }
  async createStatus(boardId, userId, input) {
    const { role } = await this.requireBoardRole(boardId, userId);
    if (role !== 'manager') throw forbidden();
    return this.boards.createStatus(boardId, input);
  }
  async listStatuses(boardId, userId) {
    await this.requireBoardRole(boardId, userId);
    return this.boards.listStatuses(boardId);
  }
}

export class TaskService {
  constructor({ boards, tasks, timeEntries }) { this.boards = boards; this.tasks = tasks; this.timeEntries = timeEntries; }
  async list(boardId, actorId, { limit = 50, offset = 0 } = {}) {
    const { role } = await this.boards.requireBoardRole(boardId, actorId);
    return this.tasks.listByBoard(boardId, role === 'executor' ? actorId : null, limit, offset);
  }
  async get(taskId, actorId) {
    const task = await this.tasks.getById(taskId);
    if (!task) throw notFound('Task not found');
    const { role } = await this.boards.requireBoardRole(task.boardId, actorId);
    if (role === 'executor' && String(task.assigneeId) !== String(actorId)) throw notFound('Task not found');
    return task;
  }
  async create(boardId, actorId, input) {
    const { role } = await this.boards.requireBoardRole(boardId, actorId);
    if (role !== 'manager') throw forbidden();
    const status = await this.tasks.findStatus(input.statusId);
    if (!status || String(status.boardId) !== String(boardId)) throw notFound('Status not found on this board');
    if (input.assigneeId && !(await this.tasks.isMember(boardId, input.assigneeId))) throw conflict('Assignee must be a member of the board');
    return this.tasks.create(input);
  }
  async update(taskId, actorId, input) {
    const task = await this.tasks.getById(taskId);
    if (!task) throw notFound('Task not found');
    const { role } = await this.boards.requireBoardRole(task.boardId, actorId);
    const isAssignedExecutor = role === 'executor' && String(task.assigneeId) === String(actorId);
    if (role !== 'manager' && !isAssignedExecutor) throw forbidden();
    if (role === 'executor' && Object.keys(input).some((key) => key !== 'statusId')) throw forbidden();
    if (input.statusId) {
      const status = await this.tasks.findStatus(input.statusId);
      if (!status || String(status.boardId) !== String(task.boardId)) throw conflict('New status must belong to the same board');
    }
    if (input.assigneeId && !(await this.tasks.isMember(task.boardId, input.assigneeId))) throw conflict('Assignee must be a member of the board');
    return this.tasks.update(taskId, input);
  }
  async delete(taskId, actorId) {
    const task = await this.tasks.getById(taskId);
    if (!task) throw notFound('Task not found');
    const { role } = await this.boards.requireBoardRole(task.boardId, actorId);
    if (role !== 'manager') throw forbidden();
    if (!(await this.tasks.delete(taskId))) throw notFound('Task not found');
  }
  async listTime(taskId, actorId) {
    await this.get(taskId, actorId);
    return this.timeEntries.listForTask(taskId);
  }
  async addTime(taskId, actorId, input) {
    const task = await this.tasks.getById(taskId);
    if (!task) throw notFound('Task not found');
    const { role } = await this.boards.requireBoardRole(task.boardId, actorId);
    if (role !== 'executor' || String(task.assigneeId) !== String(actorId)) throw forbidden();
    return this.timeEntries.create({ taskId, userId: actorId, ...input });
  }
}
