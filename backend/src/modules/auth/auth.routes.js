'use strict';

const express = require('express');
const { registerSchema, loginSchema } = require('./auth.schemas');
const service = require('./auth.service');
const { validate } = require('../../middleware/validate');
const { asyncHandler } = require('../../utils/async-handler');
const { authLimiter, refreshLimiter } = require('../../middleware/rate-limiters');
const { authenticate } = require('../../middleware/authenticate');
const { trustedOrigin } = require('../../middleware/trusted-origin');
const router = express.Router();

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  const result = await service.register(req.body);
  res.status(201).json({ data: result, meta: { requestId: req.id } });
}));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  const result = await service.login(req.body);
  res.cookie(service.REFRESH_COOKIE, result.refreshToken, service.cookieOptions());
  res.status(200).json({ data: { accessToken: result.accessToken, tokenType: 'Bearer' }, meta: { requestId: req.id } });
}));
router.post('/refresh', refreshLimiter, trustedOrigin, asyncHandler(async (req, res) => {
  const result = await service.rotateRefreshToken(req.cookies?.[service.REFRESH_COOKIE]);
  res.cookie(service.REFRESH_COOKIE, result.refreshToken, service.cookieOptions());
  res.status(200).json({ data: { accessToken: result.accessToken, tokenType: 'Bearer' }, meta: { requestId: req.id } });
}));
router.post('/logout', trustedOrigin, asyncHandler(async (req, res) => {
  await service.logout(req.cookies?.[service.REFRESH_COOKIE]);
  res.clearCookie(service.REFRESH_COOKIE, { ...service.cookieOptions(), maxAge: undefined });
  res.status(204).end();
}));
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const identity = await service.getIdentity(req.auth.userId);
  res.status(200).json({ data: identity, meta: { requestId: req.id } });
}));
module.exports = { authRoutes: router };
