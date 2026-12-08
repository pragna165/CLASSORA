export type BackendErrorCode =
  | 'VALIDATION_ERROR'
  | 'CONFLICT_ERROR'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'DUPLICATE_RESOURCE'
  | 'DATABASE_ERROR'
  | 'CONFIGURATION_ERROR';

export class BackendError extends Error {
  public readonly code: BackendErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: BackendErrorCode,
    message: string,
    statusCode: number,
    details?: unknown
  ) {
    super(message);
    this.name = 'BackendError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('VALIDATION_ERROR', message, 400, details);
    this.name = 'ValidationError';
  }
}

export class ConflictError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('CONFLICT_ERROR', message, 409, details);
    this.name = 'ConflictError';
  }
}

export class DuplicateResourceError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('DUPLICATE_RESOURCE', message, 409, details);
    this.name = 'DuplicateResourceError';
  }
}

export class NotFoundError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('NOT_FOUND', message, 404, details);
    this.name = 'NotFoundError';
  }
}

export class ForbiddenError extends BackendError {
  constructor(message = 'Insufficient permissions for this operation.', details?: unknown) {
    super('FORBIDDEN', message, 403, details);
    this.name = 'ForbiddenError';
  }
}

export class UnauthorizedError extends BackendError {
  constructor(message = 'Authentication context is required.', details?: unknown) {
    super('UNAUTHORIZED', message, 401, details);
    this.name = 'UnauthorizedError';
  }
}

export class DatabaseError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('DATABASE_ERROR', message, 500, details);
    this.name = 'DatabaseError';
  }
}

export class ConfigurationError extends BackendError {
  constructor(message: string, details?: unknown) {
    super('CONFIGURATION_ERROR', message, 500, details);
    this.name = 'ConfigurationError';
  }
}

export interface SerializedBackendError {
  code: BackendErrorCode;
  message: string;
  statusCode: number;
  details?: unknown;
}

export type ServiceResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: SerializedBackendError };

export function toServiceError(err: unknown): { ok: false; error: SerializedBackendError } {
  if (err instanceof BackendError) {
    return {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        statusCode: err.statusCode,
        details: err.details,
      },
    };
  }
  if (err instanceof Error) {
    return {
      ok: false,
      error: {
        code: 'DATABASE_ERROR',
        message: err.message,
        statusCode: 500,
      },
    };
  }
  return {
    ok: false,
    error: {
      code: 'DATABASE_ERROR',
      message: 'Unexpected backend error occurred.',
      statusCode: 500,
    },
  };
}

export async function executeServiceAction<T>(
  fn: () => Promise<T>
): Promise<ServiceResponse<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    return toServiceError(err);
  }
}
