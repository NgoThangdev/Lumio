import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ITEM_TEMPLATES } from '../src/inventory/item-templates.js';
import { localCalendarDate } from '../src/inventory/plan-use.js';

describe('Item illustration keys (database)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const householdIds: string[] = [];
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
      where: { householdId: { in: householdIds } },
      select: { id: true },
    });
    const itemIds = items.map((item) => item.id);
    const actions = await prisma.inventoryAction.findMany({
      where: { itemId: { in: itemIds } },
      select: { id: true },
    });
    await prisma.actionBatchAllocation.deleteMany({
      where: { actionId: { in: actions.map((action) => action.id) } },
    });
    await prisma.inventoryAction.deleteMany({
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
      where: { householdId: { in: householdIds } },
    });
    await prisma.inventoryItemTag.deleteMany({
      where: { itemId: { in: itemIds } },
    });
    await prisma.stockBatch.deleteMany({ where: { itemId: { in: itemIds } } });
    await prisma.inventoryItem.deleteMany({ where: { id: { in: itemIds } } });
    await prisma.category.deleteMany({
      where: { householdId: { in: householdIds } },
    });
    await prisma.location.deleteMany({
      where: { householdId: { in: householdIds } },
    });
    await prisma.tag.deleteMany({
      where: { householdId: { in: householdIds } },
    });
    await prisma.membership.deleteMany({
      where: { householdId: { in: householdIds } },
    });
    await prisma.household.deleteMany({ where: { id: { in: householdIds } } });
    await prisma.userSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  async function fixture(locale: 'vi' | 'en' = 'en') {
    const account = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: `${randomUUID()}@example.invalid`,
        password: 'fixture-password-123',
      })
      .expect(201);
    const userId = account.body.id as string;
    userIds.push(userId);
    const cookie = (
      account.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0];
    const household = await request(app.getHttpServer())
      .post('/api/households')
      .set('Cookie', cookie)
      .send({ name: 'Illustration key fixture', locale })
      .expect(201);
    const householdId = household.body.id as string;
    householdIds.push(householdId);
    const base = `/api/households/${householdId}`;
    const list = await request(app.getHttpServer())
      .get(`${base}/item-templates?locale=${locale}`)
      .set('Cookie', cookie)
      .expect(200);
    const templates = list.body as Array<{
      key: keyof typeof ITEM_TEMPLATES;
      categoryId: string;
      locationId: string;
      defaultStart: unknown;
      illustrationKey: string | null;
    }>;
    const entry = (key: keyof typeof ITEM_TEMPLATES) => {
      const template = templates.find((row) => row.key === key)!;
      return {
        templateKey: key,
        categoryId: template.categoryId,
        locationId: template.locationId,
        initialStock: template.defaultStart,
      };
    };
    const bulk = (items: unknown[], language = locale) =>
      request(app.getHttpServer())
        .post(`${base}/items/bulk`)
        .set('Cookie', cookie)
        .send({ locale: language, items });
    return { householdId, base, cookie, templates, entry, bulk };
  }

  it('creates optional keys and exposes them in list, detail and shopping reads', async () => {
    const scope = await fixture();
    const template = scope.entry('T1');
    for (const extra of [
      { illustrationKey: 'egg-carton' },
      {},
      { illustrationKey: null },
    ]) {
      const created = await request(app.getHttpServer())
        .post(`${scope.base}/items`)
        .set('Cookie', scope.cookie)
        .send({
          name: `Illustration ${randomUUID()}`,
          primaryUnit: 'egg',
          categoryId: template.categoryId,
          locationId: template.locationId,
          initialStock: { quantity: '0' },
          ...extra,
        })
        .expect(201);
      const id = created.body.id as string;
      const key = 'illustrationKey' in extra ? extra.illustrationKey : null;
      expect(created.body.illustrationKey).toBe(key);
      expect(
        await prisma.inventoryItem.findUniqueOrThrow({ where: { id } }),
      ).toMatchObject({ illustrationKey: key });
      const detail = await request(app.getHttpServer())
        .get(`${scope.base}/items/${id}`)
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(detail.body.illustrationKey).toBe(key);
      const list = await request(app.getHttpServer())
        .get(`${scope.base}/items`)
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(list.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id, illustrationKey: key }),
        ]),
      );
      const filtered = await request(app.getHttpServer())
        .get(`${scope.base}/items?groupBy=none`)
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(filtered.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            item: expect.objectContaining({ id, illustrationKey: key }),
          }),
        ]),
      );
      const trip = await request(app.getHttpServer())
        .post(`${scope.base}/trips`)
        .set('Cookie', scope.cookie)
        .send({
          store: 'Illustration fixture',
          plannedDate: localCalendarDate(new Date()),
        })
        .expect(201);
      const tripId = trip.body.id as string;
      await request(app.getHttpServer())
        .post(`${scope.base}/trips/${tripId}/entries`)
        .set('Cookie', scope.cookie)
        .send({ itemId: id })
        .expect(201);
      const readTrip = await request(app.getHttpServer())
        .get(`${scope.base}/trips/${tripId}`)
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(readTrip.body.entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            item: expect.objectContaining({ id, illustrationKey: key }),
          }),
        ]),
      );
    }
  });

  it('rejects invalid POST and PATCH keys without changing items', async () => {
    const scope = await fixture();
    const body = {
      name: 'Validation fixture',
      primaryUnit: 'egg',
      ...scope.entry('T1'),
      initialStock: { quantity: '0' },
    };
    const created = await request(app.getHttpServer())
      .post(`${scope.base}/items`)
      .set('Cookie', scope.cookie)
      .send(body)
      .expect(201);
    const id = created.body.id as string;
    const before = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id },
    });
    const count = await prisma.inventoryItem.count({
      where: { householdId: scope.householdId },
    });
    for (const illustrationKey of [
      'Egg',
      '',
      'a'.repeat(65),
      123,
      'a_b',
      true,
      {},
    ]) {
      const post = await request(app.getHttpServer())
        .post(`${scope.base}/items`)
        .set('Cookie', scope.cookie)
        .send({ ...body, illustrationKey })
        .expect(400);
      expect(post.body.message).toBe('INVALID_ILLUSTRATION_KEY');
      const patch = await request(app.getHttpServer())
        .patch(`${scope.base}/items/${id}`)
        .set('Cookie', scope.cookie)
        .send({ illustrationKey })
        .expect(400);
      expect(patch.body.message).toBe('INVALID_ILLUSTRATION_KEY');
    }
    expect(
      await prisma.inventoryItem.count({
        where: { householdId: scope.householdId },
      }),
    ).toBe(count);
    expect(
      await prisma.inventoryItem.findUniqueOrThrow({ where: { id } }),
    ).toEqual(before);
    expect(
      await prisma.inventoryItemChange.count({ where: { itemId: id } }),
    ).toBe(0);
  });

  it('records meaningful PATCH set/reset changes and skips no-ops', async () => {
    const scope = await fixture();
    const created = await request(app.getHttpServer())
      .post(`${scope.base}/items`)
      .set('Cookie', scope.cookie)
      .send({
        name: 'Patch fixture',
        primaryUnit: 'egg',
        ...scope.entry('T1'),
        initialStock: { quantity: '0' },
      })
      .expect(201);
    const id = created.body.id as string;
    let previous: string | null = null;
    for (const illustrationKey of ['milk', null]) {
      const updated = await request(app.getHttpServer())
        .patch(`${scope.base}/items/${id}`)
        .set('Cookie', scope.cookie)
        .send({ illustrationKey })
        .expect(200);
      expect(updated.body.illustrationKey).toBe(illustrationKey);
      expect(updated.body.stockRevision).toBe(created.body.stockRevision);
      const changes = await prisma.inventoryItemChange.findMany({
        where: { itemId: id },
        orderBy: { createdAt: 'desc' },
      });
      expect(changes).toHaveLength(illustrationKey === 'milk' ? 1 : 2);
      expect(changes[0]).toMatchObject({
        kind: 'EDIT',
        before: { illustrationKey: previous },
        after: { illustrationKey },
      });
      const detail = await request(app.getHttpServer())
        .get(`${scope.base}/items/${id}`)
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(detail.body.illustrationKey).toBe(illustrationKey);
      await request(app.getHttpServer())
        .patch(`${scope.base}/items/${id}`)
        .set('Cookie', scope.cookie)
        .send({ illustrationKey })
        .expect(200);
      expect(
        await prisma.inventoryItemChange.count({ where: { itemId: id } }),
      ).toBe(changes.length);
      previous = illustrationKey;
    }
  });

  it('returns template keys and stores them while ignoring client overrides', async () => {
    const scope = await fixture();
    const expected = { T1: 'egg-carton', T2: 'milk', T11: null } as const;
    const keys = ['T1', 'T2', 'T11'] as const;
    for (const key of keys)
      expect(
        scope.templates.find((row) => row.key === key)?.illustrationKey,
      ).toBe(expected[key]);
    const result = await scope
      .bulk(
        keys.map((key) => ({
          ...scope.entry(key),
          illustrationKey: 'client-override',
        })),
      )
      .expect(201);
    expect(result.body.created).toHaveLength(3);
    for (const key of keys) {
      const name = ITEM_TEMPLATES[key].name.en;
      const item = await prisma.inventoryItem.findFirstOrThrow({
        where: { householdId: scope.householdId, name },
      });
      expect(item.illustrationKey).toBe(expected[key]);
      expect(result.body.created).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: item.id,
            illustrationKey: expected[key],
          }),
        ]),
      );
    }
  });
});
