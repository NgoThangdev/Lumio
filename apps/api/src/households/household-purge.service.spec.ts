import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HouseholdPurgeService } from './household-purge.service.js';

describe('HouseholdPurgeService', () => {
  it('removes household recipe ingredients and recipes before inventory items', async () => {
    let ingredientsRemain = true;
    let recipesRemain = true;
    const tx = {
      ...Object.fromEntries(
        [
          'locationStockCheck',
          'tripStockCheck',
          'shoppingEntry',
          'householdInvitation',
          'inventoryUndo',
          'openTransfer',
          'actionBatchAllocation',
          'inventoryItemChange',
          'inventoryAction',
          'inventoryStateAction',
          'inventoryItemTag',
          'stockBatch',
          'shoppingTrip',
          'category',
          'location',
          'tag',
          'membership',
        ].map((model) => [model, { deleteMany: vi.fn() }]),
      ),
      $queryRaw: vi.fn().mockResolvedValue([]),
      shoppingEntry: { deleteMany: vi.fn() },
      mealDish: { deleteMany: vi.fn() },
      mealCook: { deleteMany: vi.fn() },
      inventoryAction: { deleteMany: vi.fn() },
      inventoryStateAction: { deleteMany: vi.fn() },
      meal: { deleteMany: vi.fn() },
      recipeIngredient: {
        deleteMany: vi.fn(() => {
          ingredientsRemain = false;
        }),
      },
      recipe: {
        deleteMany: vi.fn(() => {
          expect(ingredientsRemain).toBe(false);
          recipesRemain = false;
        }),
      },
      inventoryItem: {
        findMany: vi.fn().mockResolvedValue([{ id: 'item-id' }]),
        deleteMany: vi.fn(() => {
          expect(ingredientsRemain).toBe(false);
          expect(recipesRemain).toBe(false);
        }),
      },
      household: { delete: vi.fn() },
    };
    const service = new HouseholdPurgeService({} as PrismaService);

    await service.purge(
      tx as unknown as Prisma.TransactionClient,
      'household-id',
    );

    expect(tx.recipeIngredient.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { recipe: { householdId: 'household-id' } },
    });
    expect(tx.recipe.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { householdId: 'household-id' },
    });
    expect(
      tx.shoppingEntry.deleteMany.mock.invocationCallOrder[0],
    ).toBeLessThan(tx.mealDish.deleteMany.mock.invocationCallOrder[0]);
    expect(tx.mealDish.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      tx.meal.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.meal.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      tx.recipe.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.mealCook.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { meal: { householdId: 'household-id' } },
    });
    for (const model of [
      'inventoryAction',
      'inventoryStateAction',
      'mealDish',
    ] as const)
      expect(tx[model].deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
        tx.mealCook.deleteMany.mock.invocationCallOrder[0],
      );
    expect(tx.mealCook.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      tx.meal.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.inventoryItem.deleteMany).toHaveBeenCalledOnce();
    expect(tx.household.delete).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'household-id' },
    });
  });
});
