import express from 'express';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthService, BoardService, TaskService } from './application/services.js';
import { createPool, pingDatabase } from './infrastructure/database.js';
import { BoardRepository, TaskRepository, TimeEntryRepository, UserRepository } from './infrastructure/repositories.js';
import { errorHandler, authenticate, requestContext, routeNotFound } from './http/middleware.js';
import { boardPatchSchema, boardSchema, idSchema, listQuerySchema, loginSchema, memberSchema, parse, registerSchema, statusSchema, taskCreateSchema, taskPatchSchema, timeEntrySchema } from './http/validation.js';
import { notFound } from './domain/errors.js';

const root = fileURLToPath(new URL('..', import.meta.url));

export function createApp({ config, pool = createPool(config.databaseUrl), logger }) {
  // `pg.Pool` emits `error` when an idle connection is terminated by PostgreSQL.
  // Handle it so a database outage does not crash the API process; readiness
  // checks can then report HTTP 503 until the database becomes available.
  pool.on?.('error', (error) => logger.error({ err: error }, 'Unexpected PostgreSQL pool error'));
  const users = new UserRepository(pool);
  const boardRepository = new BoardRepository(pool);
  const boards = new BoardService({ pool, boards: boardRepository });
  const tasks = new TaskRepository(pool);
  const timeEntries = new TimeEntryRepository(pool);
  const taskService = new TaskService({ boards, tasks, timeEntries });
  const auth = new AuthService(users, { jwtSecret: config.jwtSecret, jwtTtl: config.jwtTtl });
  const app = express();
  app.disable('x-powered-by');
  app.use(requestContext);
  app.use(pinoHttp({
    logger,
    genReqId: (req) => req.id,
    customProps: (req) => ({ requestId: req.id }),
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'],
  }));
  app.use(express.json({ limit: '100kb', strict: true }));

  const healthHandler = async (_req, res) => {
    const healthy = await pingDatabase(pool);
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'UP' : 'DOWN', database: healthy ? 'UP' : 'DOWN', service: 'taskflow' });
  };
  app.get('/health', healthHandler);
  app.get('/openapi.yaml', (_req, res) => res.type('text/yaml').send(readFileSync(join(root, 'docs', 'openapi.yaml'), 'utf8')));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerOptions: { url: '/openapi.yaml' }, customSiteTitle: 'TaskFlow API' }));

  const api = express.Router();
  api.get('/health', healthHandler);
  api.post('/auth/register', async (req, res) => {
    const input = parse(registerSchema, req.body);
    const user = await auth.register(input);
    res.status(201).json({ data: { id: String(user.id), name: user.name, email: user.email, createdAt: user.createdAt } });
  });
  api.post('/auth/login', async (req, res) => {
    res.json({ data: await auth.login(parse(loginSchema, req.body)) });
  });

  api.use(authenticate(config.jwtSecret));
  api.get('/me', async (req, res) => {
    const user = await users.getById(req.user.id);
    if (!user) throw notFound('User not found');
    res.json({ data: { id: String(user.id), name: user.name, email: user.email, createdAt: user.createdAt } });
  });

  api.get('/boards', async (req, res) => res.json({ data: await boards.list(req.user.id, parse(listQuerySchema, req.query)) }));
  api.post('/boards', async (req, res) => {
    const board = await boards.create(req.user.id, parse(boardSchema, req.body));
    res.status(201).location(`/api/v1/boards/${board.id}`).json({ data: board });
  });
  api.get('/boards/:boardId', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.json({ data: await boards.get(boardId, req.user.id) });
  });
  api.patch('/boards/:boardId', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.json({ data: await boards.update(boardId, req.user.id, parse(boardPatchSchema, req.body)) });
  });
  api.delete('/boards/:boardId', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    await boards.delete(boardId, req.user.id);
    res.status(204).end();
  });
  api.get('/boards/:boardId/members', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.json({ data: await boards.listMembers(boardId, req.user.id) });
  });
  api.post('/boards/:boardId/members', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    const member = await boards.addMember(boardId, req.user.id, parse(memberSchema, req.body));
    res.status(201).json({ data: member });
  });
  api.get('/boards/:boardId/statuses', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.json({ data: await boards.listStatuses(boardId, req.user.id) });
  });
  api.post('/boards/:boardId/statuses', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.status(201).json({ data: await boards.createStatus(boardId, req.user.id, parse(statusSchema, req.body)) });
  });
  api.get('/boards/:boardId/tasks', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    res.json({ data: await taskService.list(boardId, req.user.id, parse(listQuerySchema, req.query)) });
  });
  api.post('/boards/:boardId/tasks', async (req, res) => {
    const boardId = parse(idSchema, req.params.boardId);
    const task = await taskService.create(boardId, req.user.id, parse(taskCreateSchema, req.body));
    res.status(201).location(`/api/v1/tasks/${task.id}`).json({ data: task });
  });
  api.get('/tasks/:taskId', async (req, res) => {
    const taskId = parse(idSchema, req.params.taskId);
    res.json({ data: await taskService.get(taskId, req.user.id) });
  });
  api.patch('/tasks/:taskId', async (req, res) => {
    const taskId = parse(idSchema, req.params.taskId);
    res.json({ data: await taskService.update(taskId, req.user.id, parse(taskPatchSchema, req.body)) });
  });
  api.delete('/tasks/:taskId', async (req, res) => {
    const taskId = parse(idSchema, req.params.taskId);
    await taskService.delete(taskId, req.user.id);
    res.status(204).end();
  });
  api.get('/tasks/:taskId/time-entries', async (req, res) => {
    const taskId = parse(idSchema, req.params.taskId);
    res.json({ data: await taskService.listTime(taskId, req.user.id) });
  });
  api.post('/tasks/:taskId/time-entries', async (req, res) => {
    const taskId = parse(idSchema, req.params.taskId);
    const entry = await taskService.addTime(taskId, req.user.id, parse(timeEntrySchema, req.body));
    res.status(201).json({ data: entry });
  });

  app.use('/api/v1', api);
  app.use(routeNotFound);
  app.use(errorHandler(logger));
  return { app, pool };
}
