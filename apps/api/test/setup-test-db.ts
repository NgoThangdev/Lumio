import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';

loadEnv({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) {
  throw new Error('TEST_DATABASE_URL is required for API e2e tests.');
}

let target: URL;
let database: string;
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

// Connection-string query parameters can override the guarded host/database.
for (const key of target.searchParams.keys()) {
  if (key !== 'schema' && key !== 'sslmode') {
    throw new Error(
      'TEST_DATABASE_URL only supports schema and sslmode query parameters.',
    );
  }
}

process.env.DATABASE_URL = connectionString;
