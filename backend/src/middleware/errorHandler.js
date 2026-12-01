import { AppError, sendError } from '../utils/response.js';

export function notFoundHandler(req, res) {
  return sendError(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.errors);
  }

  // Malformed JSON request payload
  if (err?.type === 'entity.parse.failed') {
    return sendError(res, 'Malformed JSON request body', 400);
  }

  // Prisma known error codes
  if (err?.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : err.meta?.target || 'field';
    return sendError(res, `A record with this ${target} already exists`, 409);
  }

  if (err?.code === 'P2025') {
    return sendError(res, 'Requested record not found', 404);
  }

  if (err?.code === 'P2003') {
    return sendError(res, 'Operation blocked by related records', 409);
  }

  if (err?.code === 'P2020') {
    return sendError(res, 'Numeric value out of range', 400);
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[Unhandled Error]', err);
  }

  const exposeErrorDetails =
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

  return sendError(
    res,
    exposeErrorDetails ? err.message || 'Internal server error' : 'Internal server error',
    500
  );
}
