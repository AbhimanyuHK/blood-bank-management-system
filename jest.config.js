'use strict';

module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/backend/tests'],
  setupFiles: ['<rootDir>/backend/tests/setup.js'],
  testMatch: ['**/*.test.js'],
  collectCoverageFrom: ['backend/src/**/*.js', '!backend/src/server.js'],
  coverageDirectory: 'coverage',
  clearMocks: true
};
