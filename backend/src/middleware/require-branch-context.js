'use strict';
const { HttpError } = require('../utils/http-error');
function requireBranchContext(req, res, next) {
  if (!/^[0-9a-f-]{36}$/i.test(req.get('x-branch-id') || '')) {
    return next(new HttpError(422, 'BRANCH_CONTEXT_REQUIRED', 'X-Branch-Id must contain a valid branch UUID.'));
  }
  next();
}
module.exports = { requireBranchContext };
