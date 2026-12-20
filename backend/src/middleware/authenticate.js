'use strict';

const { verifyAccessToken } = require('../utils/tokens');
const { HttpError } = require('../utils/http-error');
const { pool } = require('../database/pool');

async function authenticate(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    const match = header.match(/^Bearer\\s+(.+)$/i);
    if (!match) throw new HttpError(401, 'UNAUTHENTICATED', 'A valid access token is required.');
    let claims;
    try { claims = verifyAccessToken(match[1]); }
    catch { throw new HttpError(401, 'UNAUTHENTICATED', 'The access token is invalid or expired.'); }
    const [rows] = await pool.execute(
      'SELECT id, public_id, full_name, email, account_status FROM users WHERE id = ? LIMIT 1',
      [claims.uid]
    );
    const user = rows[0];
    if (!user || user.public_id !== claims.sub || user.account_status !== 'ACTIVE') {
      throw new HttpError(401, 'UNAUTHENTICATED', 'The account is unavailable.');
    }
    req.auth = { userId: user.id, publicId: user.public_id, fullName: user.full_name, email: user.email, sessionId: claims.sid };
    next();
  } catch (error) { next(error); }
}

module.exports = { authenticate };
