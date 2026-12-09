import { request } from '@playwright/test';

export const LOCAL_WEB_ORIGIN = 'http://127.0.0.1:5173';

export async function verifyLocalTarget(): Promise<void> {
  // Check consent before even creating a request context. Never write here.
  if (process.env.LUMIO_E2E_ALLOW_LOCAL !== '1') {
    throw new Error(
      'E2E refused: set LUMIO_E2E_ALLOW_LOCAL=1 only after confirming the local API uses lumio_local.',
    );
  }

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
    // The readiness contract exposes no database name. Operators must verify it.
  } catch (cause) {
    throw new Error(
      `E2E refused: local readiness check failed at ${LOCAL_WEB_ORIGIN}/api/ready. Confirm the dev servers and lumio_local target.`,
      { cause },
    );
  } finally {
    await probe.dispose();
  }
}

export default async function globalSetup(): Promise<void> {
  await verifyLocalTarget();
}
