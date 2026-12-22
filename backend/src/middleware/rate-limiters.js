'use strict';

const { rateLimit } = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again later.' } }
});

// Refresh is a normal session-maintenance operation and may run after browser reloads.
// Keep it separately bounded so it cannot consume the interactive login-attempt budget.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'REFRESH_RATE_LIMITED', message: 'Too many session refresh requests. Please wait briefly and retry.' } }
});

const publicApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

module.exports = { authLimiter, refreshLimiter, publicApiLimiter };
