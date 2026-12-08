export class AppError extends Error {
  constructor(status, code, message, details = undefined, domainKind = code) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.domainKind = domainKind;
  }
}

export const ErrInvalidInput = (message = 'Invalid request', details) => new AppError(400, 'INVALID_INPUT', message, details, 'ErrInvalidInput');
export const ErrNotFound = (message = 'Resource not found') => new AppError(404, 'NOT_FOUND', message, undefined, 'ErrNotFound');
export const ErrAlreadyExists = (message = 'Resource already exists') => new AppError(409, 'CONFLICT', message, undefined, 'ErrAlreadyExists');
export const ErrConflict = (message = 'Resource conflicts with existing data') => new AppError(409, 'CONFLICT', message, undefined, 'ErrConflict');
export const badRequest = ErrInvalidInput;
export const unauthorized = () => new AppError(401, 'UNAUTHORIZED', 'Authentication is required or the token is invalid');
export const forbidden = () => new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action');
export const notFound = ErrNotFound;
export const conflict = ErrConflict;
export const malformedJson = (message = 'Malformed JSON request body') => new AppError(400, 'MALFORMED_JSON', message);

export function mapDatabaseError(error) {
  if (error?.code === '23505') return ErrAlreadyExists('A resource with these values already exists');
  if (error?.code === '23503') return ErrConflict('The operation conflicts with related resources');
  if (error?.code === '23514' || error?.code === '23502' || error?.code === '22P02') return ErrInvalidInput('The data violates a database constraint');
  return error;
}
