'use strict';

jest.mock('../../src/database/pool', () => ({
  pingDatabase: jest.fn(),
  pool: { execute: jest.fn(), getConnection: jest.fn(), end: jest.fn() }
}));

const request = require('supertest');
const { app } = require('../../src/app');
const { pool } = require('../../src/database/pool');

describe('authentication HTTP contracts', () => {
  test('registration rejects a weak password before accessing the database', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Example User',
      email: 'user@example.test',
      password: 'weak'
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(pool.getConnection).not.toHaveBeenCalled();
  });

  test('registration requires an email or phone number', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Example User',
      password: 'StrongPass123'
    });
    expect(response.status).toBe(422);
  });

  test('current-user endpoint requires a bearer token', async () => {
    const response = await request(app).get('/api/v1/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
