import { MealCookService } from './meal-cook.service.js';

describe('MealCookService undo', () => {
  function setup(count = 0) {
    const cook = {
      id: 'cook',
      userId: 'actor',
      createdAt: new Date(),
      undoneAt: null as Date | null,
      inventoryActions: Array.from({ length: count }, (_, i) => ({
        id: `action-${i}`,
        itemId: `item-${i}`,
        createdAt: new Date(),
      })),
      stateActions: [],
    };
    const tx = {
      mealCook: { findFirst: vi.fn().mockResolvedValue(cook), update: vi.fn() },
      meal: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          status: 'COOKED',
          dishes: [{ cookedAt: new Date() }],
        }),
        update: vi.fn(),
      },
      mealDish: { updateMany: vi.fn() },
      inventoryUndo: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue(
        cook.inventoryActions.map((action) => ({
          id: action.itemId,
          archivedAt: null,
          openedTrackingEnabled: false,
        })),
      ),
    };
    const meals = {
      active: vi.fn((_actor, _home, work: (tx: unknown) => unknown) =>
        work(tx),
      ),
      lockMeal: vi.fn(),
      readInTransaction: vi.fn().mockResolvedValue({ status: 'PLANNED' }),
    };
    const undo = {
      checkUndoEligibility: vi.fn().mockResolvedValue({ kind: 'INVENTORY' }),
      applyUndoInTransaction: vi.fn(),
    };
    const service = new MealCookService(
      {} as never,
      meals as never,
      {} as never,
      {} as never,
      undo as never,
    );
    return {
      cook,
      tx,
      meals,
      undo,
      run: () => service.undo('actor', 'home', 'meal', 'cook'),
    };
  }
  it('checks every action before applying any undo', async () => {
    const f = setup(2);
    f.undo.checkUndoEligibility
      .mockResolvedValueOnce({ kind: 'INVENTORY' })
      .mockRejectedValueOnce(new Error('UNDO_STOCK_CHANGED'));
    await expect(f.run()).rejects.toThrow('UNDO_STOCK_CHANGED');
    expect(f.undo.applyUndoInTransaction).not.toHaveBeenCalled();
    expect(f.tx.mealDish.updateMany).not.toHaveBeenCalled();
    expect(f.tx.mealCook.update).not.toHaveBeenCalled();
    expect(f.tx.meal.update).not.toHaveBeenCalled();
    expect(f.meals.lockMeal.mock.invocationCallOrder[0]).toBeLessThan(
      f.tx.$queryRaw.mock.invocationCallOrder[0],
    );
  });
  it('unmarks a zero-action cook', async () => {
    const f = setup();
    expect(await f.run()).toMatchObject({ alreadyUndone: false, undos: [] });
    expect(f.tx.mealDish.updateMany).toHaveBeenCalledWith({
      where: { cookId: 'cook' },
      data: { cookedAt: null, cookedByUserId: null, cookId: null },
    });
    expect(f.undo.applyUndoInTransaction).not.toHaveBeenCalled();
  });
  it('replays without writes even after the deadline', async () => {
    const f = setup();
    f.cook.undoneAt = new Date();
    f.cook.createdAt = new Date(0);
    expect(await f.run()).toMatchObject({ alreadyUndone: true });
    expect(f.tx.mealDish.updateMany).not.toHaveBeenCalled();
    expect(f.tx.mealCook.update).not.toHaveBeenCalled();
    expect(f.tx.meal.update).not.toHaveBeenCalled();
  });
  it.each(['actor', 'window', 'cancelled'] as const)(
    'rejects %s before writes',
    async (condition) => {
      const f = setup();
      if (condition === 'actor') f.cook.userId = 'other';
      if (condition === 'window') f.cook.createdAt = new Date(0);
      if (condition === 'cancelled')
        f.tx.meal.findUniqueOrThrow.mockResolvedValue({
          status: 'COOKED',
          dishes: [{ cookedAt: null }],
        });
      await expect(f.run()).rejects.toThrow(
        condition === 'actor'
          ? 'UNDO_ACTOR_REQUIRED'
          : condition === 'window'
            ? 'UNDO_WINDOW_EXPIRED'
            : 'MEAL_NOT_EDITABLE',
      );
      expect(f.tx.mealDish.updateMany).not.toHaveBeenCalled();
    },
  );
});
