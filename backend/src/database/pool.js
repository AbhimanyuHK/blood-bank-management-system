'use strict';

const mysql = require('mysql2/promise');
const { env } = require('../config/env');

const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: env.DB_CONNECTION_LIMIT,
  queueLimit: 0,
  connectTimeout: env.DB_CONNECT_TIMEOUT,
  charset: 'utf8mb4',
  timezone: 'Z',
  enableKeepAlive: true,
  allowPublicKeyRetrieval: env.allowPublicKeyRetrieval,
  decimalNumbers: true
});

async function pingDatabase() {
  const [rows] = await pool.execute('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
}

module.exports = { pool, pingDatabase };
