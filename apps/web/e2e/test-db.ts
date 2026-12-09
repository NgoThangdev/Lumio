import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envPath)) loadEnvFile(envPath);

export function testDatabaseUrl(): string {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error('E2E refused: TEST_DATABASE_URL is required.');
  }

  let target: URL;
  let database: string;
  try {
    target = new URL(connectionString);
    database = decodeURIComponent(target.pathname.slice(1));
  } catch {
    throw new Error(
      'E2E refused: TEST_DATABASE_URL must be a valid PostgreSQL URL.',
    );
  }

  if (
    !['postgresql:', 'postgres:'].includes(target.protocol) ||
    !['127.0.0.1', 'localhost'].includes(target.hostname) ||
    !database.endsWith('_test') ||
    database.includes('\0') ||
    Buffer.byteLength(database, 'utf8') > 63
  ) {
    throw new Error(
      'E2E refused: TEST_DATABASE_URL must target a database ending in _test (at most 63 bytes) on 127.0.0.1 or localhost.',
    );
  }

  // pg query parameters can override the guarded host and database.
  for (const key of target.searchParams.keys()) {
    if (key !== 'schema' && key !== 'sslmode') {
      throw new Error(
        'E2E refused: TEST_DATABASE_URL only supports schema and sslmode query parameters.',
      );
    }
  }
  return connectionString;
}
