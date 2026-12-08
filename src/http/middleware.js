import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError, mapDatabaseError, malformedJson, unauthorized } from '../domain/errors.js';

export function requestContext(req, res, next) {
  const candidate = req.get('x-request-id');
  req.id = candidate && /^[A-Za-z0-9._:-]{1,128}$/.test(candidate) ? candidate : randomUUID();
  res.setHeader('X-Request-ID', req.id);
  next();
}

export function authenticate(secret) {
  return (req, _res, next) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized());
    try {
      const claims = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'taskflow' });
      if (typeof claims !== 'object' || !claims.sub) return next(unauthorized());
      req.user = { id: String(claims.sub) };
      return next();
    } catch {
      return next(unauthorized());
    }
  };
}

export function errorHandler(logger) {
  return (error, req, res, _next) => {
    const mapped = error?.type === 'entity.parse.failed'
      ? malformedJson()
      : mapDatabaseError(error);
    if (!(mapped instanceof AppError)) {
      logger.error({ err: mapped, requestId: req.id }, 'Unhandled request error');
    }
    const status = mapped instanceof AppError ? mapped.status : 500;
    const body = {
      error: {
        code: mapped instanceof AppError ? mapped.code : 'INTERNAL_ERROR',
        message: mapped instanceof AppError ? mapped.message : 'An unexpected error occurred',
        requestId: req.id,
        ...(mapped instanceof AppError && mapped.details ? { details: mapped.details } : {}),
      },
    };
    res.status(status).json(body);
  };
}

export function routeNotFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
}
