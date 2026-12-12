import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Recipes HTTP (database)', () => {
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
    await prisma.recipeIngredient.deleteMany({
      where: { recipe: { householdId: { in: households } } },
    });
    await prisma.recipe.deleteMany({
      where: { householdId: { in: households } },
    });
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
      .send({ name: `Recipes ${randomUUID()}` })
      .expect(201);
    households.push(response.body.id as string);
    return response.body.id as string;
  }

  async function item(
    cookie: string,
    home: string,
    trackingMode: 'QUANTITY' | 'FIVE_LEVEL' | 'PRESENCE_BACKUP',
  ) {
    const name = `Ingredient ${randomUUID()}`;
    const category = await prisma.category.findFirstOrThrow({
      where: { householdId: home },
      select: { id: true },
    });
    const location = await prisma.location.findFirstOrThrow({
      where: { householdId: home },
      select: { id: true },
    });
    const response = await request(app.getHttpServer())
      .post(`/api/households/${home}/items`)
      .set('Cookie', cookie)
      .send({
        name,
        primaryUnit: 'box',
        trackingMode,
        categoryId: category.id,
        locationId: location.id,
        initialStock:
          trackingMode === 'QUANTITY'
            ? { quantity: '0' }
            : trackingMode === 'FIVE_LEVEL'
              ? { level: 'FULL', backupCount: 0 }
              : { present: true, backupCount: 0 },
      })
      .expect(201);
    return { id: response.body.id as string, name };
  }

  it('supports CRUD, validation, membership, retained history and permanent-delete protection', async () => {
    const admin = await register();
    const member = await register();
    const outsider = await register();
    const home = await household(admin.cookie);
    const other = await household(outsider.cookie);
    await prisma.membership.create({
      data: { householdId: home, userId: member.id, role: 'MEMBER' },
    });
    const quantity = await item(admin.cookie, home, 'QUANTITY');
    const level = await item(admin.cookie, home, 'FIVE_LEVEL');
    const presence = await item(admin.cookie, home, 'PRESENCE_BACKUP');
    const foreign = await item(outsider.cookie, other, 'QUANTITY');
    const path = `/api/households/${home}/recipes`;
    const body = {
      name: '  Ｓoup  bowl ',
      servings: 2,
      ingredients: [{ itemId: quantity.id, quantity: '1.5' }],
    };
    const created = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', admin.cookie)
      .send(body)
      .expect(201);
    const id = created.body.id as string;
    expect(created.body).toMatchObject({
      name: 'Soup bowl',
      servings: 2,
      ingredients: [
        {
          itemId: quantity.id,
          quantity: '1.5',
          item: {
            name: quantity.name,
            trackingMode: 'QUANTITY',
            primaryUnit: 'box',
            archivedAt: null,
            illustrationKey: null,
          },
        },
      ],
    });
    await request(app.getHttpServer())
      .get(`${path}/${id}`)
      .set('Cookie', member.cookie)
      .expect(200);
    const list = await request(app.getHttpServer())
      .get(path)
      .set('Cookie', member.cookie)
      .expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ id, ingredientCount: 1 }),
    ]);

    // Real index enforcement also depends on the hand-written partial-index migration.
    const duplicate = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', admin.cookie)
      .send({ ...body, name: 'soup   BOWL' })
      .expect(409);
    expect(duplicate.body.message).toBe('RECIPE_NAME_EXISTS');
    const replacement = {
      ...body,
      ingredients: [{ itemId: level.id }, { itemId: presence.id }],
    };
    const updated = await request(app.getHttpServer())
      .put(`${path}/${id}`)
      .set('Cookie', member.cookie)
      .send(replacement)
      .expect(200);
    expect(updated.body.ingredients).toHaveLength(2);
    expect(updated.body.ingredients).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ itemId: level.id, quantity: null }),
        expect.objectContaining({ itemId: presence.id, quantity: null }),
      ]),
    );

    for (const [ingredient, code] of [
      [{ itemId: quantity.id }, 'RECIPE_INGREDIENT_QUANTITY_REQUIRED'],
      [
        { itemId: quantity.id, quantity: '0' },
        'RECIPE_INGREDIENT_QUANTITY_INVALID',
      ],
      [
        { itemId: level.id, quantity: '1' },
        'RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED',
      ],
      [
        { itemId: presence.id, quantity: '1' },
        'RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED',
      ],
    ] as const) {
      const invalid = await request(app.getHttpServer())
        .post(path)
        .set('Cookie', admin.cookie)
        .send({ ...body, name: randomUUID(), ingredients: [ingredient] })
        .expect(400);
      expect(invalid.body.message).toBe(code);
    }
    const foreignResponse = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', admin.cookie)
      .send({ ...body, ingredients: [{ itemId: foreign.id, quantity: '1' }] })
      .expect(404);
    expect(foreignResponse.body.message).toBe(
      'RECIPE_INGREDIENT_ITEM_NOT_FOUND',
    );
    for (const method of ['get', 'post', 'put', 'delete'] as const) {
      const url =
        method === 'put' || method === 'delete' ? `${path}/${id}` : path;
      const denied = await request(app.getHttpServer())
        [method](url)
        .set('Cookie', outsider.cookie)
        .send(body)
        .expect(403);
      expect(denied.body.message).toBe('HOUSEHOLD_MEMBERSHIP_REQUIRED');
    }
    await request(app.getHttpServer())
      .get(`${path}/${id}`)
      .set('Cookie', outsider.cookie)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/households/${home}/items/${level.id}/archive`)
      .set('Cookie', admin.cookie)
      .expect(201);
    const retained = await request(app.getHttpServer())
      .get(`${path}/${id}`)
      .set('Cookie', member.cookie)
      .expect(200);
    expect(retained.body.ingredients).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemId: level.id,
          item: expect.objectContaining({ archivedAt: expect.any(String) }),
        }),
      ]),
    );
    const archivedInput = { ...body, ingredients: [{ itemId: level.id }] };
    for (const method of ['post', 'put'] as const) {
      const archived = await request(app.getHttpServer())
        [method](method === 'post' ? path : `${path}/${id}`)
        .set('Cookie', member.cookie)
        .send(archivedInput)
        .expect(409);
      expect(archived.body.message).toBe('RECIPE_INGREDIENT_ITEM_ARCHIVED');
    }
    await request(app.getHttpServer())
      .delete(`${path}/${id}`)
      .set('Cookie', member.cookie)
      .expect(204);
    for (const method of ['get', 'put', 'delete'] as const) {
      const archived = await request(app.getHttpServer())
        [method](`${path}/${id}`)
        .set('Cookie', member.cookie)
        .send(body)
        .expect(404);
      expect(archived.body.message).toBe('RECIPE_NOT_FOUND');
    }
    const empty = await request(app.getHttpServer())
      .get(path)
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(empty.body).toEqual([]);
    const blocked = await request(app.getHttpServer())
      .delete(`/api/households/${home}/items/${level.id}`)
      .set('Cookie', admin.cookie)
      .send({ confirmName: level.name })
      .expect(409);
    expect(blocked.body.message).toBe('ITEM_IN_RECIPE');
    const reused = await request(app.getHttpServer())
      .post(path)
      .set('Cookie', member.cookie)
      .send(body)
      .expect(201);
    const reusedId = reused.body.id as string;

    const current = await request(app.getHttpServer())
      .get(`/api/households/${home}/items/${quantity.id}`)
      .set('Cookie', admin.cookie)
      .expect(200);
    await request(app.getHttpServer())
      .put(`/api/households/${home}/items/${quantity.id}/tracking-mode`)
      .set('Cookie', admin.cookie)
      .send({
        targetMode: 'FIVE_LEVEL',
        expectedStockRevision: current.body.stockRevision,
        currentLevel: 'FULL',
        backupCount: 0,
      })
      .expect(200);
    const changed = await request(app.getHttpServer())
      .get(`${path}/${reusedId}`)
      .set('Cookie', member.cookie)
      .expect(200);
    expect(changed.body.ingredients[0]).toMatchObject({
      quantity: '1.5',
      item: { trackingMode: 'FIVE_LEVEL' },
    });
    await request(app.getHttpServer())
      .put(`${path}/${reusedId}`)
      .set('Cookie', member.cookie)
      .send({ ...body, ingredients: [{ itemId: quantity.id }] })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`${path}/${reusedId}`)
      .set('Cookie', member.cookie)
      .expect(204);
  });
});
