import { Prisma } from '../generated/prisma/browser.js';
import {
  computeMealStockCheck,
  countShortages,
  type MealStockCheckInput,
  type StockCheckDish,
  type StockCheckItem,
} from './meal-stock-check.js';

const decimal = (value: string) => new Prisma.Decimal(value);
const date = (value: string) => new Date(`${value}T00:00:00Z`);
function batch(
  quantity: string,
  expiry: string | null = null,
  opened: string | null = null,
) {
  return {
    quantity: decimal(quantity),
    expiryDate: expiry ? date(expiry) : null,
    openedUseByDate: opened ? date(opened) : null,
  };
}
function item(overrides: Partial<StockCheckItem> = {}): StockCheckItem {
  return {
    id: 'rice',
    name: 'Rice',
    trackingMode: 'QUANTITY',
    primaryUnit: 'g',
    archivedAt: null,
    openedTrackingEnabled: false,
    currentLevel: null,
    isPresent: null,
    backupCount: 0,
    batches: [],
    ...overrides,
  };
}
function dish(overrides: Partial<StockCheckDish> = {}): StockCheckDish {
  return {
    recipeId: 'recipe',
    recipeName: 'Rice dish',
    servings: 1,
    recipeServings: 1,
    cookedAt: null,
    ingredients: [{ itemId: 'rice', quantity: decimal('300') }],
    ...overrides,
  };
}
function check(
  stock = item(),
  dishes = [dish()],
  overrides: Partial<MealStockCheckInput> = {},
) {
  return computeMealStockCheck({
    today: '2026-12-12',
    plannedDate: '2026-12-15',
    items: new Map([[stock.id, stock]]),
    dishes,
    ...overrides,
  });
}

describe('computeMealStockCheck', () => {
  it.each([
    [2, '150'],
    [6, '450'],
  ])('scales to %s servings', (servings, requiredQuantity) => {
    expect(
      check(item(), [dish({ servings, recipeServings: 4 })]).items[0]
        .requiredQuantity,
    ).toBe(requiredQuantity);
  });

  it('keeps division precision until serialization and rounds purchases up', () => {
    const result = check(item(), [
      dish({
        recipeServings: 3,
        ingredients: [{ itemId: 'rice', quantity: decimal('1') }],
      }),
    ]);
    expect(result.items[0]).toMatchObject({
      requiredQuantity: '0.333333',
      shortageQuantity: '0.333334',
    });
  });

  it('aggregates dishes before rounding and lists their recipes', () => {
    const dishes = [
      dish({
        recipeServings: 3,
        ingredients: [{ itemId: 'rice', quantity: decimal('1') }],
      }),
      dish({
        recipeId: 'second',
        recipeName: 'Second',
        recipeServings: 3,
        ingredients: [{ itemId: 'rice', quantity: decimal('1') }],
      }),
    ];
    expect(check(item(), dishes).items[0]).toMatchObject({
      requiredQuantity: '0.666667',
      dishes: [
        { recipeId: 'recipe', name: 'Rice dish' },
        { recipeId: 'second', name: 'Second' },
      ],
    });
  });

  it('excludes cooked dishes, including their missing item references', () => {
    const cooked = dish({
      cookedAt: date('2026-12-12'),
      ingredients: [{ itemId: 'missing', quantity: decimal('1') }],
    });
    expect(check(item(), [dish(), cooked]).items[0].requiredQuantity).toBe(
      '300',
    );
    expect(check(item(), [cooked]).items).toEqual([]);
  });

  it.each([
    [[], 'MISSING', '0', true],
    [[batch('100')], 'SHORT', '100', true],
    [[batch('300')], 'ENOUGH', '300', false],
  ] as const)(
    'flags lost expiry stock only when insufficient (%s)',
    (remaining, status, availableQuantity, expiresBeforeMeal) => {
      expect(
        check(item({ batches: [batch('400', '2026-12-13'), ...remaining] }))
          .items[0],
      ).toMatchObject({ status, availableQuantity, expiresBeforeMeal });
    },
  );

  it('uses the earlier after-opening expiry and includes expiry on the meal date', () => {
    expect(
      check(
        item({
          batches: [
            batch('400', '2026-12-20', '2026-12-13'),
            batch('20', '2026-12-15'),
          ],
        }),
      ).items[0],
    ).toMatchObject({
      status: 'SHORT',
      availableQuantity: '20',
      shortageQuantity: '280',
      expiresBeforeMeal: true,
    });
  });

  it.each([
    ['HALF', 0, 'ENOUGH'],
    ['EMPTY', 1, 'ENOUGH'],
    ['EMPTY', 0, 'MISSING'],
    [null, 0, 'MISSING'],
  ] as const)(
    'checks five-level stock %s with backup %s',
    (currentLevel, backupCount, status) => {
      expect(
        check(item({ trackingMode: 'FIVE_LEVEL', currentLevel, backupCount }))
          .items[0],
      ).toMatchObject({
        status,
        requiredQuantity: null,
        availableQuantity: null,
        shortageQuantity: null,
        expiresBeforeMeal: false,
      });
    },
  );

  it.each([
    [true, 0, 'ENOUGH'],
    [false, 1, 'ENOUGH'],
    [false, 0, 'MISSING'],
  ] as const)(
    'checks presence %s with backup %s',
    (isPresent, backupCount, status) => {
      expect(
        check(item({ trackingMode: 'PRESENCE_BACKUP', isPresent, backupCount }))
          .items[0],
      ).toMatchObject({
        status,
        requiredQuantity: null,
        shortageQuantity: null,
      });
    },
  );

  it.each([
    ['0', 'NEEDS_AMOUNT'],
    ['1', 'ENOUGH'],
  ] as const)(
    'checks an unknown quantity with stock %s',
    (quantity, status) => {
      expect(
        check(item({ batches: [batch(quantity)] }), [
          dish({ ingredients: [{ itemId: 'rice', quantity: null }] }),
        ]).items[0],
      ).toMatchObject({
        status,
        requiredQuantity: null,
        shortageQuantity: null,
      });
    },
  );

  it.each([
    ['0', 'NEEDS_AMOUNT', null],
    ['200', 'SHORT', '300'],
    ['500', 'ENOUGH', null],
    ['600', 'ENOUGH', null],
  ] as const)(
    'checks mixed known and unknown quantities with stock %s',
    (quantity, status, shortageQuantity) => {
      const dishes = [
        dish({ ingredients: [{ itemId: 'rice', quantity: decimal('500') }] }),
        dish({
          recipeId: 'unknown',
          ingredients: [{ itemId: 'rice', quantity: null }],
        }),
      ];
      expect(
        check(item({ batches: [batch(quantity)] }), dishes).items[0],
      ).toMatchObject({ status, requiredQuantity: '500', shortageQuantity });
    },
  );

  it('does not count archived items', () => {
    expect(
      check(
        item({
          archivedAt: date('2026-12-12'),
          batches: [batch('400', '2026-12-13')],
        }),
      ).items[0],
    ).toMatchObject({
      status: 'ITEM_ARCHIVED',
      requiredQuantity: null,
      availableQuantity: null,
      shortageQuantity: null,
      expiresBeforeMeal: false,
    });
  });

  it.each([
    [true, '2'],
    [false, '1.2'],
  ] as const)(
    'rounds container shortages only when enabled: %s',
    (openedTrackingEnabled, shortageQuantity) => {
      expect(
        check(item({ openedTrackingEnabled, batches: [batch('298.8')] }))
          .items[0].shortageQuantity,
      ).toBe(shortageQuantity);
    },
  );

  it('checks overdue meals against today without expiry warnings', () => {
    expect(
      check(item({ batches: [batch('400', '2026-12-11')] }), [dish()], {
        plannedDate: '2026-12-10',
      }),
    ).toMatchObject({
      overdue: true,
      checkDate: '2026-12-12',
      items: [
        { availableQuantity: '0', status: 'MISSING', expiresBeforeMeal: false },
      ],
    });
  });

  it('passes through trips, sorts by name and id, and counts only shortage statuses', () => {
    const stocks = [
      item({ id: 'z', name: 'Z' }),
      item({ id: 'b', name: 'A', archivedAt: date('2026-12-12') }),
      item({ id: 'a', name: 'A' }),
    ];
    const trip = { tripId: 'trip', status: 'SHOPPING' as const };
    const result = check(
      item(),
      [
        dish({
          ingredients: stocks.map((stock) => ({
            itemId: stock.id,
            quantity: decimal('1'),
          })),
        }),
      ],
      {
        items: new Map(stocks.map((stock) => [stock.id, stock])),
        activeTrips: new Map([['a', trip]]),
      },
    );
    expect(result.items.map((row) => row.itemId)).toEqual(['a', 'b', 'z']);
    expect(result.items[0].inActiveTrip).toEqual(trip);
    expect(result.items[2].inActiveTrip).toBeNull();
    expect(countShortages(result.items)).toBe(2);
  });

  it('rejects incomplete item snapshots', () => {
    expect(() => check(item(), [dish()], { items: new Map() })).toThrow(
      'Missing stock-check item: rice',
    );
  });
});
