'use strict';

const { HttpError } = require('../utils/http-error');

function writeUnhandledErrorLog(error, req, status) {
  const entry = {
    level: 'error',
    timestamp: new Date().toISOString(),
    message: 'Unhandled backend request error',
    requestId: req.id || null,
    method: req.method,
    path: req.path,
    status,
    errorName: error && error.name ? error.name : 'Error',
    errorMessage: error && error.message ? error.message : String(error),
    stack: error && error.stack ? error.stack : null
  };

  // Always write to the backend process stderr. req.log is not guaranteed
  // to exist unless a logger middleware has explicitly been installed.
  try {
    process.stderr.write(JSON.stringify(entry) + '\n');
  } catch (loggingError) {
    process.stderr.write(
      '[backend-error] requestId=' + String(req.id || 'unknown') +
      ' method=' + String(req.method || 'unknown') +
      ' path=' + String(req.path || 'unknown') +
      ' message=' + String(error && error.message ? error.message : error) +
      '\n'
    );
    if (error && error.stack) process.stderr.write(String(error.stack) + '\n');
  }
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error instanceof HttpError ? error.status : (error.status === 400 && error.type === 'entity.parse.failed' ? 400 : 500);
  const code = error instanceof HttpError ? error.code : (status === 400 ? 'MALFORMED_JSON' : 'INTERNAL_ERROR');
  const message = error instanceof HttpError ? error.message : (status === 400 ? 'The JSON request body is malformed.' : 'An unexpected error occurred.');
  const details = error instanceof HttpError ? error.details : [];

  if (status >= 500) writeUnhandledErrorLog(error, req, status);

  res.status(status).json({ error: { code, message, details, requestId: req.id } });
}

module.exports = { errorHandler };
