'use strict';

const { HttpError } = require('../utils/http-error');

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error instanceof HttpError ? error.status : (error.status === 400 && error.type === 'entity.parse.failed' ? 400 : 500);
  const code = error instanceof HttpError ? error.code : (status === 400 ? 'MALFORMED_JSON' : 'INTERNAL_ERROR');
  const message = error instanceof HttpError ? error.message : (status === 400 ? 'The JSON request body is malformed.' : 'An unexpected error occurred.');
  const details = error instanceof HttpError ? error.details : [];
  if (status >= 500) req.log?.error?.({ err: error, requestId: req.id }, 'Unhandled request error');
  res.status(status).json({ error: { code, message, details, requestId: req.id } });
}

module.exports = { errorHandler };
