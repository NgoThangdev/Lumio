import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { HouseholdPurgeService } from '../src/households/household-purge.service.js';
import { localCalendarDate } from '../src/inventory/plan-use.js';
import { addCalendarDays } from '../src/inventory/stock-intelligence.js';

type Actor = { id: string; cookie: string };
type Entry = {
  id: string;
  itemId: string;
  source: string;
  mealId: string | null;
  meal: { id: string; plannedDate: string } | null;
};
describe('Meals HTTP (database)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: Actor, member: Actor, outsider: Actor;
  let home: string, other: string;
  let enough: string,
    short: string,
    missing: string,
    expiring: string,
    level: string,
    presence: string,
    unknown: string,
    archived: string;
  let recipeId: string,
    secondRecipe: string,
    foreignRecipe: string,
    archivedRecipe: string;
  const users: string[] = [],
    homes: string[] = [];
  const today = () => localCalendarDate(new Date());
  const base = () => `/api/households/${home}`;
  const mealBody = () => ({
    plannedDate: addCalendarDays(today(), 3),
    dishes: [{ recipeId }],
  });
  function http(
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    actor = owner,
  ) {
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
  async function household(actor: Actor) {
    const response = await http('post', '/api/households', actor)
      .send({ name: `Meals ${randomUUID()}` })
      .expect(201);
    const id = response.body.id as string;
    homes.push(id);
    return id;
  }
  async function item(
    mode: 'QUANTITY' | 'FIVE_LEVEL' | 'PRESENCE_BACKUP',
    quantity = '0',
    expiryDate?: string,
  ) {
    const category = await prisma.category.findFirstOrThrow({
      where: { householdId: home },
    });
    const location = await prisma.location.findFirstOrThrow({
      where: { householdId: home },
    });
    const response = await http('post', `${base()}/items`)
      .send({
        name: randomUUID(),
        primaryUnit: 'box',
        trackingMode: mode,
        categoryId: category.id,
        locationId: location.id,
        initialStock:
          mode === 'QUANTITY'
            ? { quantity, expiryDate }
            : mode === 'FIVE_LEVEL'
              ? { level: 'EMPTY', backupCount: 0 }
              : { present: true, backupCount: 0 },
      })
      .expect(201);
    return response.body.id as string;
  }
  async function recipe(ingredients: { itemId: string; quantity?: string }[]) {
    const response = await http('post', `${base()}/recipes`)
      .send({ name: randomUUID(), servings: 2, ingredients })
      .expect(201);
    return response.body.id as string;
  }
  async function meal(actor = owner) {
    const response = await http('post', `${base()}/meals`, actor)
      .send(mealBody())
      .expect(201);
    return response.body.id as string;
  }
  async function trip(actor = owner) {
    const response = await http('post', `${base()}/trips`, actor)
      .send({ store: 'Meals fixture', plannedDate: today() })
      .expect(201);
    return response.body.id as string;
  }
  async function add(
    mealId: string,
    tripId: string,
    itemIds: string[],
    actor = owner,
  ) {
    return http('post', `${base()}/meals/${mealId}/shortages-to-trip`, actor)
      .send({ tripId, itemIds })
      .expect(200);
  }
  async function purge(id: string) {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Household" WHERE "id" = ${id} FOR UPDATE`;
      await app.get(HouseholdPurgeService).purge(tx, id);
    });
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
    home = await household(owner);
    other = await household(outsider);
    await prisma.membership.create({
      data: { householdId: home, userId: member.id, role: 'MEMBER' },
    });
    enough = await item('QUANTITY', '5');
    short = await item('QUANTITY', '1');
    missing = await item('QUANTITY');
    expiring = await item('QUANTITY', '2', addCalendarDays(today(), 1));
    level = await item('FIVE_LEVEL');
    presence = await item('PRESENCE_BACKUP');
    unknown = await item('FIVE_LEVEL');
    archived = await item('QUANTITY');
    recipeId = await recipe([
      { itemId: enough, quantity: '2' },
      { itemId: short, quantity: '3' },
      { itemId: missing, quantity: '1' },
      { itemId: expiring, quantity: '1' },
      { itemId: level },
      { itemId: presence },
      { itemId: unknown },
      { itemId: archived, quantity: '1' },
    ]);
    secondRecipe = await recipe([{ itemId: short, quantity: '2' }]);
    archivedRecipe = await recipe([{ itemId: missing, quantity: '1' }]);
    await http('delete', `${base()}/recipes/${archivedRecipe}`).expect(204);
    const foreign = await prisma.recipe.create({
      data: {
        householdId: other,
        createdByUserId: outsider.id,
        name: 'Foreign fixture',
        nameKey: 'foreign fixture',
        servings: 1,
      },
    });
    foreignRecipe = foreign.id;
    await prisma.inventoryItem.update({
      where: { id: unknown },
      data: { trackingMode: 'QUANTITY', currentLevel: null },
    });
    await http('post', `${base()}/items/${archived}/archive`).expect(201);
  });
  afterAll(async () => {
    if (prisma) {
      for (const id of homes)
        if (await prisma.household.findUnique({ where: { id } }))
          await purge(id);
      await prisma.userSession.deleteMany({ where: { userId: { in: users } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
    if (app) await app.close();
  });

  it('creates, reads, lists, replaces and cancels a meal', async () => {
    const id = await meal();
    const detail = await http('get', `${base()}/meals/${id}`).expect(200);
    expect(detail.body).toMatchObject({
      id,
      status: 'PLANNED',
      overdue: false,
      dishes: [{ recipeId, servings: 2, recipeServings: 2, cookedAt: null }],
    });
    const list = await http('get', `${base()}/meals`).expect(200);
    expect(list.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id, shortageCount: 5 }),
      ]),
    );
    const updated = await http('put', `${base()}/meals/${id}`)
      .send({
        plannedDate: today(),
        dishes: [{ recipeId: secondRecipe, servings: 4 }],
      })
      .expect(200);
    expect(updated.body.dishes).toEqual([
      expect.objectContaining({ recipeId: secondRecipe, servings: 4 }),
    ]);
    await http('post', `${base()}/meals/${id}/cancel`).expect(200);
    const cancelled = await http('get', `${base()}/meals/${id}`).expect(200);
    expect(cancelled.body).toMatchObject({
      status: 'CANCELLED',
      stockCheck: { items: [] },
    });
    const after = await http('get', `${base()}/meals`).expect(200);
    expect((after.body as { id: string }[]).some((row) => row.id === id)).toBe(
      false,
    );
  });

  it('validates date windows, dish counts, duplicates and recipe ownership/lifecycle', async () => {
    for (const plannedDate of [
      addCalendarDays(today(), -1),
      addCalendarDays(today(), 15),
    ]) {
      const result = await http('post', `${base()}/meals`)
        .send({ ...mealBody(), plannedDate })
        .expect(400);
      expect(result.body.message).toBe('PLANNED_DATE_OUT_OF_RANGE');
    }
    for (const dishes of [[], Array.from({ length: 11 }, () => ({ recipeId }))])
      await http('post', `${base()}/meals`)
        .send({ ...mealBody(), dishes })
        .expect(400);
    const duplicate = await http('post', `${base()}/meals`)
      .send({ ...mealBody(), dishes: [{ recipeId }, { recipeId }] })
      .expect(400);
    expect(duplicate.body.message).toBe('DUPLICATE_RECIPE');
    for (const [id, status, code] of [
      [archivedRecipe, 409, 'RECIPE_ARCHIVED'],
      [foreignRecipe, 404, 'RECIPE_NOT_FOUND'],
    ] as const) {
      const result = await http('post', `${base()}/meals`)
        .send({ ...mealBody(), dishes: [{ recipeId: id }] })
        .expect(status);
      expect(result.body.message).toBe(code);
    }
  });

  it('rejects replacing or adding shortages for a cancelled meal', async () => {
    const id = await meal(),
      tripId = await trip();
    await http('post', `${base()}/meals/${id}/cancel`).expect(200);
    const result = await http('put', `${base()}/meals/${id}`)
      .send(mealBody())
      .expect(409);
    expect(result.body.message).toBe('MEAL_NOT_EDITABLE');
    const shortages = await http(
      'post',
      `${base()}/meals/${id}/shortages-to-trip`,
    )
      .send({ tripId, itemIds: [short] })
      .expect(409);
    expect(shortages.body.message).toBe('MEAL_NOT_EDITABLE');
  });

  it('recomputes aggregated stock statuses, expiry and active trip flags', async () => {
    const tripId = await trip();
    await http('post', `${base()}/trips/${tripId}/entries`)
      .send({ itemId: short })
      .expect(201);
    const response = await http('post', `${base()}/meals`)
      .send({
        ...mealBody(),
        dishes: [{ recipeId }, { recipeId: secondRecipe, servings: 4 }],
      })
      .expect(201);
    const rows = response.body.stockCheck.items as {
      itemId: string;
      status: string;
    }[];
    for (const [itemId, status] of [
      [enough, 'ENOUGH'],
      [short, 'SHORT'],
      [missing, 'MISSING'],
      [level, 'MISSING'],
      [presence, 'ENOUGH'],
      [unknown, 'NEEDS_AMOUNT'],
      [archived, 'ITEM_ARCHIVED'],
    ])
      expect(rows.find((row) => row.itemId === itemId)).toMatchObject({
        status,
      });
    expect(rows.find((row) => row.itemId === short)).toMatchObject({
      required: '7',
      available: '1',
      shortage: '6',
      inActiveTrip: { tripId, status: 'DRAFT' },
    });
    expect(rows.find((row) => row.itemId === expiring)).toMatchObject({
      status: 'MISSING',
      expiresBeforeMeal: true,
    });
    const id = response.body.id as string;
    await prisma.meal.update({
      where: { id },
      data: {
        plannedDate: new Date(`${addCalendarDays(today(), -1)}T00:00:00Z`),
      },
    });
    const overdue = await http('get', `${base()}/meals/${id}`).expect(200);
    expect(overdue.body).toMatchObject({
      overdue: true,
      stockCheck: { checkDate: today() },
    });
    expect(
      (overdue.body.stockCheck.items as { itemId: string }[]).find(
        (row) => row.itemId === expiring,
      ),
    ).toMatchObject({ status: 'ENOUGH', available: '2' });
  });

  it('adds shortages to Draft once and preserves existing entries', async () => {
    const id = await meal(),
      tripId = await trip();
    const first = await add(id, tripId, [short, level, unknown]);
    expect(first.body).toEqual({
      tripId,
      added: [short, level, unknown],
      alreadyInTrip: [],
      notShort: [],
    });
    const repeated = await add(id, tripId, [short]);
    expect(repeated.body).toEqual({
      tripId,
      added: [],
      alreadyInTrip: [short],
      notShort: [],
    });
    const detail = await http('get', `${base()}/trips/${tripId}`).expect(200);
    expect(
      (detail.body.entries as Entry[]).find((row) => row.itemId === short),
    ).toMatchObject({
      source: 'RECIPE',
      priority: 'MUST_BUY',
      mealId: id,
      suggestedQuantity: '2',
      suggestedReason: null,
    });
    for (const itemId of [level, unknown])
      expect(
        (detail.body.entries as Entry[]).find((row) => row.itemId === itemId),
      ).toMatchObject({ suggestedQuantity: null });
    await http('post', `${base()}/meals/${id}/cancel`).expect(200);
    const retained = await http('get', `${base()}/trips/${tripId}`).expect(200);
    expect(retained.body.entries).toEqual(detail.body.entries);
  });

  it('reports enough and archived items as notShort and rejects unrelated ids', async () => {
    const id = await meal(),
      tripId = await trip();
    expect((await add(id, tripId, [enough, archived])).body.notShort).toEqual([
      enough,
      archived,
    ]);
    const result = await http('post', `${base()}/meals/${id}/shortages-to-trip`)
      .send({ tripId, itemIds: [randomUUID()] })
      .expect(400);
    expect(result.body.code).toBe('ITEM_NOT_IN_MEAL');
  });

  it('rejects Restocked and archived trips', async () => {
    const id = await meal(),
      finished = await trip(),
      archivedTrip = await trip();
    await prisma.shoppingTrip.update({
      where: { id: finished },
      data: { status: 'RESTOCKED' },
    });
    await prisma.shoppingTrip.update({
      where: { id: archivedTrip },
      data: { archivedAt: new Date() },
    });
    for (const [tripId, message] of [
      [finished, 'This trip is already finished.'],
      [archivedTrip, 'TRIP_ARCHIVED'],
    ]) {
      const result = await http(
        'post',
        `${base()}/meals/${id}/shortages-to-trip`,
      )
        .send({ tripId, itemIds: [short] })
        .expect(409);
      expect(result.body.message).toBe(message);
    }
  });

  it('returns meal provenance only for recipe entries and preserves it during import', async () => {
    const id = await meal(),
      tripId = await trip();
    await add(id, tripId, [short]);
    await http('post', `${base()}/trips/${tripId}/entries`)
      .send({ itemId: enough })
      .expect(201);
    const detail = await http('get', `${base()}/trips/${tripId}`).expect(200);
    const entries = detail.body.entries as Entry[];
    const recipeEntry = entries.find((row) => row.itemId === short)!;
    expect(recipeEntry.meal).toEqual({
      id,
      plannedDate: mealBody().plannedDate,
    });
    expect(entries.find((row) => row.itemId === enough)?.meal).toBeNull();
    const imported = await http(
      'post',
      `${base()}/trips/${tripId}/suggestions`,
    ).expect(201);
    expect(
      (imported.body.entries as Entry[]).find((row) => row.itemId === short),
    ).toEqual(recipeEntry);
  });

  it('blocks recipe archive while planned and permits it after cancellation', async () => {
    const dedicated = await recipe([{ itemId: missing, quantity: '1' }]);
    const response = await http('post', `${base()}/meals`)
      .send({ ...mealBody(), dishes: [{ recipeId: dedicated }] })
      .expect(201);
    const result = await http(
      'delete',
      `${base()}/recipes/${dedicated}`,
    ).expect(409);
    expect(result.body.message).toBe('RECIPE_IN_PLANNED_MEAL');
    await http(
      'post',
      `${base()}/meals/${response.body.id as string}/cancel`,
    ).expect(200);
    await http('delete', `${base()}/recipes/${dedicated}`).expect(204);
  });

  it('allows a Member to create and add shortages', async () => {
    const id = await meal(member),
      tripId = await trip(member);
    expect((await add(id, tripId, [short], member)).body.added).toEqual([
      short,
    ]);
  });

  it('rejects an outsider on list, detail and create', async () => {
    const id = await meal();
    await http('get', `${base()}/meals`, outsider).expect(403);
    await http('get', `${base()}/meals/${id}`, outsider).expect(403);
    await http('post', `${base()}/meals`, outsider)
      .send(mealBody())
      .expect(403);
  });

  it('purges a household with meals and recipe shopping entries', async () => {
    const id = await meal(),
      tripId = await trip();
    await add(id, tripId, [short]);
    await purge(home);
    expect(
      await prisma.household.findUnique({ where: { id: home } }),
    ).toBeNull();
    expect(await prisma.meal.count({ where: { householdId: home } })).toBe(0);
    expect(await prisma.mealDish.count({ where: { mealId: id } })).toBe(0);
    expect(await prisma.shoppingEntry.count({ where: { tripId } })).toBe(0);
    expect(
      await prisma.household.findUnique({ where: { id: other } }),
    ).not.toBeNull();
  });
});
