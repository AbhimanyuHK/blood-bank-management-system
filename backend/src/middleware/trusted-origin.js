'use strict';

const { env } = require('../config/env');
const { HttpError } = require('../utils/http-error');

function trustedOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin && env.NODE_ENV !== 'production') return next();
  if (!origin || !env.corsOrigins.includes(origin)) {
    return next(new HttpError(403, 'ORIGIN_NOT_ALLOWED', 'The request origin is not allowed.'));
  }
  next();
}

module.exports = { trustedOrigin };
