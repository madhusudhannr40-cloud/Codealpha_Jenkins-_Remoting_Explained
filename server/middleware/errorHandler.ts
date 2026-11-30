import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  statusCode: number;
  details?: string;

  constructor(statusCode: number, message: string, details?: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function parsePositiveId(raw: string | string[] | undefined, label = 'ID'): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) {
    throw new AppError(400, `Invalid ${label}: must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new AppError(400, `Invalid ${label}: must be a positive integer.`);
  }
  return parsed;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }

  const sqliteErr = err as { code?: string; message?: string };
  if (sqliteErr && typeof sqliteErr.code === 'string') {
    if (sqliteErr.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'A record with that unique name already exists.' });
      return;
    }
    if (sqliteErr.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      res.status(400).json({ error: 'Referenced resource does not exist.' });
      return;
    }
  }

  console.error('[Server Error]', err);
  res.status(500).json({ error: 'Internal server error.' });
}
