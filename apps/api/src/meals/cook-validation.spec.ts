import { Prisma } from '../generated/prisma/browser.js';
import { UNDO_WINDOW_MS } from '../inventory/undo-eligibility.js';
import { type StockCheckItem } from './meal-stock-check.js';
import {
  assertQuantitySet,
  capDeduction,
  cookUndoInfo,
  mergeCookItems,
  parseCookInput,
  parseDishIdsQuery,
  resolveStateUpdates,
  selectCookDishes,
  type CookDish,
} from './cook-validation.js';

const decimal = (value: string | number) => new Prisma.Decimal(value);
const item: StockCheckItem = {
  id: 'i',
  name: 'Rice',
  trackingMode: 'QUANTITY',
  primaryUnit: 'kg',
  archivedAt: null,
  openedTrackingEnabled: false,
  currentLevel: null,
  isPresent: null,
  backupCount: 0,
  batches: [],
};
const dish: CookDish = {
  id: 'd',
  recipeId: 'r',
  recipeName: 'Rice dish',
  servings: 3,
  recipeServings: 2,
  cookedAt: null,
  ingredients: [{ itemId: 'i', quantity: decimal(2) }],
};
const body = { dishIds: ['d'], quantities: [{ itemId: 'i', quantity: '0' }] };

describe('cook validation', () => {
  it('parses, trims and deduplicates query IDs', () => {
    expect(parseDishIdsQuery(' a, b,a,, ')).toEqual(['a', 'b']);
    expect(() => parseDishIdsQuery(' , ')).toThrow('INVALID_DISH_IDS');
    expect(() => parseDishIdsQuery(undefined)).toThrow('INVALID_DISH_IDS');
  });
  it.each([[], null, [''], [1]])('rejects invalid dish IDs %j', (dishIds) => {
    expect(() => parseCookInput({ ...body, dishIds })).toThrow(
      'INVALID_DISH_IDS',
    );
  });
  it('accepts zero quantities and deduplicates dish IDs', () => {
    const parsed = parseCookInput({ ...body, dishIds: ['d', 'd'] });
    expect(parsed.dishIds).toEqual(['d']);
    expect(parsed.quantities.get('i')!.isZero()).toBe(true);
  });
  it.each([1, '-1', '1.0000001', '1e2', '1000000000000', null])(
    'rejects invalid quantity %j',
    (quantity) => {
      expect(() =>
        parseCookInput({ ...body, quantities: [{ itemId: 'i', quantity }] }),
      ).toThrow('INVALID_QUANTITY');
    },
  );
  it('rejects duplicate and missing quantity IDs', () => {
    expect(() =>
      parseCookInput({
        ...body,
        quantities: [...body.quantities, ...body.quantities],
      }),
    ).toThrow('INVALID_QUANTITY');
    expect(() =>
      parseCookInput({ ...body, quantities: [{ quantity: '1' }] }),
    ).toThrow('INVALID_QUANTITY');
  });
  it.each(
    [
      [{ itemId: 'i', level: 'FULL', present: true }],
      [{ itemId: 'i', present: 1 }],
      [{ itemId: 'i', level: 'INVALID' }],
      [
        { itemId: 'i', present: true },
        { itemId: 'i', present: false },
      ],
    ].map((states) => ({ states })),
  )('rejects invalid states %j', ({ states }) => {
    expect(() => parseCookInput({ ...body, states })).toThrow(
      'INVALID_STATE_UPDATE',
    );
  });
  it('rejects unknown and cooked dishes', () => {
    expect(() => selectCookDishes([dish], ['missing'])).toThrow();
    expect(() =>
      selectCookDishes([{ ...dish, cookedAt: new Date() }], ['d']),
    ).toThrow();
  });
  it('merges scaled quantities and dish provenance', () => {
    const result = mergeCookItems(
      [dish, { ...dish, id: 'd2', servings: 1 }],
      new Map([['i', item]]),
    );
    expect(result.items[0].recipeQuantity!.toFixed()).toBe('4');
    expect(result.items[0].dishes.map((row) => row.dishId)).toEqual([
      'd',
      'd2',
    ]);
  });
  it('propagates null without returning a partial sum and splits archived items', () => {
    const dishes = [
      dish,
      { ...dish, id: 'd2', ingredients: [{ itemId: 'i', quantity: null }] },
    ];
    expect(
      mergeCookItems(dishes, new Map([['i', item]])).items[0].recipeQuantity,
    ).toBeNull();
    const result = mergeCookItems(
      dishes,
      new Map([['i', { ...item, archivedAt: new Date() }]]),
    );
    expect(result.items).toEqual([]);
    expect(result.archivedItems).toHaveLength(1);
    expect(() =>
      assertQuantitySet(
        result.items.map((row) => row.item.id),
        ['i'],
      ),
    ).toThrow();
  });
  it('ignores cooked dishes', () => {
    expect(
      mergeCookItems(
        [{ ...dish, cookedAt: new Date() }],
        new Map([['i', item]]),
      ).items,
    ).toEqual([]);
  });
  it('requires the exact quantity set', () => {
    expect(() => assertQuantitySet(['i'], ['i'])).not.toThrow();
    expect(() => assertQuantitySet(['i'], [])).toThrow();
    expect(() => assertQuantitySet(['i'], ['i', 'extra'])).toThrow();
  });
  it('validates state modes, skips equal values, and rejects archived items', () => {
    const states = new Map([['i', { level: 'FULL' as const }]]);
    expect(() => resolveStateUpdates(states, new Map())).toThrow(
      'INVALID_STATE_UPDATE',
    );
    expect(() => resolveStateUpdates(states, new Map([['i', item]]))).toThrow(
      'INVALID_STATE_UPDATE',
    );
    const levelItem = {
      ...item,
      trackingMode: 'FIVE_LEVEL' as const,
      currentLevel: 'FULL' as const,
    };
    expect(resolveStateUpdates(states, new Map([['i', levelItem]]))).toEqual(
      [],
    );
    expect(
      resolveStateUpdates(
        states,
        new Map([['i', { ...levelItem, currentLevel: null }]]),
      ),
    ).toHaveLength(1);
    expect(() =>
      resolveStateUpdates(
        states,
        new Map([['i', { ...levelItem, archivedAt: new Date() }]]),
      ),
    ).toThrow('COOK_PREVIEW_CHANGED');
    const presence = new Map([['i', { present: false }]]);
    expect(
      resolveStateUpdates(
        presence,
        new Map([
          ['i', { ...item, trackingMode: 'PRESENCE_BACKUP', isPresent: false }],
        ]),
      ),
    ).toEqual([]);
  });
  it.each([
    ['2', '3', '2', '0'],
    ['5', '3', '3', '2'],
    ['0', '3', '0', '0'],
    ['5', '0', '0', '5'],
  ])('caps %s at %s', (requested, usable, deducted, shortfall) => {
    const result = capDeduction(decimal(requested), decimal(usable));
    expect(result.deducted.toFixed()).toBe(deducted);
    expect(result.shortfall.toFixed()).toBe(shortfall);
  });
  it('uses actor, undone status and the existing inclusive window boundary', () => {
    const createdAt = new Date('2026-12-12T00:00:00Z');
    const cook = { createdAt, userId: 'actor', undoneAt: null };
    const boundary = new Date(createdAt.getTime() + UNDO_WINDOW_MS);
    expect(cookUndoInfo(cook, 'actor', boundary).eligible).toBe(true);
    expect(cookUndoInfo(cook, 'actor', new Date(+boundary + 1)).reason).toBe(
      'UNDO_WINDOW_EXPIRED',
    );
    expect(cookUndoInfo(cook, 'other', createdAt).reason).toBe(
      'UNDO_ACTOR_REQUIRED',
    );
    expect(
      cookUndoInfo({ ...cook, undoneAt: createdAt }, 'other', boundary).reason,
    ).toBeNull();
  });
});
