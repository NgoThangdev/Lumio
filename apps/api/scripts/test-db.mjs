import { config as loadEnv } from 'dotenv';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

loadEnv({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

async function main() {
  const command = process.argv[2];
  if (!['prepare', 'reset'].includes(command) || process.argv.length !== 3) {
    throw new Error('Usage: node apps/api/scripts/test-db.mjs <prepare|reset>');
  }

  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error('TEST_DATABASE_URL is required.');
  }

  let target;
  let database;
  try {
    target = new URL(connectionString);
    database = decodeURIComponent(target.pathname.slice(1));
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.');
  }

  if (
    !['postgresql:', 'postgres:'].includes(target.protocol) ||
    !['127.0.0.1', 'localhost'].includes(target.hostname) ||
    !database.endsWith('_test') ||
    database.includes('\0') ||
    Buffer.byteLength(database, 'utf8') > 63
  ) {
    throw new Error(
      'TEST_DATABASE_URL must target a database ending in _test (at most 63 bytes) on 127.0.0.1 or localhost.',
    );
  }

  // Keep URL interpretation consistent between pg and Prisma; reject routing overrides.
  for (const key of target.searchParams.keys()) {
    if (key !== 'schema' && key !== 'sslmode') {
      throw new Error(
        'TEST_DATABASE_URL only supports schema and sslmode query parameters.',
      );
    }
  }

  const maintenance = new URL(target);
  maintenance.pathname = '/postgres';
  maintenance.searchParams.delete('schema');
  const client = new pg.Client({ connectionString: maintenance.href });
  const identifier = `"${database.replaceAll('"', '""')}"`;
  try {
    await client.connect();
    if (command === 'reset') {
      await client.query(`DROP DATABASE IF EXISTS ${identifier} WITH (FORCE)`);
    }
    const existing = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [database],
    );
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${identifier}`);
    }
  } finally {
    await client.end();
  }

  // Static command only: shell allows npx.cmd to run on Windows too.
  const result = spawnSync('npx prisma migrate deploy', {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, DATABASE_URL: connectionString },
    stdio: 'inherit',
    shell: true,
  });
  if (result.error || result.status !== 0) {
    throw new Error('prisma migrate deploy failed.');
  }
}

main().catch((error) => {
  // Do not echo connection errors: they may contain credentials from the URL.
  const message =
    error instanceof Error ? error.message : 'Test database command failed.';
  console.error(
    message.includes('TEST_DATABASE_URL') ||
      message.startsWith('Usage:') ||
      message === 'prisma migrate deploy failed.'
      ? message
      : 'Test database command failed; check the local PostgreSQL server and permissions.',
  );
  process.exitCode = 1;
});
