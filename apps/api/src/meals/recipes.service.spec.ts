import { Prisma } from '../generated/prisma/client.js';
import { requireActiveHousehold } from '../households/active-household.js';
import { RecipesService } from './recipes.service.js';

vi.mock('../households/active-household.js', () => ({
  requireActiveHousehold: vi.fn(),
}));

const input = {
  name: 'Soup',
  servings: 2,
  ingredients: [{ itemId: 'item', quantity: '1.5' }],
};
function setup() {
  const detail = {
    id: 'recipe',
    name: 'Soup',
    servings: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
    ingredients: [
      {
        id: 'ingredient',
        itemId: 'item',
        quantity: new Prisma.Decimal('1.5'),
        item: {
          id: 'item',
          name: 'Milk',
          trackingMode: 'QUANTITY',
          primaryUnit: 'l',
          archivedAt: null as Date | null,
          illustrationKey: null,
        },
      },
    ],
  };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'recipe' }]),
    inventoryItem: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { id: 'item', archivedAt: null, trackingMode: 'QUANTITY' },
        ]),
    },
    recipe: {
      findFirst: vi
        .fn()
        .mockImplementation((args: { select: { ingredients?: unknown } }) =>
          Promise.resolve(args.select.ingredients ? detail : null),
        ),
      findMany: vi
        .fn()
        .mockResolvedValue([{ id: 'recipe', _count: { ingredients: 1 } }]),
      create: vi.fn().mockResolvedValue({ id: 'recipe' }),
      update: vi.fn().mockResolvedValue({ id: 'recipe' }),
    },
    mealDish: { findFirst: vi.fn().mockResolvedValue(null) },
    recipeIngredient: { deleteMany: vi.fn(), createMany: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { tx, detail, prisma, service: new RecipesService(prisma as never) };
}

describe('RecipesService', () => {
  beforeEach(() => vi.clearAllMocks());
  it('creates with actor and household, and returns decimal strings', async () => {
    const { service, tx } = setup();
    expect(await service.create('actor', 'home', input)).toMatchObject({
      ingredients: [{ quantity: '1.5' }],
    });
    expect(requireActiveHousehold).toHaveBeenCalledWith(tx, 'actor', 'home');
    expect(tx.recipe.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          householdId: 'home',
          createdByUserId: 'actor',
          nameKey: 'soup',
        }),
      }),
    );
    expect(tx.inventoryItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { householdId: 'home', id: { in: ['item'] } },
      }),
    );
  });
  it('treats a missing or foreign-household item as not found', async () => {
    const { service, tx } = setup();
    tx.inventoryItem.findMany.mockResolvedValue([]);
    await expect(service.create('actor', 'home', input)).rejects.toMatchObject({
      status: 404,
      response: { message: 'RECIPE_INGREDIENT_ITEM_NOT_FOUND' },
    });
    expect(tx.recipe.create).not.toHaveBeenCalled();
  });
  it('rejects archived items even on replacement', async () => {
    const { service, tx } = setup();
    tx.inventoryItem.findMany.mockResolvedValue([
      { id: 'item', archivedAt: new Date(), trackingMode: 'QUANTITY' },
    ]);
    await expect(
      service.update('actor', 'home', 'recipe', input),
    ).rejects.toMatchObject({
      status: 409,
      response: { message: 'RECIPE_INGREDIENT_ITEM_ARCHIVED' },
    });
    expect(tx.recipeIngredient.deleteMany).not.toHaveBeenCalled();
  });
  it.each(['create', 'update'] as const)(
    'maps %s P2002 outside transaction',
    async (method) => {
      const { service, tx } = setup();
      tx.recipe[method].mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );
      const result =
        method === 'create'
          ? service.create('actor', 'home', input)
          : service.update('actor', 'home', 'recipe', input);
      await expect(result).rejects.toMatchObject({
        status: 409,
        response: { message: 'RECIPE_NAME_EXISTS' },
      });
    },
  );
  it('rejects an active duplicate in the precheck', async () => {
    const { service, tx } = setup();
    tx.recipe.findFirst.mockResolvedValue({ id: 'duplicate' });
    await expect(service.create('actor', 'home', input)).rejects.toThrow(
      'RECIPE_NAME_EXISTS',
    );
  });
  it.each(['update', 'archive'] as const)(
    'rejects missing or archived recipe on %s',
    async (method) => {
      const { service, tx } = setup();
      tx.$queryRaw.mockResolvedValue([]);
      await expect(
        method === 'update'
          ? service.update('actor', 'home', 'recipe', input)
          : service.archive('actor', 'home', 'recipe'),
      ).rejects.toThrow('RECIPE_NOT_FOUND');
    },
  );
  it('replaces ingredients in order in one transaction and excludes itself from name lookup', async () => {
    const { service, tx, prisma } = setup();
    await service.update('actor', 'home', 'recipe', input);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.recipe.findFirst).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          householdId: 'home',
          nameKey: 'soup',
          archivedAt: null,
          id: { not: 'recipe' },
        },
      }),
    );
    expect(tx.recipeIngredient.deleteMany).toHaveBeenCalledWith({
      where: { recipeId: 'recipe' },
    });
    expect(tx.recipeIngredient.createMany).toHaveBeenCalledWith({
      data: [{ recipeId: 'recipe', itemId: 'item', quantity: '1.5' }],
    });
    expect(
      tx.recipeIngredient.deleteMany.mock.invocationCallOrder[0],
    ).toBeLessThan(tx.recipeIngredient.createMany.mock.invocationCallOrder[0]);
  });
  it('reads retained quantities after item archive and mode change', async () => {
    const { service, detail } = setup();
    detail.ingredients[0].item.archivedAt = new Date();
    detail.ingredients[0].item.trackingMode = 'FIVE_LEVEL';
    expect(await service.detail('actor', 'home', 'recipe')).toMatchObject({
      ingredients: [
        {
          quantity: '1.5',
          item: { trackingMode: 'FIVE_LEVEL', archivedAt: expect.any(Date) },
        },
      ],
    });
  });
  it('lists active recipes with counts and stable ordering', async () => {
    const { service, tx } = setup();
    expect(await service.list('actor', 'home')).toEqual([
      { id: 'recipe', ingredientCount: 1 },
    ]);
    expect(tx.recipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { householdId: 'home', archivedAt: null },
        orderBy: [{ nameKey: 'asc' }, { id: 'asc' }],
      }),
    );
  });
  it('blocks archive after locking a recipe used by a planned meal', async () => {
    const { service, tx } = setup();
    tx.mealDish.findFirst.mockResolvedValue({ id: 'dish' });
    await expect(service.archive('actor', 'home', 'recipe')).rejects.toThrow(
      'RECIPE_IN_PLANNED_MEAL',
    );
    expect(tx.recipe.update).not.toHaveBeenCalled();
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.mealDish.findFirst.mock.invocationCallOrder[0],
    );
  });
  it('archives without removing ingredients', async () => {
    const { service, tx } = setup();
    await service.archive('actor', 'home', 'recipe');
    expect(tx.recipe.update).toHaveBeenCalledWith({
      where: { id: 'recipe' },
      data: { archivedAt: expect.any(Date) },
    });
    expect(tx.recipeIngredient.deleteMany).not.toHaveBeenCalled();
  });
  it('returns not found for missing detail', async () => {
    const { service, tx } = setup();
    tx.recipe.findFirst.mockResolvedValue(null);
    await expect(service.detail('actor', 'home', 'recipe')).rejects.toThrow(
      'RECIPE_NOT_FOUND',
    );
  });
});
