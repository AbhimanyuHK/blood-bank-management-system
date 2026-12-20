#!/usr/bin/env node
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const mysql = require('mysql2/promise');

const ROOT = path.resolve(__dirname, '..');
const DATABASE_NAME = process.env.DB_NAME || 'blood_bank';
const BOOTSTRAP_FILE = path.join(ROOT, 'database', '00_create_database.sql');
const MIGRATIONS_DIR = path.join(ROOT, 'database', 'migrations');
const MIGRATION_PATTERN = /^V(\d{3})__[\w-]+\.sql$/;

function readConfig() {
  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_MIGRATION_USER || process.env.DB_USER,
    password: process.env.DB_MIGRATION_PASSWORD || process.env.DB_PASSWORD || '',
    connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT || 10000),
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
  };
  if (config.allowPublicKeyRetrieval && !['localhost', '127.0.0.1', '::1'].includes(config.host.toLowerCase())) {
    throw new Error('DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true is permitted only for a loopback MySQL host. Use verified TLS or a trusted server public key for remote databases.');
  }
  if (!config.user) throw new Error('DB_MIGRATION_USER (or DB_USER fallback) is required. Copy .env.example to .env and configure migration credentials.');
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('DB_PORT must be a valid TCP port.');
  if (DATABASE_NAME !== 'blood_bank') throw new Error('The current SQL files target blood_bank. Set DB_NAME=blood_bank.');
  return config;
}

async function getMigrationFiles() {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && MIGRATION_PATTERN.test(entry.name))
    .map((entry) => {
      const match = entry.name.match(MIGRATION_PATTERN);
      return { version: 'V' + match[1], filename: entry.name, filePath: path.join(MIGRATIONS_DIR, entry.name) };
    })
    .sort((a, b) => a.version.localeCompare(b.version));
}

async function getChecksum(filePath) {
  const contents = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(contents).digest('hex');
}

async function createDatabaseIfNeeded(config) {
  const bootstrapSql = await fs.readFile(BOOTSTRAP_FILE, 'utf8');
  const connection = await mysql.createConnection(config);
  try {
    console.log('Checking database and migration ledger...');
    await connection.query(bootstrapSql);
  } finally {
    await connection.end();
  }
}

async function printStatus(connection, migrations) {
  const [rows] = await connection.execute(
    'SELECT version, description, checksum, success, installed_at, execution_time_ms FROM schema_migrations ORDER BY version'
  );
  const applied = new Map(rows.map((row) => [row.version, row]));
  console.log('\nMigration status:');
  for (const migration of migrations) {
    const row = applied.get(migration.version);
    if (!row) {
      console.log('  PENDING  ' + migration.version + '  ' + migration.filename);
    } else if (!row.success) {
      console.log('  FAILED   ' + migration.version + '  ' + row.description);
    } else if (!row.checksum) {
      console.log('  APPLIED* ' + migration.version + '  checksum unavailable (applied outside this runner or older runner)');
    } else {
      const currentChecksum = await getChecksum(migration.filePath);
      const state = currentChecksum === row.checksum ? 'APPLIED ' : 'CHECKSUM MISMATCH';
      console.log('  ' + state + ' ' + migration.version + '  ' + row.description);
    }
  }
  console.log('\n* APPLIED with no stored checksum: original SQL cannot be verified automatically.');
}

function runDemoSeedIfEnabled() {
  if (process.env.DB_SEED_DEMO_DATA !== 'true') return;
  if (!['development','test'].includes(process.env.APP_ENV) || process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding requires APP_ENV=development or test and is forbidden in production.');
  }
  const result = spawnSync(process.execPath, [path.join(ROOT,'scripts','seed-demo-data.js')], {cwd:ROOT,env:process.env,stdio:'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Demo seed failed.');
}
async function main() {
  const args = new Set(process.argv.slice(2));
  const statusOnly = args.has('--status');
  const dryRun = args.has('--dry-run');
  const unknownArgs = [...args].filter((arg) => !['--status', '--dry-run'].includes(arg));
  if (unknownArgs.length) throw new Error('Unknown argument(s): ' + unknownArgs.join(', '));
  if (statusOnly && dryRun) throw new Error('Use either --status or --dry-run, not both.');

  const config = readConfig();
  const migrations = await getMigrationFiles();
  if (migrations.length === 0) throw new Error('No migration files found in ' + MIGRATIONS_DIR + '.');
  migrations.forEach((migration, index) => {
    const expectedVersion = 'V' + String(index + 1).padStart(3, '0');
    if (migration.version !== expectedVersion) {
      throw new Error('Migration sequence gap: expected ' + expectedVersion + ' but found ' + migration.version + '.');
    }
  });

  // Dry-run and status are read-only and require the database to exist already.
  if (!statusOnly && !dryRun) await createDatabaseIfNeeded(config);

  const connection = await mysql.createConnection({ ...config, database: DATABASE_NAME });
  try {
    const [ledgerTables] = await connection.execute(
      'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = ? AND table_name = ?',
      [DATABASE_NAME, 'schema_migrations']
    );
    if (Number(ledgerTables[0].table_count) === 0) throw new Error('schema_migrations is missing. Run database/00_create_database.sql first.');

    if (statusOnly) {
      await printStatus(connection, migrations);
      return;
    }

    const [appliedRows] = await connection.execute('SELECT version, description, checksum, success FROM schema_migrations');
    const applied = new Map(appliedRows.map((row) => [row.version, row]));
    const pending = [];

    for (const migration of migrations) {
      const checksum = await getChecksum(migration.filePath);
      const existing = applied.get(migration.version);
      if (existing) {
        if (!existing.success) throw new Error(migration.version + ' is recorded as unsuccessful. Inspect and repair forward before continuing.');
        if (existing.checksum && existing.checksum !== checksum) {
          throw new Error(migration.version + ' checksum mismatch. Do not edit an applied migration; create a new forward migration.');
        }
        if (!existing.checksum) {
          console.warn('WARNING: ' + migration.version + ' is recorded without a checksum; skipping without claiming file integrity.');
        } else {
          console.log('SKIP  ' + migration.version + ' (already applied; checksum verified)');
        }
        continue;
      }
      pending.push({ ...migration, checksum });
    }

    if (dryRun) {
      console.log('\nDry run — no migration SQL was executed.');
      if (pending.length === 0) console.log('All discovered migrations are already recorded.');
      for (const migration of pending) console.log('WOULD APPLY  ' + migration.version + '  ' + migration.filename);
      return;
    }

    if (pending.length === 0) {
      console.log('\nDatabase schema is already up to date.');
      runDemoSeedIfEnabled();
      return;
    }

    for (const migration of pending) {
      const sql = await fs.readFile(migration.filePath, 'utf8');
      const startedAt = Date.now();
      console.log('\nAPPLY ' + migration.version + ' — ' + migration.filename);
      try {
        await connection.query(sql);
        const elapsedMs = Date.now() - startedAt;
        const [updateResult] = await connection.execute(
          'UPDATE schema_migrations SET checksum = ?, execution_time_ms = ?, success = TRUE WHERE version = ?',
          [migration.checksum, elapsedMs, migration.version]
        );
        if (updateResult.affectedRows !== 1) {
          throw new Error(migration.version + ' SQL completed but ledger row was not found. Inspect schema_migrations before retrying.');
        }
        console.log('DONE  ' + migration.version + ' (' + elapsedMs + ' ms)');
      } catch (error) {
        console.error('\nFAILED ' + migration.version + ': ' + error.message);
        console.error('MySQL DDL may have partially committed. Inspect schema and ledger; do not blindly rerun this file.');
        throw error;
      }
    }

    console.log('\nAll pending migrations completed.');
    await printStatus(connection, migrations);
    runDemoSeedIfEnabled();
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('\nMigration runner stopped: ' + error.message);
  process.exitCode = 1;
});
