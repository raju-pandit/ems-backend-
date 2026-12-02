import { ZodError } from 'zod';

// Custom operational HTTP error with explicit status code
export class ApiError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

// 404 Not Found handler for unmatched routes
export const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// Centralized error handler (omits stack traces in production)
export const errorHandler = (err, _req, res, _next) => {
  let statusCode =
    err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';
  let details = err.details || undefined;
  let fieldErrors;

  // Malformed JSON payload
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON request payload.';
  }

  // Zod schema validation failure
  if (err instanceof ZodError || err.name === 'ZodError') {
    statusCode = 400;
    const issues = Array.isArray(err.issues) ? err.issues : [];
    message = issues[0]?.message || 'Validation failed.';
    details = issues.map((issue) => issue.message);
    fieldErrors = {};
    for (const issue of issues) {
      const key = issue.path?.join('.');
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
  }

  // Invalid MongoDB ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'resource'} ID format.`;
  }

  // Mongoose schema validation failure
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const errs = Object.values(err.errors || {}).map((e) => e.message);
    message = errs[0] || 'Validation failed.';
    details = errs;
  }

  // MongoDB duplicate key (e.g. unique email constraint)
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateFields = Object.keys(err.keyPattern || err.keyValue || {});
    if (duplicateFields.includes('email')) {
      message = 'An employee with this email already exists.';
    } else {
      message = `Duplicate value for ${duplicateFields.join(', ') || 'unique field'}.`;
    }
  }

  const responsePayload = {
    success: false,
    message,
    ...(details ? { details } : {}),
    ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
    ...(process.env.NODE_ENV !== 'production' && err.stack ? { stack: err.stack } : {}),
  };

  res.status(statusCode).json(responsePayload);
};
