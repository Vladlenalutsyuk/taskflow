import { asBoard, asBoardMember, asStatus, asTask, asTimeEntry, asUser } from '../domain/models.js';
import { notFound } from '../domain/errors.js';

export class UserRepository {
  constructor(db) { this.db = db; }
  async create({ name, email, passwordHash }) {
    const { rows } = await this.db.query(
      'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email,created_at',
      [name, email, passwordHash],
    );
    return asUser(rows[0]);
  }
  async getByEmail(email) {
    const { rows } = await this.db.query('SELECT id,name,email,password_hash,created_at FROM users WHERE email=$1', [email]);
    return rows[0] ? asUser(rows[0]) : null;
  }
  async getById(id) {
    const { rows } = await this.db.query('SELECT id,name,email,created_at FROM users WHERE id=$1', [id]);
    if (!rows[0]) throw notFound('User not found');
    return asUser(rows[0]);
  }
  async list(limit = 50, offset = 0) {
    const { rows } = await this.db.query(
      'SELECT id,name,email,created_at AS "createdAt" FROM users ORDER BY id LIMIT $1 OFFSET $2',
      [limit, offset],
    );
    return rows.map(asUser);
  }
  async update(id, { name, email }) {
    const { rows } = await this.db.query(
      'UPDATE users SET name=COALESCE($1,name), email=COALESCE($2,email) WHERE id=$3 RETURNING id,name,email,created_at AS "createdAt"',
      [name ?? null, email ?? null, id],
    );
    if (!rows[0]) throw notFound('User not found');
    return asUser(rows[0]);
  }
  async delete(id) {
    const { rowCount } = await this.db.query('DELETE FROM users WHERE id=$1', [id]);
    if (!rowCount) throw notFound('User not found');
    return true;
  }
}

export class BoardRepository {
  constructor(db) { this.db = db; }
  async create({ name, description }, managerId, database = this.db) {
    const { rows } = await database.query(
      'INSERT INTO boards(name,description) VALUES ($1,$2) RETURNING id,name,description,created_at AS "createdAt"',
      [name, description ?? null],
    );
    const board = asBoard(rows[0]);
    await database.query('INSERT INTO board_members(board_id,user_id,role) VALUES ($1,$2,\'manager\')', [board.id, managerId]);
    const defaults = ['К выполнению', 'В работе', 'Готово'];
    for (const [position, statusName] of defaults.entries()) {
      await database.query('INSERT INTO statuses(board_id,name,position) VALUES ($1,$2,$3)', [board.id, statusName, position]);
    }
    return board;
  }
  async listForUser(userId, limit = 50, offset = 0) {
    const { rows } = await this.db.query(
      `SELECT b.id,b.name,b.description,b.created_at AS "createdAt",bm.role
       FROM boards b JOIN board_members bm ON bm.board_id=b.id
       WHERE bm.user_id=$1 ORDER BY b.id LIMIT $2 OFFSET $3`, [userId, limit, offset],
    );
    return rows.map(asBoard);
  }
  async getById(id) {
    const { rows } = await this.db.query('SELECT id,name,description,created_at AS "createdAt" FROM boards WHERE id=$1', [id]);
    if (!rows[0]) throw notFound('Board not found');
    return asBoard(rows[0]);
  }
  async update(id, values) {
    const columns = { name: 'name', description: 'description' };
    const entries = Object.entries(values).filter(([key]) => columns[key]);
    const params = entries.map(([, value]) => value);
    const assignments = entries.map(([key], index) => `${columns[key]}=$${index + 1}`);
    params.push(id);
    const { rows } = await this.db.query(
      `UPDATE boards SET ${assignments.join(', ')} WHERE id=$${params.length}
       RETURNING id,name,description,created_at AS "createdAt"`, params,
    );
    if (!rows[0]) throw notFound('Board not found');
    return asBoard(rows[0]);
  }
  async delete(id) {
    const { rowCount } = await this.db.query('DELETE FROM boards WHERE id=$1', [id]);
    if (!rowCount) throw notFound('Board not found');
    return true;
  }
  async roleFor(boardId, userId) {
    const { rows } = await this.db.query('SELECT role FROM board_members WHERE board_id=$1 AND user_id=$2', [boardId, userId]);
    return rows[0]?.role ?? null;
  }
  async findMemberByEmail(boardId, email) {
    const { rows } = await this.db.query(
      'SELECT u.id,u.name,u.email,bm.role FROM users u LEFT JOIN board_members bm ON bm.user_id=u.id AND bm.board_id=$1 WHERE u.email=$2',
      [boardId, email],
    );
    return rows[0] ? { id: String(rows[0].id), name: rows[0].name, email: rows[0].email, role: rows[0].role ?? null } : null;
  }
  async addMember(boardId, userId, role) {
    const { rows } = await this.db.query(
      'INSERT INTO board_members(board_id,user_id,role) VALUES ($1,$2,$3) RETURNING id,board_id AS "boardId",user_id AS "userId",role',
      [boardId, userId, role],
    );
    return asBoardMember(rows[0]);
  }
  async listMembers(boardId) {
    const { rows } = await this.db.query(
      `SELECT bm.id,bm.board_id AS "boardId",bm.user_id AS "userId",u.name,u.email,bm.role FROM board_members bm
       JOIN users u ON u.id=bm.user_id WHERE bm.board_id=$1 ORDER BY u.id`, [boardId],
    );
    return rows.map(asBoardMember);
  }
  async listStatuses(boardId) {
    const { rows } = await this.db.query('SELECT id,board_id AS "boardId",name,position FROM statuses WHERE board_id=$1 ORDER BY position', [boardId]);
    return rows.map(asStatus);
  }
  async createStatus(boardId, { name, position }) {
    const { rows } = await this.db.query(
      'INSERT INTO statuses(board_id,name,position) VALUES ($1,$2,$3) RETURNING id,board_id AS "boardId",name,position',
      [boardId, name, position],
    );
    return asStatus(rows[0]);
  }
}

export class TaskRepository {
  constructor(db) { this.db = db; }
  async findStatus(statusId) {
    const { rows } = await this.db.query('SELECT id,board_id AS "boardId",name,position FROM statuses WHERE id=$1', [statusId]);
    return rows[0] ? asStatus(rows[0]) : null;
  }
  async isMember(boardId, userId) {
    const { rowCount } = await this.db.query('SELECT 1 FROM board_members WHERE board_id=$1 AND user_id=$2', [boardId, userId]);
    return rowCount > 0;
  }
  async listByBoard(boardId, assigneeId = null, limit = 50, offset = 0) {
    const { rows } = await this.db.query(
      `SELECT t.id,s.board_id AS "boardId",t.status_id AS "statusId",s.name AS "statusName",t.assignee_id AS "assigneeId",
              t.title,t.description,t.due_at AS "dueAt",t.created_at AS "createdAt",
              COALESCE(SUM(te.minutes),0)::int AS "totalMinutes"
       FROM tasks t JOIN statuses s ON s.id=t.status_id
       LEFT JOIN time_entries te ON te.task_id=t.id
       WHERE s.board_id=$1 AND ($2::bigint IS NULL OR t.assignee_id=$2)
       GROUP BY t.id,s.board_id,s.name ORDER BY t.id LIMIT $3 OFFSET $4`, [boardId, assigneeId, limit, offset],
    );
    return rows.map(asTask);
  }
  async getById(id) {
    const { rows } = await this.db.query(
      `SELECT t.id,s.board_id AS "boardId",t.status_id AS "statusId",s.name AS "statusName",t.assignee_id AS "assigneeId",
              t.title,t.description,t.due_at AS "dueAt",t.created_at AS "createdAt",
              COALESCE(SUM(te.minutes),0)::int AS "totalMinutes"
       FROM tasks t JOIN statuses s ON s.id=t.status_id
       LEFT JOIN time_entries te ON te.task_id=t.id
       WHERE t.id=$1 GROUP BY t.id,s.board_id,s.name`, [id],
    );
    if (!rows[0]) throw notFound('Task not found');
    return asTask(rows[0]);
  }
  async create({ statusId, assigneeId, title, description, dueAt }) {
    const { rows } = await this.db.query(
      `INSERT INTO tasks(status_id,assignee_id,title,description,due_at)
       VALUES ($1,$2,$3,$4,$5) RETURNING id,status_id AS "statusId",assignee_id AS "assigneeId",title,description,due_at AS "dueAt",created_at AS "createdAt"`,
      [statusId, assigneeId ?? null, title, description ?? null, dueAt ?? null],
    );
    return asTask(rows[0]);
  }
  async update(id, values) {
    const columns = { title: 'title', description: 'description', statusId: 'status_id', assigneeId: 'assignee_id', dueAt: 'due_at' };
    const entries = Object.entries(values).filter(([key]) => columns[key]);
    const params = entries.map(([, value]) => value);
    const assignments = entries.map(([key], index) => `${columns[key]}=$${index + 1}`);
    params.push(id);
    const { rows } = await this.db.query(
      `UPDATE tasks SET ${assignments.join(', ')} WHERE id=$${params.length}
       RETURNING id,status_id AS "statusId",assignee_id AS "assigneeId",title,description,due_at AS "dueAt",created_at AS "createdAt"`, params,
    );
    if (!rows[0]) throw notFound('Task not found');
    return asTask(rows[0]);
  }
  async delete(id) {
    const { rowCount } = await this.db.query('DELETE FROM tasks WHERE id=$1', [id]);
    if (!rowCount) throw notFound('Task not found');
    return true;
  }
}

export class TimeEntryRepository {
  constructor(db) { this.db = db; }
  async create({ taskId, userId, minutes, comment }) {
    const { rows } = await this.db.query(
      'INSERT INTO time_entries(task_id,user_id,minutes,comment) VALUES ($1,$2,$3,$4) RETURNING id,task_id AS "taskId",user_id AS "userId",minutes,comment,created_at AS "createdAt"',
      [taskId, userId, minutes, comment ?? null],
    );
    return asTimeEntry(rows[0]);
  }
  async listForTask(taskId) {
    const { rows } = await this.db.query(
      `SELECT te.id,te.task_id AS "taskId",te.user_id AS "userId",u.name AS "userName",te.minutes,te.comment,te.created_at AS "createdAt"
       FROM time_entries te JOIN users u ON u.id=te.user_id WHERE te.task_id=$1 ORDER BY te.created_at,te.id`, [taskId],
    );
    return rows.map(asTimeEntry);
  }
}
