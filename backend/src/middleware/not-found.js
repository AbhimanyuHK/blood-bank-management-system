'use strict';

function notFound(req, res) {
  res.status(404).json({
    error: { code: 'ROUTE_NOT_FOUND', message: 'The requested endpoint was not found.', details: [], requestId: req.id }
  });
}

module.exports = { notFound };
