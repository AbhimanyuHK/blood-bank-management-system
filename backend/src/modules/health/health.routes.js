'use strict';

const express = require('express');
const { pingDatabase } = require('../../database/pool');

const router = express.Router();

router.get('/live', (req, res) => res.status(200).json({
  data: { status: 'alive' },
  meta: { requestId: req.id }
}));

router.get('/ready', async (req, res) => {
  try {
    await pingDatabase();
    res.status(200).json({ data: { status: 'ready', database: 'connected' }, meta: { requestId: req.id } });
  } catch {
    res.status(503).json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'A required dependency is unavailable.', details: [], requestId: req.id } });
  }
});

module.exports = { healthRoutes: router };
