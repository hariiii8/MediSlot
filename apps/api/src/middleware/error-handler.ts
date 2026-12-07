import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorDetail, ApiErrorResponse, ApiMeta, ErrorCode } from '@medislot/shared';
import { ZodError } from 'zod';
import type { AppLogger } from '../lib/logger.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: ReadonlyArray<ApiErrorDetail>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: ReadonlyArray<ApiErrorDetail>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function buildApiMeta(requestId: string): ApiMeta {
  return {
    requestId,
    timestamp: new Date().toISOString(),
    apiVersion: 'v1',
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

export function createErrorHandler(logger: AppLogger) {
  return (
    err: unknown,
    req: Request,
    res: Response<ApiErrorResponse>,
    _next: NextFunction,
  ): void => {
    const requestId = res.locals.requestId ? String(res.locals.requestId) : 'unknown';
    const meta = buildApiMeta(requestId);

    if (err instanceof AppError) {
      if (err.statusCode >= 500) {
        logger.error({ err, requestId, path: req.originalUrl }, err.message);
      } else {
        logger.warn({ code: err.code, requestId, path: req.originalUrl }, err.message);
      }

      res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
        meta,
      });
      return;
    }

    if (err instanceof ZodError) {
      const details: ApiErrorDetail[] = err.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      logger.warn({ requestId, path: req.originalUrl, details }, 'Request validation failed');

      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details,
        },
        meta,
      });
      return;
    }

    logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled server error');

    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
      meta,
    });
  };
}
