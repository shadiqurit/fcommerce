/**
 * Recursively converts BigInt and Prisma Decimal objects to JSON-safe primitives.
 */
export function serializeData(data) {
  if (data === null || data === undefined) return data;
  if (typeof data === 'bigint') return data.toString();
  if (data instanceof Date) return data.toISOString();
  if (typeof data === 'object') {
    // Prisma Decimal objects have toFixed()
    if (typeof data.toFixed === 'function') {
      return data.toFixed(2);
    }
    if (Array.isArray(data)) {
      return data.map(serializeData);
    }
    const out = {};
    for (const [k, v] of Object.entries(data)) {
      out[k] = serializeData(v);
    }
    return out;
  }
  return data;
}

export function sendSuccess(res, data = null, message = 'OK', statusCode = 200, meta = undefined) {
  const payload = {
    success: true,
    message,
    data: serializeData(data),
  };
  if (meta !== undefined) {
    payload.meta = serializeData(meta);
  }
  return res.status(statusCode).json(payload);
}

export function sendError(res, message = 'Internal server error', statusCode = 500, errors = undefined) {
  const payload = {
    success: false,
    message,
  };
  if (errors !== undefined) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

export class AppError extends Error {
  constructor(message, statusCode = 400, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function parseBigIntId(value, label = 'ID') {
  if (value === null || value === undefined || value === '') {
    throw new AppError(`Invalid ${label}`, 400);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return BigInt(str);
}
