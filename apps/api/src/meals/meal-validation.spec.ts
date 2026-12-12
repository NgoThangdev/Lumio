import { parseMealInput, parseShortagesInput } from './meal-validation.js';

const today = '2026-12-12';
const input = { plannedDate: today, dishes: [{ recipeId: 'recipe' }] };
describe('meal validation', () => {
  it.each(['2026-12-12', '2026-12-26'])(
    'accepts date boundary %s',
    (plannedDate) => {
      expect(
        parseMealInput({ ...input, plannedDate }, today)
          .plannedDate.toISOString()
          .slice(0, 10),
      ).toBe(plannedDate);
    },
  );
  it.each(['2026-12-11', '2026-12-27'])(
    'rejects date outside window %s',
    (plannedDate) => {
      expect(() => parseMealInput({ ...input, plannedDate }, today)).toThrow(
        'PLANNED_DATE_OUT_OF_RANGE',
      );
    },
  );
  it.each(['2026-02-30', '2026-13-01', '12/12/2026', null])(
    'rejects malformed date %s',
    (plannedDate) => {
      expect(() => parseMealInput({ ...input, plannedDate }, today)).toThrow(
        'INVALID_PLANNED_DATE',
      );
    },
  );
  it.each([0, 11])('rejects %i dishes', (count) => {
    expect(() =>
      parseMealInput(
        {
          ...input,
          dishes: Array.from({ length: count }, (_, i) => ({
            recipeId: String(i),
          })),
        },
        today,
      ),
    ).toThrow('INVALID_DISHES');
  });
  it.each([1, 10])('accepts %i dishes and omitted servings', (count) => {
    const parsed = parseMealInput(
      {
        ...input,
        dishes: Array.from({ length: count }, (_, i) => ({
          recipeId: String(i),
        })),
      },
      today,
    );
    expect(parsed.dishes).toHaveLength(count);
    expect(parsed.dishes[0].servings).toBeUndefined();
  });
  it('rejects duplicates before servings validation', () => {
    expect(() =>
      parseMealInput(
        {
          ...input,
          dishes: [{ recipeId: 'r', servings: 0 }, { recipeId: 'r' }],
        },
        today,
      ),
    ).toThrow('DUPLICATE_RECIPE');
  });
  it.each([0, 51, 1.5, '2', null])('rejects servings %s', (servings) => {
    expect(() =>
      parseMealInput(
        { ...input, dishes: [{ recipeId: 'r', servings }] },
        today,
      ),
    ).toThrow('INVALID_SERVINGS');
  });
  it.each([1, 50])('accepts servings boundary %i', (servings) => {
    expect(
      parseMealInput({ ...input, dishes: [{ recipeId: 'r', servings }] }, today)
        .dishes[0].servings,
    ).toBe(servings);
  });
  it('validates shortages trip before item ids', () => {
    expect(() => parseShortagesInput({})).toThrow('INVALID_TRIP_ID');
    for (const itemIds of [
      [],
      ['a', 'a'],
      [''],
      [1],
      Array.from({ length: 501 }, (_, i) => String(i)),
    ]) {
      expect(() => parseShortagesInput({ tripId: 'trip', itemIds })).toThrow(
        'INVALID_ITEM_IDS',
      );
    }
    expect(
      parseShortagesInput({ tripId: 'trip', itemIds: ['b', 'a'] }),
    ).toEqual({ tripId: 'trip', itemIds: ['b', 'a'] });
  });
});
