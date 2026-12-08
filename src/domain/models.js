function requireText(value, field) {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError(`${field} must be a non-empty string`);
}

export class User {
  constructor({ id, name, email, passwordHash, createdAt }) {
    requireText(name, 'name');
    requireText(email, 'email');
    Object.assign(this, { id: id == null ? undefined : String(id), name, email, passwordHash, createdAt });
  }
  toJSON() {
    return { id: this.id, name: this.name, email: this.email, createdAt: this.createdAt };
  }
}

export class Board {
  constructor({ id, name, description = null, createdAt, role = undefined }) {
    requireText(name, 'name');
    Object.assign(this, { id: id == null ? undefined : String(id), name, description, createdAt, ...(role ? { role } : {}) });
  }
}

export class BoardMember {
  constructor({ id, boardId, userId, name, email, role }) {
    if (!['manager', 'executor'].includes(role)) throw new TypeError('role must be manager or executor');
    Object.assign(this, { id: id == null ? undefined : String(id), boardId: boardId == null ? undefined : String(boardId), userId: userId == null ? undefined : String(userId), name, email, role });
  }
}

export class Status {
  constructor({ id, boardId, name, position }) {
    requireText(name, 'name');
    if (!Number.isInteger(position) || position < 0) throw new TypeError('position must be a non-negative integer');
    Object.assign(this, { id: id == null ? undefined : String(id), boardId: boardId == null ? undefined : String(boardId), name, position });
  }
}

export class Task {
  constructor({ id, boardId, statusId, statusName, assigneeId = null, title, description = null, dueAt = null, createdAt, totalMinutes = undefined }) {
    requireText(title, 'title');
    Object.assign(this, {
      id: id == null ? undefined : String(id), boardId: boardId == null ? undefined : String(boardId),
      statusId: statusId == null ? undefined : String(statusId), statusName,
      assigneeId: assigneeId == null ? null : String(assigneeId), title, description, dueAt, createdAt,
      ...(totalMinutes === undefined ? {} : { totalMinutes }),
    });
  }
}

export class TimeEntry {
  constructor({ id, taskId, userId, userName, minutes, comment = null, createdAt }) {
    if (!Number.isInteger(minutes) || minutes < 1) throw new TypeError('minutes must be a positive integer');
    Object.assign(this, { id: id == null ? undefined : String(id), taskId: taskId == null ? undefined : String(taskId), userId: userId == null ? undefined : String(userId), userName, minutes, comment, createdAt });
  }
}

export const asUser = (row) => new User({ id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash ?? row.passwordHash, createdAt: row.createdAt ?? row.created_at });
export const asBoard = (row) => new Board({ id: row.id, name: row.name, description: row.description, createdAt: row.createdAt ?? row.created_at, role: row.role });
export const asBoardMember = (row) => new BoardMember({ id: row.id, boardId: row.boardId ?? row.board_id, userId: row.userId ?? row.user_id ?? row.id, name: row.name, email: row.email, role: row.role });
export const asStatus = (row) => new Status({ id: row.id, boardId: row.boardId ?? row.board_id, name: row.name, position: row.position });
export const asTask = (row) => new Task({ id: row.id, boardId: row.boardId ?? row.board_id, statusId: row.statusId ?? row.status_id, statusName: row.statusName ?? row.status_name, assigneeId: row.assigneeId ?? row.assignee_id, title: row.title, description: row.description, dueAt: row.dueAt ?? row.due_at, createdAt: row.createdAt ?? row.created_at, totalMinutes: row.totalMinutes ?? row.total_minutes });
export const asTimeEntry = (row) => new TimeEntry({ id: row.id, taskId: row.taskId ?? row.task_id, userId: row.userId ?? row.user_id, userName: row.userName ?? row.user_name, minutes: row.minutes, comment: row.comment, createdAt: row.createdAt ?? row.created_at });
