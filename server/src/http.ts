import type { ErrorRequestHandler, Response } from 'express';
import mongoose from 'mongoose';
import { z, ZodError } from 'zod';
import type { ApiErrorResponse, ApiResponse } from '../../shared/contracts';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function send<T>(
  res: Response,
  data: T,
  message = 'Operation completed successfully',
  status = 200,
) {
  const body: ApiResponse<T> = { success: true, message, data };
  res.status(status).json(body);
}

export function fail(
  res: Response,
  status: number,
  message: string,
  errors?: ApiErrorResponse['errors'],
) {
  const body: ApiErrorResponse = {
    success: false,
    message,
    ...(errors && { errors }),
  };
  res.status(status).json(body);
}

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) return next(error);
  if (error instanceof AppError) return fail(res, error.status, error.message);
  if (error instanceof ZodError) {
    return fail(
      res,
      400,
      'Validation failed',
      error.issues.map((issue) => ({
        field: issue.path.join('.') || 'request',
        message:
          issue.code === 'unrecognized_keys'
            ? 'Unexpected fields'
            : issue.message,
      })),
    );
  }
  if (
    error instanceof mongoose.mongo.MongoServerError &&
    error.code === 11000
  ) {
    return fail(
      res,
      409,
      'An application with that name or key already exists',
    );
  }
  if (
    error instanceof mongoose.mongo.MongoNetworkError ||
    error instanceof mongoose.mongo.MongoServerSelectionError
  ) {
    return fail(res, 503, 'Database unavailable');
  }
  const parserError = z.object({ type: z.string() }).safeParse(error);
  switch (parserError.data?.type) {
    case 'entity.too.large':
      return fail(res, 413, 'Request body exceeds 16 KB');
    case 'entity.parse.failed':
      return fail(res, 400, 'Malformed JSON');
    case 'encoding.unsupported':
    case 'charset.unsupported':
      return fail(res, 415, 'Unsupported request encoding');
  }
  console.error(
    'Unexpected API error',
    error instanceof Error ? error.name : 'Unknown error',
  );
  return fail(res, 500, 'Internal server error');
};
