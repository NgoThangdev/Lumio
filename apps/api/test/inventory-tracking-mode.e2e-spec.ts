import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { addCalendarDays } from '../src/inventory/stock-intelligence.js';
import { localCalendarDate } from '../src/inventory/plan-use.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Inventory tracking mode HTTP (database)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const emails: string[] = [];
  const households: string[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    const items = await prisma.inventoryItem.findMany({
      where: { householdId: { in: households } },
      select: { id: true },
    });
    const itemIds = items.map((item) => item.id);
    const actions = await prisma.inventoryAction.findMany({
      where: { itemId: { in: itemIds } },
      select: { id: true },
    });
    const intentIds = (
      await prisma.notificationIntent.findMany({
        where: { householdId: { in: households } },
        select: { id: true },
      })
    ).map((intent) => intent.id);
    await prisma.notificationDelivery.deleteMany({
      where: { intentId: { in: intentIds } },
    });
    await prisma.notificationIntent.deleteMany({
      where: { id: { in: intentIds } },
    });
    await prisma.tripStockCheck.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.locationStockCheck.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.inventoryUndo.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.inventoryStateAction.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.inventoryItemChange.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.shoppingEntry.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.shoppingTrip.deleteMany({
      where: { householdId: { in: households } },
    });
    await prisma.actionBatchAllocation.deleteMany({
      where: { actionId: { in: actions.map((action) => action.id) } },
    });
    await prisma.openTransfer.deleteMany({
      where: { actionId: { in: actions.map((action) => action.id) } },
    });
    await prisma.inventoryAction.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.stockBatch.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.inventoryItemTag.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.inventoryItem.deleteMany({ where: { id: { in: itemIds } } });
    await prisma.category.deleteMany({
      where: { householdId: { in: households } },
    });
    await prisma.tag.deleteMany({
      where: { householdId: { in: households } },
    });
    await prisma.location.deleteMany({
      where: { householdId: { in: households } },
    });
    await prisma.membership.deleteMany({
      where: { householdId: { in: households } },
    });
    await prisma.household.deleteMany({ where: { id: { in: households } } });
    const users = await prisma.user.findMany({
      where: { email: { in: emails } },
      select: { id: true },
    });
    await prisma.userSession.deleteMany({
      where: { userId: { in: users.map((user) => user.id) } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: users.map((user) => user.id) } },
    });
    await app.close();
  });

  async function register() {
    const email = `${randomUUID()}@example.invalid`;
    emails.push(email);
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email, password: 'fixture-password-123' })
      .expect(201);
    const cookies: string | string[] = response.headers['set-cookie'];
    return {
      id: response.body.id as string,
      cookie: (Array.isArray(cookies) ? cookies[0] : cookies).split(';')[0],
    };
  }

  async function household(cookie: string) {
    const response = await request(app.getHttpServer())
      .post('/api/households')
      .set('Cookie', cookie)
      .send({ name: `Tracking mode ${randomUUID()}` })
      .expect(201);
    households.push(response.body.id as string);
    return response.body.id as string;
  }

  async function item(cookie: string, householdId: string) {
    const response = await request(app.getHttpServer())
      .post(`/api/households/${householdId}/items`)
      .set('Cookie', cookie)
      .send({ name: `Milk ${randomUUID()}`, primaryUnit: 'box' })
      .expect(201);
    return response.body.id as string;
  }

  async function trip(cookie: string, householdId: string) {
    const response = await request(app.getHttpServer())
      .post(`/api/households/${householdId}/trips`)
      .set('Cookie', cookie)
      .send({
        store: 'Fixture store',
        plannedDate: addCalendarDays(localCalendarDate(new Date()), 1),
      })
      .expect(201);
    return response.body.id as string;
  }

  it('changes every direction, preserves batch history, and rejects unauthorized or conflicting commands', async () => {
    const admin = await register();
    const member = await register();
    const home = await household(admin.cookie);
    await prisma.membership.create({
      data: { householdId: home, userId: member.id, role: 'MEMBER' },
    });
    const itemId = await item(admin.cookie, home);
    const location = await prisma.location.create({
      data: { householdId: home, name: 'Shelf', nameKey: randomUUID() },
    });
    const batch = await prisma.stockBatch.create({
      data: {
        itemId,
        quantity: '3.5',
        locationId: location.id,
        expiryDate: new Date('2027-01-01'),
      },
    });
    const path = `/api/households/${home}/items/${itemId}`;
    const detail = await request(app.getHttpServer())
      .get(path)
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(detail.body.stockRevision).toBe(0);
    const actionCount = await prisma.inventoryAction.count({
      where: { itemId },
    });
    const change = (body: Record<string, unknown>, cookie = admin.cookie) =>
      request(app.getHttpServer())
        .put(`${path}/tracking-mode`)
        .set('Cookie', cookie)
        .send(body);
    const level = {
      targetMode: 'FIVE_LEVEL',
      currentLevel: 'HALF',
      backupCount: 2,
      expectedStockRevision: 0,
    };
    await change(level, member.cookie)
      .expect(403)
      .expect(({ body }) =>
        expect(body.message).toBe('HOUSEHOLD_ADMIN_REQUIRED'),
      );
    const first = await change(level).expect(200);
    expect(first.body).toMatchObject({
      trackingMode: 'FIVE_LEVEL',
      stockRevision: 1,
      currentLevel: 'HALF',
      backupCount: 2,
    });
    expect(first.body.changes[0]).toMatchObject({
      kind: 'MODE_CHANGE',
      before: {
        trackingMode: 'QUANTITY',
        batches: [
          {
            id: batch.id,
            quantity: '3.5',
            expiryDate: '2027-01-01T00:00:00.000Z',
            locationId: location.id,
            openedAt: null,
          },
        ],
      },
    });
    expect(
      (
        await prisma.stockBatch.findUniqueOrThrow({ where: { id: batch.id } })
      ).quantity.toString(),
    ).toBe('0');
    await change({ targetMode: 'PRESENCE_BACKUP', expectedStockRevision: 0 })
      .expect(409)
      .expect(({ body }) => expect(body.message).toBe('STOCK_CHANGED'));
    const presence = await change({
      targetMode: 'PRESENCE_BACKUP',
      expectedStockRevision: 1,
    }).expect(200);
    expect(presence.body).toMatchObject({
      isPresent: true,
      currentLevel: null,
      backupCount: 2,
      stockRevision: 2,
    });
    const levelAgain = await change({
      targetMode: 'FIVE_LEVEL',
      currentLevel: 'EMPTY',
      expectedStockRevision: 2,
    }).expect(200);
    expect(levelAgain.body).toMatchObject({
      currentLevel: 'EMPTY',
      isPresent: null,
      backupCount: 2,
    });
    const quantity = await change({
      targetMode: 'QUANTITY',
      quantity: '4.25',
      primaryUnit: 'kg',
      expiryDate: '2027-02-01',
      locationId: location.id,
      expectedStockRevision: 3,
    }).expect(200);
    expect(quantity.body).toMatchObject({
      currentLevel: null,
      isPresent: null,
      backupCount: 0,
      primaryUnit: 'kg',
      stockRevision: 4,
    });
    expect(quantity.body.batches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          quantity: '4.25',
          locationId: location.id,
          expiryDate: '2027-02-01T00:00:00.000Z',
        }),
      ]),
    );
    await change({
      targetMode: 'PRESENCE_BACKUP',
      isPresent: false,
      backupCount: 1,
      expectedStockRevision: 4,
    }).expect(200);
    await change({
      targetMode: 'QUANTITY',
      quantity: '0',
      expectedStockRevision: 5,
    }).expect(200);
    expect(await prisma.stockBatch.count({ where: { itemId } })).toBe(2);
    expect(await prisma.inventoryAction.count({ where: { itemId } })).toBe(
      actionCount,
    );
    expect(
      await prisma.inventoryItemChange.count({
        where: { itemId, kind: 'MODE_CHANGE' },
      }),
    ).toBe(6);
    await change({ targetMode: 'QUANTITY', expectedStockRevision: 6 }).expect(
      409,
    );

    const tripIds = [
      await trip(admin.cookie, home),
      await trip(admin.cookie, home),
    ];
    await prisma.shoppingTrip.update({
      where: { id: tripIds[1] },
      data: { status: 'SHOPPING' },
    });
    for (const tripId of tripIds) {
      await prisma.shoppingEntry.create({
        data: {
          tripId,
          itemId,
          source: 'MANUAL',
          priority: 'OPTIONAL',
          suggestedQuantity: '1',
        },
      });
    }
    await change({ ...level, expectedStockRevision: 6 })
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          code: 'ACTIVE_TRIP_ENTRY',
          tripIds: tripIds.sort(),
        }),
      );
    await prisma.shoppingEntry.deleteMany({
      where: { itemId, tripId: { in: tripIds } },
    });
    await request(app.getHttpServer())
      .post(`${path}/archive`)
      .set('Cookie', admin.cookie)
      .expect(201);
    await change({ ...level, expectedStockRevision: 6 })
      .expect(409)
      .expect(({ body }) => expect(body.message).toBe('ITEM_ARCHIVED'));
  });
});
