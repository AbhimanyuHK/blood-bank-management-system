'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { env } = require('./config/env');
const { HttpError } = require('./utils/http-error');
const { requestId } = require('./middleware/request-id');
const { errorHandler } = require('./middleware/error-handler');
const { notFound } = require('./middleware/not-found');
const { publicApiLimiter } = require('./middleware/rate-limiters');
const { healthRoutes } = require('./modules/health/health.routes');
const { authRoutes } = require('./modules/auth/auth.routes');
const { organizationRoutes } = require('./modules/organizations/organization.routes');
const { donorRoutes } = require('./modules/donors/donor.routes');
const { appointmentRoutes } = require('./modules/appointments/appointment.routes');
const { donationRoutes } = require('./modules/donations/donation.routes');
const { operationsRoutes } = require('./modules/operations/operations.routes');
const { integrationRoutes } = require('./modules/integrations/integrations.routes');

const app = express();
if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
    return callback(new HttpError(403, 'ORIGIN_NOT_ALLOWED', 'The request origin is not allowed.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Organization-Id', 'X-Branch-Id', 'Idempotency-Key', 'X-Client-Id', 'X-Client-Secret']
}));
app.use(requestId);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api/v1', publicApiLimiter);
app.use('/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/organizations', organizationRoutes);
app.use('/api/v1/donors', donorRoutes);
app.use('/api/v1/appointments', appointmentRoutes);
app.use('/api/v1/donations', donationRoutes);
app.use('/api/v1/operations', operationsRoutes);
app.use('/api/v1/integrations', integrationRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = { app };
