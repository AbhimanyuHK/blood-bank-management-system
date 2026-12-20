'use strict';

const { HttpError } = require('../utils/http-error');

function validate(schema, property = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[property]);
    if (!result.success) {
      return next(new HttpError(422, 'VALIDATION_ERROR', 'The request is invalid.', result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message
      }))));
    }
    req[property] = result.data;
    next();
  };
}

module.exports = { validate };
