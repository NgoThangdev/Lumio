import { ConflictException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { HouseholdPurgeService } from '../src/households/household-purge.service.js';
import { InventoryStateService } from '../src/inventory/inventory-state.service.js';
import { localCalendarDate } from '../src/inventory/plan-use.js';
import { addCalendarDays } from '../src/inventory/stock-intelligence.js';
import type { TrackingMode } from '../src/generated/prisma/client.js';

type Actor = { id: string; cookie: string };
type Meal = { id: string; dishes: { id: string; recipeId: string }[] };
type Ingredient = { itemId: string; quantity?: string };
type CookResult = {
  cookId: string;
  meal: Meal & { status: string };
  items: {
    itemId: string;
    requested: string;
    deducted: string;
    shortfall: string;
  }[];
  undo: { eligible: boolean; reason: string | null };
};

describe('Meal cook HTTP (database)', () => {
  let app: INestApplication<App>, prisma: PrismaService;
  let owner: Actor, member: Actor, outsider: Actor, home: string;
  const users: string[] = [],
    homes: string[] = [];
  const today = () => localCalendarDate(new Date());
  const base = (householdId = home) => `/api/households/${householdId}`;
  function http(method: 'get' | 'post' | 'put', path: string, actor = owner) {
    return request(app.getHttpServer())
      [method](path)
      .set('Cookie', actor.cookie);
  }
  async function register(): Promise<Actor> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: `${randomUUID()}@example.invalid`,
        password: 'fixture-password-123',
      })
      .expect(201);
    const id = response.body.id as string;
    users.push(id);
    const cookies: string | string[] = response.headers['set-cookie'];
    return {
      id,
      cookie: (Array.isArray(cookies) ? cookies[0] : cookies).split(';')[0],
    };
  }
  async function household() {
    const response = await http('post', '/api/households')
      .send({ name: `Cook ${randomUUID()}` })
      .expect(201);
    const id = response.body.id as string;
    homes.push(id);
    return id;
  }
  async function seedItem(
    mode: TrackingMode = 'QUANTITY',
    opts: { opened?: boolean; householdId?: string } = {},
    batches = [{ quantity: '5', days: 10 }],
  ) {
    const householdId = opts.householdId ?? home;
    const location = await prisma.location.findFirstOrThrow({
      where: { householdId },
    });
    return prisma.inventoryItem.create({
      data: {
        householdId,
        name: randomUUID(),
        primaryUnit: 'box',
        trackingMode: mode,
        currentLocationId: location.id,
        currentLevel: mode === 'FIVE_LEVEL' ? 'FULL' : null,
        isPresent: mode === 'PRESENCE_BACKUP' ? true : null,
        openedTrackingEnabled: opts.opened ?? false,
        recommendedDaysAfterOpening: opts.opened ? 4 : null,
        batches: {
          create:
            mode === 'QUANTITY'
              ? batches.map(({ quantity, days }) => ({
                  quantity,
                  locationId: location.id,
                  expiryDate: new Date(
                    `${addCalendarDays(today(), days)}T00:00:00Z`,
                  ),
                }))
              : [],
        },
      },
    });
  }
  async function planMeal(
    recipes: Ingredient[][],
    householdId = home,
  ): Promise<Meal> {
    const ids: string[] = [];
    for (const ingredients of recipes) {
      const response = await http('post', `${base(householdId)}/recipes`)
        .send({ name: randomUUID(), servings: 1, ingredients })
        .expect(201);
      ids.push(response.body.id as string);
    }
    const response = await http('post', `${base(householdId)}/meals`)
      .send({
        plannedDate: today(),
        dishes: ids.map((recipeId) => ({ recipeId })),
      })
      .expect(201);
    return response.body as Meal;
  }
  const payload = (
    meal: Meal,
    quantities: Ingredient[],
    states: unknown[] = [],
    dishIds = meal.dishes.map((dish) => dish.id),
  ) => ({ dishIds, quantities, states });
  async function cook(
    meal: Meal,
    quantities: Ingredient[],
    states: unknown[] = [],
    dishIds = meal.dishes.map((dish) => dish.id),
    actor = owner,
    householdId = home,
  ) {
    const response = await http(
      'post',
      `${base(householdId)}/meals/${meal.id}/cook`,
      actor,
    )
      .send(payload(meal, quantities, states, dishIds))
      .expect(200);
    return response.body as CookResult;
  }
  const undo = (meal: Meal, cookId: string, actor = owner) =>
    http('post', `${base()}/meals/${meal.id}/cooks/${cookId}/undo`, actor);
  async function batchQty(itemId: string) {
    return (
      await prisma.stockBatch.findMany({
        where: { itemId },
        orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
      })
    ).map((batch) => batch.quantity.toFixed());
  }
  async function counts(cookId: string) {
    return {
      actions: await prisma.inventoryAction.count({
        where: { mealCookId: cookId },
      }),
      states: await prisma.inventoryStateAction.count({
        where: { mealCookId: cookId },
      }),
      undos: await prisma.inventoryUndo.count({
        where: {
          OR: [
            { inventoryAction: { mealCookId: cookId } },
            { stateAction: { mealCookId: cookId } },
          ],
        },
      }),
    };
  }
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    owner = await register();
    member = await register();
    outsider = await register();
    home = await household();
    await prisma.membership.create({
      data: { householdId: home, userId: member.id, role: 'MEMBER' },
    });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    if (prisma) {
      for (const id of homes) {
        if (await prisma.household.findUnique({ where: { id } }))
          await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT "id" FROM "Household" WHERE "id" = ${id} FOR UPDATE`;
            await app.get(HouseholdPurgeService).purge(tx, id);
          });
      }
      await prisma.userSession.deleteMany({ where: { userId: { in: users } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    if (app) await app.close();
  });

  it('1: cooks a whole meal using FEFO and links its actions', async () => {
    const item = await seedItem('QUANTITY', {}, [
      { quantity: '2', days: 2 },
      { quantity: '4', days: 10 },
    ]);
    const ingredients = [{ itemId: item.id, quantity: '3' }];
    const meal = await planMeal([ingredients]);
    const result = await cook(meal, ingredients);
    expect(result.meal.status).toBe('COOKED');
    expect(await batchQty(item.id)).toEqual(['0', '3']);
    expect(await counts(result.cookId)).toEqual({
      actions: 1,
      states: 0,
      undos: 0,
    });
    expect(
      await prisma.inventoryAction.findFirst({
        where: { mealCookId: result.cookId },
      }),
    ).toMatchObject({ itemId: item.id, type: 'USE' });
  });

  it('2: cooks dishes independently and checks only uncooked ingredients', async () => {
    const a = await seedItem(),
      b = await seedItem();
    const meal = await planMeal([
      [{ itemId: a.id, quantity: '1' }],
      [{ itemId: b.id, quantity: '2' }],
    ]);
    const recipeA = await prisma.recipeIngredient.findFirstOrThrow({
      where: { itemId: a.id },
    });
    const dishA = meal.dishes.find(
      (dish) => dish.recipeId === recipeA.recipeId,
    )!;
    const dishB = meal.dishes.find((dish) => dish.id !== dishA.id)!;
    const first = await cook(
      meal,
      [{ itemId: a.id, quantity: '1' }],
      [],
      [dishA.id],
    );
    expect(first.meal.status).toBe('PLANNED');
    const detail = await http('get', `${base()}/meals/${meal.id}`).expect(200);
    expect(detail.body.stockCheck.items).toEqual([
      expect.objectContaining({ itemId: b.id, required: '2', available: '5' }),
    ]);
    expect(
      (await cook(meal, [{ itemId: b.id, quantity: '2' }], [], [dishB.id])).meal
        .status,
    ).toBe('COOKED');
  });

  it('3: accepts edited and zero quantities and reports capped shortfalls', async () => {
    for (const [quantity, deducted, shortfall, remaining] of [
      ['2', '2', '0', '3'],
      ['0', '0', '0', '5'],
      ['8', '5', '3', '0'],
    ]) {
      const item = await seedItem();
      const meal = await planMeal([[{ itemId: item.id, quantity: '1' }]]);
      const result = await cook(meal, [{ itemId: item.id, quantity }]);
      expect(result.items).toEqual([
        { itemId: item.id, requested: quantity, deducted, shortfall },
      ]);
      expect(await batchQty(item.id)).toEqual([remaining]);
      if (quantity === '0') {
        expect(await counts(result.cookId)).toEqual({
          actions: 0,
          states: 0,
          undos: 0,
        });
        expect(result.undo.eligible).toBe(true);
        const reverted = await undo(meal, result.cookId).expect(200);
        expect(reverted.body).toMatchObject({
          undos: [],
          meal: { status: 'PLANNED' },
        });
      }
    }
  });

  it('4: leaves expired batches untouched', async () => {
    const item = await seedItem('QUANTITY', {}, [
      { quantity: '7', days: -3 },
      { quantity: '1', days: 2 },
    ]);
    const ingredients = [{ itemId: item.id, quantity: '3' }];
    const result = await cook(await planMeal([ingredients]), ingredients);
    expect(result.items[0]).toMatchObject({ deducted: '1', shortfall: '2' });
    expect(await batchQty(item.id)).toEqual(['7', '0']);
  });

  it('5: auto-opens stock and reports cook undo unsupported', async () => {
    const item = await seedItem('QUANTITY', { opened: true }, [
      { quantity: '2', days: 10 },
    ]);
    const ingredients = [{ itemId: item.id, quantity: '0.5' }];
    const meal = await planMeal([ingredients]);
    const preview = await http(
      'get',
      `${base()}/meals/${meal.id}/cook-preview?dishIds=${meal.dishes[0].id}`,
    ).expect(200);
    expect(preview.body).toMatchObject({
      undoable: false,
      notUndoableItems: [{ itemId: item.id }],
    });
    const result = await cook(meal, ingredients);
    const batches = await prisma.stockBatch.findMany({
      where: { itemId: item.id },
    });
    expect(batches.find((batch) => !batch.openedAt)?.quantity.toFixed()).toBe(
      '1',
    );
    const opened = batches.find((batch) => batch.openedAt)!;
    expect(opened.quantity.toFixed()).toBe('0.5');
    expect(opened.openedUseByDate?.toISOString().slice(0, 10)).toBe(
      addCalendarDays(today(), 4),
    );
    expect(await counts(result.cookId)).toMatchObject({ actions: 2 });
    expect(result.undo).toMatchObject({
      eligible: false,
      reason: 'UNDO_UNSUPPORTED',
    });
    expect((await undo(meal, result.cookId).expect(409)).body.message).toBe(
      'UNDO_UNSUPPORTED',
    );
  });

  it('6: preserves omitted states, applies changes and skips same-state updates', async () => {
    const level = await seedItem('FIVE_LEVEL'),
      presence = await seedItem('PRESENCE_BACKUP');
    const recipes = [[{ itemId: level.id }, { itemId: presence.id }]];
    const unchanged = await cook(await planMeal(recipes), []);
    expect(await counts(unchanged.cookId)).toMatchObject({ states: 0 });
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: level.id } }),
    ).toMatchObject({ currentLevel: 'FULL' });
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: presence.id } }),
    ).toMatchObject({ isPresent: true });
    const states = [
      { itemId: level.id, level: 'HALF' },
      { itemId: presence.id, present: false },
    ];
    const changedMeal = await planMeal(recipes);
    const changed = await cook(changedMeal, [], states);
    expect(await counts(changed.cookId)).toMatchObject({ states: 2 });
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: level.id } }),
    ).toMatchObject({ currentLevel: 'HALF' });
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: presence.id } }),
    ).toMatchObject({ isPresent: false });
    const same = await cook(await planMeal(recipes), [], states);
    expect(await counts(same.cookId)).toMatchObject({ states: 0 });
    await undo(changedMeal, changed.cookId).expect(200);
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: level.id } }),
    ).toMatchObject({ currentLevel: 'FULL' });
    expect(
      await prisma.inventoryItem.findUnique({ where: { id: presence.id } }),
    ).toMatchObject({ isPresent: true });
  });

  it('7: rejects a changed ingredient set after preview without deductions', async () => {
    const a = await seedItem(),
      b = await seedItem();
    const ingredients = [{ itemId: a.id, quantity: '1' }];
    const meal = await planMeal([ingredients]);
    await http(
      'get',
      `${base()}/meals/${meal.id}/cook-preview?dishIds=${meal.dishes[0].id}`,
    ).expect(200);
    await http('put', `${base()}/recipes/${meal.dishes[0].recipeId}`)
      .send({
        name: randomUUID(),
        servings: 1,
        ingredients: [{ itemId: b.id, quantity: '2' }],
      })
      .expect(200);
    const response = await http('post', `${base()}/meals/${meal.id}/cook`)
      .send(payload(meal, ingredients))
      .expect(409);
    expect(response.body.code).toBe('COOK_PREVIEW_CHANGED');
    expect(await batchQty(a.id)).toEqual(['5']);
    expect(await batchQty(b.id)).toEqual(['5']);
    expect(await prisma.mealCook.count({ where: { mealId: meal.id } })).toBe(0);
  });

  it('8: serializes concurrent cooks of the same dish', async () => {
    const item = await seedItem();
    const ingredients = [{ itemId: item.id, quantity: '1' }];
    const meal = await planMeal([ingredients, ingredients]);
    const body = payload(meal, ingredients, [], [meal.dishes[0].id]);
    const settled = await Promise.allSettled([
      http('post', `${base()}/meals/${meal.id}/cook`).send(body),
      http('post', `${base()}/meals/${meal.id}/cook`).send(body),
    ]);
    const responses = settled.map((entry) => {
      if (entry.status === 'rejected') throw entry.reason;
      return entry.value;
    });
    expect(
      responses.map((response) => response.status).sort((a, b) => a - b),
    ).toEqual([200, 409]);
    const rejected = responses.find((response) => response.status === 409)!;
    expect(['DISH_ALREADY_COOKED', 'MEAL_NOT_EDITABLE']).toContain(
      rejected.body.code ?? rejected.body.message,
    );
    expect(await batchQty(item.id)).toEqual(['4']);
    expect(await prisma.mealCook.count({ where: { mealId: meal.id } })).toBe(1);
  });

  it('9: rolls back earlier quantity deductions when a later transition fails', async () => {
    const quantity = await seedItem(),
      level = await seedItem('FIVE_LEVEL');
    const ingredients = [{ itemId: quantity.id, quantity: '2' }];
    const meal = await planMeal([[...ingredients, { itemId: level.id }]]);
    // Same-state inputs are skipped before writes. Inject a failure at the
    // transaction-aware state boundary to exercise rollback after real Use writes.
    const transition = vi
      .spyOn(app.get(InventoryStateService), 'transitionInTransaction')
      .mockRejectedValueOnce(new ConflictException('UNDO_TARGET_CHANGED'));
    try {
      await http('post', `${base()}/meals/${meal.id}/cook`)
        .send(payload(meal, ingredients, [{ itemId: level.id, level: 'HALF' }]))
        .expect(409);
      expect(transition).toHaveBeenCalledOnce();
    } finally {
      transition.mockRestore();
    }
    expect(await batchQty(quantity.id)).toEqual(['5']);
    expect(
      await prisma.inventoryAction.count({ where: { itemId: quantity.id } }),
    ).toBe(0);
    expect(
      await prisma.inventoryStateAction.count({ where: { itemId: level.id } }),
    ).toBe(0);
    expect(await prisma.mealCook.count({ where: { mealId: meal.id } })).toBe(0);
    expect(
      await prisma.mealDish.findMany({ where: { mealId: meal.id } }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cookedAt: null, cookId: null }),
      ]),
    );
    expect(
      await prisma.meal.findUnique({ where: { id: meal.id } }),
    ).toMatchObject({ status: 'PLANNED' });
  });

  it('10: restores stock and meal state once and replays stored undo results', async () => {
    const item = await seedItem('QUANTITY', {}, [
      { quantity: '2', days: 2 },
      { quantity: '4', days: 10 },
    ]);
    const ingredients = [{ itemId: item.id, quantity: '3' }];
    const meal = await planMeal([ingredients]);
    const result = await cook(meal, ingredients);
    const first = await undo(meal, result.cookId).expect(200);
    expect(first.body).toMatchObject({
      alreadyUndone: false,
      cookId: result.cookId,
      meal: {
        status: 'PLANNED',
        dishes: [{ cookedAt: null, cookedByUserId: null, cookId: null }],
      },
    });
    expect(first.body.undoneAt).toBeTruthy();
    expect(await batchQty(item.id)).toEqual(['2', '4']);
    const repeated = await undo(meal, result.cookId).expect(200);
    expect(repeated.body).toMatchObject({
      alreadyUndone: true,
      undos: first.body.undos,
      undoneAt: first.body.undoneAt,
    });
    expect(await batchQty(item.id)).toEqual(['2', '4']);
    expect(await counts(result.cookId)).toMatchObject({ undos: 1 });
  });

  it('11: rejects expired, foreign-actor and changed-stock undo atomically', async () => {
    for (const reason of [
      'UNDO_WINDOW_EXPIRED',
      'UNDO_ACTOR_REQUIRED',
      'UNDO_STOCK_CHANGED',
    ]) {
      const a = await seedItem(),
        b = await seedItem();
      const ingredients = [
        { itemId: a.id, quantity: '1' },
        { itemId: b.id, quantity: '1' },
      ];
      const meal = await planMeal([ingredients]);
      const result = await cook(meal, ingredients);
      if (reason === 'UNDO_WINDOW_EXPIRED') {
        const createdAt = new Date(Date.now() - 3 * 60 * 1000);
        await prisma.mealCook.update({
          where: { id: result.cookId },
          data: { createdAt },
        });
        await prisma.inventoryAction.updateMany({
          where: { mealCookId: result.cookId },
          data: { createdAt },
        });
      }
      if (reason === 'UNDO_STOCK_CHANGED')
        await http('post', `${base()}/items/${b.id}/use`)
          .send({ quantity: '1' })
          .expect(201);
      const response = await undo(
        meal,
        result.cookId,
        reason === 'UNDO_ACTOR_REQUIRED' ? member : owner,
      ).expect(reason === 'UNDO_ACTOR_REQUIRED' ? 403 : 409);
      expect(response.body.message).toBe(reason);
      expect(await batchQty(a.id)).toEqual(['4']);
      expect(await batchQty(b.id)).toEqual([
        reason === 'UNDO_STOCK_CHANGED' ? '3' : '4',
      ]);
      expect(await counts(result.cookId)).toMatchObject({ undos: 0 });
      expect(
        await prisma.mealCook.findUnique({ where: { id: result.cookId } }),
      ).toMatchObject({ undoneAt: null });
      expect(
        await prisma.mealDish.count({
          where: {
            mealId: meal.id,
            cookId: result.cookId,
            cookedAt: { not: null },
          },
        }),
      ).toBe(1);
      const detail = await http(
        'get',
        `${base()}/meals/${meal.id}`,
        reason === 'UNDO_ACTOR_REQUIRED' ? member : owner,
      ).expect(200);
      expect(detail.body.cooks[0].undo).toMatchObject({
        eligible: false,
        reason,
      });
    }
  });

  it('12: rejects per-item undo of cook actions, including after cook undo', async () => {
    const item = await seedItem();
    const ingredients = [{ itemId: item.id, quantity: '1' }];
    const meal = await planMeal([ingredients]);
    const result = await cook(meal, ingredients);
    const action = await prisma.inventoryAction.findFirstOrThrow({
      where: { mealCookId: result.cookId },
    });
    for (const alreadyUndone of [false, true]) {
      if (alreadyUndone) await undo(meal, result.cookId).expect(200);
      const response = await http('post', `${base()}/items/${item.id}/undo`)
        .send({ actionKind: 'INVENTORY', actionId: action.id })
        .expect(409);
      expect(response.body.message).toBe('UNDO_PART_OF_MEAL_COOK');
    }
  });

  it('13: ends a partly cooked meal as COOKED and an untouched meal as CANCELLED', async () => {
    const item = await seedItem();
    const ingredients = [{ itemId: item.id, quantity: '1' }];
    const partial = await planMeal([ingredients, ingredients]);
    const result = await cook(partial, ingredients, [], [partial.dishes[0].id]);
    expect(
      (await http('post', `${base()}/meals/${partial.id}/cancel`).expect(200))
        .body.status,
    ).toBe('COOKED');
    expect((await undo(partial, result.cookId).expect(409)).body.message).toBe(
      'MEAL_NOT_EDITABLE',
    );
    const untouched = await planMeal([ingredients]);
    expect(
      (await http('post', `${base()}/meals/${untouched.id}/cancel`).expect(200))
        .body.status,
    ).toBe('CANCELLED');
  });

  it('14: permits members and blocks outsiders from preview, cook and undo', async () => {
    const item = await seedItem();
    const ingredients = [{ itemId: item.id, quantity: '1' }];
    const meal = await planMeal([ingredients]);
    const preview = await http(
      'get',
      `${base()}/meals/${meal.id}/cook-preview?dishIds=${meal.dishes[0].id}`,
      outsider,
    ).expect(403);
    expect(preview.body.message).toBe('HOUSEHOLD_MEMBERSHIP_REQUIRED');
    const blocked = await http(
      'post',
      `${base()}/meals/${meal.id}/cook`,
      outsider,
    )
      .send(payload(meal, ingredients))
      .expect(403);
    expect(blocked.body.message).toBe('HOUSEHOLD_MEMBERSHIP_REQUIRED');
    const result = await cook(meal, ingredients, [], undefined, member);
    expect(
      (await undo(meal, result.cookId, outsider).expect(403)).body.message,
    ).toBe('HOUSEHOLD_MEMBERSHIP_REQUIRED');
    await undo(meal, result.cookId, member).expect(200);
  });

  it('15: purges a scheduled household containing a cook and its linked actions', async () => {
    const householdId = await household();
    const item = await seedItem('QUANTITY', { householdId });
    const ingredients = [{ itemId: item.id, quantity: '1' }];
    const meal = await planMeal([ingredients], householdId);
    const result = await cook(
      meal,
      ingredients,
      [],
      undefined,
      owner,
      householdId,
    );
    const requestId = randomUUID(),
      cutoff = new Date(Date.now() - 60000);
    await prisma.household.update({
      where: { id: householdId },
      data: {
        deletionRequestId: requestId,
        deletionRequestedAt: new Date(Date.now() - 30000),
        deletionDueAt: new Date(Date.now() - 1000),
      },
    });
    await app
      .get(HouseholdPurgeService)
      .executeScheduledDeletion(householdId, requestId, cutoff);
    expect(
      await prisma.household.findUnique({ where: { id: householdId } }),
    ).toBeNull();
    expect(await prisma.meal.findUnique({ where: { id: meal.id } })).toBeNull();
    expect(
      await prisma.mealCook.findUnique({ where: { id: result.cookId } }),
    ).toBeNull();
    expect(await prisma.mealDish.count({ where: { mealId: meal.id } })).toBe(0);
    expect(await counts(result.cookId)).toEqual({
      actions: 0,
      states: 0,
      undos: 0,
    });
    expect(
      await prisma.household.findUnique({ where: { id: home } }),
    ).not.toBeNull();
  });
});
