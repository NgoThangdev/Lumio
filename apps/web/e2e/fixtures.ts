import { randomUUID } from 'node:crypto';
import {
  test as base,
  expect,
  request,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test';
import { LOCAL_WEB_ORIGIN, verifyLocalTarget } from './global-setup';

export { expect };

export interface NamedRecord {
  id: string;
  name: string;
}

export interface FixtureUser {
  id: string;
  email: string;
  password: string;
  request: APIRequestContext;
}

export interface QuantityItem extends NamedRecord {
  batches: Array<{
    id: string;
    quantity: string;
    expiryDate: string | null;
  }>;
}

export interface HouseholdFixture {
  runId: string;
  household: NamedRecord;
  admin: FixtureUser;
  category: NamedRecord;
  location: NamedRecord;
  createMember(): Promise<FixtureUser>;
  createItem(options?: {
    name?: string;
    quantity?: string;
    expiryDate?: string;
    primaryUnit?: string;
  }): Promise<QuantityItem>;
  authenticate(page: Page, user?: FixtureUser): Promise<void>;
}

// Do not log response bodies: invitation creation responses contain a secret.
export async function apiJson<T>(response: APIResponse): Promise<T> {
  expect(response.ok(), `API request returned HTTP ${response.status()}`).toBe(
    true,
  );
  return (await response.json()) as T;
}

export const test = base.extend<{ household: HouseholdFixture }>({
  household: async ({}, use) => {
    // Repeat the guard here so helpers remain guarded even with another config.
    await verifyLocalTarget();
    const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const contexts: APIRequestContext[] = [];
    let memberCount = 0;
    let itemCount = 0;

    async function register(role: string): Promise<FixtureUser> {
      const client = await request.newContext({
        baseURL: LOCAL_WEB_ORIGIN,
      });
      contexts.push(client);
      const email = `e2e-${runId}-${role}@example.test`;
      const password = `E2E-${randomUUID()}`;
      const user = await apiJson<{ id: string; email: string }>(
        await client.post('/api/auth/register', { data: { email, password } }),
      );
      return { ...user, password, request: client };
    }

    try {
      const admin = await register('admin');
      const household = await apiJson<NamedRecord>(
        await admin.request.post('/api/households', {
          data: { name: `E2E ${runId}` },
        }),
      );
      const prefix = `/api/households/${household.id}`;
      const category = await apiJson<NamedRecord>(
        await admin.request.post(`${prefix}/categories`, {
          data: { name: `E2E Category ${runId}` },
        }),
      );
      const location = await apiJson<NamedRecord>(
        await admin.request.post(`${prefix}/locations`, {
          data: { name: `E2E Location ${runId}` },
        }),
      );

      await use({
        runId,
        household,
        admin,
        category,
        location,
        async createMember() {
          const invitation = await apiJson<{ invitePath: string }>(
            await admin.request.post(`${prefix}/invitations`),
          );
          const match = /^\/invite\/([A-Za-z0-9_-]+)$/.exec(
            invitation.invitePath,
          );
          if (!match) throw new Error('Unexpected invitation path from API');
          const member = await register(`member-${++memberCount}`);
          const accepted = await apiJson<{
            household: NamedRecord;
            role: string;
          }>(await member.request.post(`/api/invitations/${match[1]}/accept`));
          expect(accepted.household.id).toBe(household.id);
          expect(accepted.role).toBe('MEMBER');
          return member;
        },
        async createItem(options = {}) {
          return apiJson<QuantityItem>(
            await admin.request.post(`${prefix}/items`, {
              data: {
                name: `E2E ${options.name ?? 'Item'} ${runId}-${++itemCount}`,
                trackingMode: 'QUANTITY',
                primaryUnit: options.primaryUnit ?? 'box',
                categoryId: category.id,
                locationId: location.id,
                initialStock: {
                  quantity: options.quantity ?? '2',
                  ...(options.expiryDate
                    ? { expiryDate: options.expiryDate }
                    : {}),
                },
              },
            }),
          );
        },
        async authenticate(page, user = admin) {
          if (!contexts.includes(user.request)) {
            throw new Error('Only users created by this fixture may sign in');
          }
          // The web fetches /api/auth/me on load; there is no token in storage.
          const state = await user.request.storageState();
          await page.context().clearCookies();
          await page.context().addCookies(state.cookies);
          await page.goto('/');
        },
      });
    } finally {
      // Dispose HTTP clients only. Never delete fixture data or sign out users.
      await Promise.all(contexts.map((client) => client.dispose()));
    }
  },
});
