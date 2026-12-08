import { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { BackendError, ValidationError, toServiceError } from '../../errors/BackendError';

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function requireObjectBody(req: Request, _res: Response, next: NextFunction): void {
  if (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return next(new ValidationError('Request body must be a JSON object.'));
  }
  return next();
}

export function notFoundApiHandler(req: Request, res: Response): void {
  res.status(404).json({
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message: `API endpoint ${req.method} ${req.originalUrl} was not found.`,
      statusCode: 404,
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof multer.MulterError) {
    const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5 MB limit.'
        : `File upload error: ${err.message}`;
    res.status(statusCode).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message,
        statusCode,
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON request body.',
        statusCode: 400,
      },
    });
    return;
  }

  if (err instanceof BackendError) {
    const serialized = toServiceError(err);
    res.status(err.statusCode).json(serialized);
    return;
  }

  const isProd = process.env.NODE_ENV === 'production';
  const fallbackMsg =
    !isProd && err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({
    ok: false,
    error: {
      code: 'DATABASE_ERROR',
      message: fallbackMsg,
      statusCode: 500,
    },
  });
}
