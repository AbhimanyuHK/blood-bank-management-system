'use strict';

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

function createAccessToken(user) {
  return jwt.sign(
    { uid: String(user.id), sid: user.sessionId },
    env.JWT_ACCESS_SECRET,
    { subject: user.publicId, issuer: 'blood-bank-api', audience: 'blood-bank-clients', expiresIn: env.JWT_ACCESS_TTL }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'blood-bank-api',
    audience: 'blood-bank-clients'
  });
}

function createRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createSessionId() {
  return crypto.randomUUID();
}

module.exports = { createAccessToken, verifyAccessToken, createRefreshToken, hashToken, createSessionId };
