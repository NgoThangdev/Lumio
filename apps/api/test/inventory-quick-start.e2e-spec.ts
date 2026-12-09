import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ITEM_TEMPLATES } from '../src/inventory/item-templates.js';
import { DEFAULT_CATALOG } from '../src/households/default-catalog.js';

describe('Inventory quick start (database)', () => {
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
      .send({ name: 'Quick start fixture', locale })
      .expect(201);
    const householdId = household.body.id as string;
    householdIds.push(householdId);
    await prisma.membership.update({
      where: { userId_householdId: { userId, householdId } },
      data: { role: 'MEMBER' },
    });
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

  it.each(['vi', 'en'] as const)(
    'Member resolves all catalog IDs by %s names, then gets null after rename/delete',
    async (locale) => {
      const scope = await fixture(locale);
      const categories = await prisma.category.findMany({
        where: { householdId: scope.householdId },
      });
      const locations = await prisma.location.findMany({
        where: { householdId: scope.householdId },
      });
      expect(scope.templates).toHaveLength(30);
      for (const row of scope.templates) {
        const template = ITEM_TEMPLATES[row.key];
        const categoryName = DEFAULT_CATALOG.categories.find(
          (c) => c.code === template.categoryCode,
        )!.names[locale];
        const locationName = DEFAULT_CATALOG.locations.find(
          (l) => l.code === template.locationCode,
        )!.names[locale];
        expect(row.categoryId).toBe(
          categories.find((c) => c.name === categoryName)!.id,
        );
        expect(row.locationId).toBe(
          locations.find((l) => l.name === locationName)!.id,
        );
      }
      const first = scope.entry('T1');
      await prisma.category.update({
        where: { id: first.categoryId },
        data: { name: 'Renamed category', nameKey: 'renamed category' },
      });
      await prisma.location.delete({ where: { id: first.locationId } });
      const response = await request(app.getHttpServer())
        .get(
          `${scope.base}/item-templates?locale=${locale === 'vi' ? 'en' : 'vi'}`,
        )
        .set('Cookie', scope.cookie)
        .expect(200);
      expect(response.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            key: 'T1',
            categoryId: null,
            locationId: null,
          }),
        ]),
      );
      await request(app.getHttpServer())
        .get(`${scope.base}/item-templates?locale=fr`)
        .set('Cookie', scope.cookie)
        .expect(400);
    },
  );

  it('Member creates all modes with template config, initial records and preferred locations; skips English duplicates in Vietnamese', async () => {
    const scope = await fixture();
    const response = await scope
      .bulk(
        ['T1', 'T11', 'T26'].map((key) => ({
          ...scope.entry(key as keyof typeof ITEM_TEMPLATES),
          name: 'Injected',
          primaryUnit: 'wrong',
          trackingMode: 'wrong',
          lowStockThreshold: '999',
          buyThreshold: '999',
          targetStock: '999',
          lowAtLevel: 'EMPTY',
          buyAtLevel: 'EMPTY',
          predictionEnabled: false,
          neverRunOut: false,
        })),
      )
      .expect(201);
    expect(response.body.skipped).toEqual([]);
    expect(response.body.created).toHaveLength(3);
    const items = await prisma.inventoryItem.findMany({
      where: { householdId: scope.householdId },
      include: { actions: true, stateActions: true, batches: true },
    });
    const eggs = items.find((item) => item.name === 'Eggs')!;
    expect(eggs.lowStockThreshold?.toString()).toBe('6');
    expect(eggs.buyThreshold?.toString()).toBe('4');
    expect(eggs.targetStock?.toString()).toBe('20');
    expect(eggs).toMatchObject({
      predictionEnabled: true,
      primaryUnit: 'egg',
      trackingMode: 'QUANTITY',
      preferredRestockLocationId: scope.entry('T1').locationId,
      stockRevision: 1,
    });
    expect(eggs.actions).toEqual([
      expect.objectContaining({ type: 'INITIAL_STOCK' }),
    ]);
    expect(eggs.batches[0].quantity.toString()).toBe('10');
    const sauce = items.find((item) => item.name === 'Fish sauce')!;
    expect(sauce).toMatchObject({
      neverRunOut: true,
      predictionEnabled: false,
      lowAtLevel: 'HALF',
      buyAtLevel: 'QUARTER',
      currentLevel: 'FULL',
    });
    expect(sauce.stateActions).toEqual([
      expect.objectContaining({ type: 'INITIALIZE' }),
    ]);
    const toothpaste = items.find((item) => item.name === 'Toothpaste')!;
    expect(toothpaste).toMatchObject({
      neverRunOut: true,
      predictionEnabled: false,
      backupCount: 1,
      isPresent: true,
    });
    expect(toothpaste.stateActions).toEqual([
      expect.objectContaining({ type: 'INITIALIZE' }),
    ]);
    const repeat = await scope.bulk([scope.entry('T1')], 'vi').expect(201);
    expect(repeat.body).toEqual({
      created: [],
      skipped: [{ templateKey: 'T1', reason: 'ACTIVE_ITEM_NAME_EXISTS' }],
    });
  });

  it.each(['foreign-category', 'foreign-location', 'bad-stock'] as const)(
    'rolls back the whole request for %s',
    async (failure) => {
      const scope = await fixture();
      const foreign = await fixture();
      const invalid = {
        ...scope.entry('T2'),
        ...(failure === 'foreign-category'
          ? { categoryId: foreign.entry('T2').categoryId }
          : failure === 'foreign-location'
            ? { locationId: foreign.entry('T2').locationId }
            : { initialStock: { quantity: '-1' } }),
      };
      await scope.bulk([scope.entry('T1'), invalid]).expect(400);
      expect(
        await prisma.inventoryItem.count({
          where: { householdId: scope.householdId },
        }),
      ).toBe(0);
      expect(
        await prisma.inventoryAction.count({
          where: { householdId: scope.householdId },
        }),
      ).toBe(0);
      expect(
        await prisma.stockBatch.count({
          where: { item: { householdId: scope.householdId } },
        }),
      ).toBe(0);
    },
  );
});
