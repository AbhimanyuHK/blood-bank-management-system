'use strict';

const crypto = require('node:crypto');

function requestId(req, res, next) {
  const supplied = req.get('x-request-id');
  const id = supplied && /^[A-Za-z0-9._-]{1,100}$/.test(supplied) ? supplied : crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = { requestId };
