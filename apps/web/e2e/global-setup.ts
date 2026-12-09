import { request } from '@playwright/test';
import { testDatabaseUrl } from './test-db';

export const LOCAL_WEB_ORIGIN = 'http://127.0.0.1:5174';

export async function verifyLocalTarget(): Promise<void> {
  testDatabaseUrl();

  const probe = await request.newContext({ baseURL: LOCAL_WEB_ORIGIN });
  try {
    const response = await probe.get('/api/ready', {
      timeout: 10_000,
      maxRedirects: 0,
    });
    if (!response.ok()) {
      throw new Error(`GET /api/ready returned HTTP ${response.status()}`);
    }
    const body: unknown = await response.json();
    if (
      typeof body !== 'object' ||
      body === null ||
      !('status' in body) ||
      body.status !== 'ok'
    ) {
      throw new Error('GET /api/ready did not return { status: "ok" }');
    }
  } catch (cause) {
    throw new Error(
      `E2E refused: readiness check failed at ${LOCAL_WEB_ORIGIN}/api/ready. Confirm the isolated API on port 3100 and Vite proxy on port 5174 started successfully.`,
      { cause },
    );
  } finally {
    await probe.dispose();
  }
}

export default async function globalSetup(): Promise<void> {
  await verifyLocalTarget();
}
