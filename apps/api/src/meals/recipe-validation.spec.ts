import {
  parseRecipeInput,
  validateIngredientAgainstItem,
} from './recipe-validation.js';

const valid = { name: 'Soup', servings: 4, ingredients: [{ itemId: 'item' }] };

describe('Recipe input', () => {
  it('shares catalog NFKC, whitespace and case normalization', () => {
    expect(
      parseRecipeInput({ ...valid, name: '  Ｐhở \t Bò  ' }),
    ).toMatchObject({
      name: 'Phở Bò',
      nameKey: 'phở bò',
      ingredients: [{ itemId: 'item', quantity: null }],
    });
    expect(
      parseRecipeInput({ ...valid, name: 'a'.repeat(80), servings: 1 }).name,
    ).toHaveLength(80);
    expect(parseRecipeInput({ ...valid, servings: 50 }).servings).toBe(50);
  });

  it.each([undefined, null, 1, '', ' \t '])(
    'rejects missing name %s',
    (name) => {
      expect(() => parseRecipeInput({ ...valid, name })).toThrow(
        'RECIPE_NAME_REQUIRED',
      );
    },
  );
  it('rejects long names', () => {
    expect(() => parseRecipeInput({ ...valid, name: 'a'.repeat(81) })).toThrow(
      'RECIPE_NAME_TOO_LONG',
    );
  });
  it.each([0, 51, 2.5, '4', NaN, null, undefined])(
    'rejects servings %s',
    (servings) => {
      expect(() => parseRecipeInput({ ...valid, servings })).toThrow(
        'RECIPE_SERVINGS_INVALID',
      );
    },
  );
  it.each([
    null,
    [],
    Array.from({ length: 51 }, (_, i) => ({ itemId: `${i}` })),
  ])('rejects ingredient count', (ingredients) => {
    expect(() => parseRecipeInput({ ...valid, ingredients })).toThrow(
      'RECIPE_INGREDIENTS_COUNT_INVALID',
    );
  });
  it('rejects duplicate items', () => {
    expect(() =>
      parseRecipeInput({
        ...valid,
        ingredients: [{ itemId: 'i' }, { itemId: 'i' }],
      }),
    ).toThrow('RECIPE_INGREDIENT_DUPLICATE');
  });
  it.each([
    null,
    [],
    'body',
    { ...valid, extra: true },
    { ...valid, ingredients: [null] },
    { ...valid, ingredients: [{ itemId: ' ' }] },
    { ...valid, ingredients: [{ itemId: 2 }] },
    { ...valid, ingredients: [{ itemId: 'i', extra: true }] },
    { ...valid, ingredients: [{ itemId: 'i', quantity: 2 }] },
  ])('rejects malformed input', (input) => {
    expect(() => parseRecipeInput(input)).toThrow('RECIPE_INPUT_INVALID');
  });
});

describe('Recipe ingredient quantity', () => {
  const item = { archivedAt: null, trackingMode: 'QUANTITY' as const };
  it('requires a quantity', () => {
    expect(() =>
      validateIngredientAgainstItem(
        parseRecipeInput(valid).ingredients[0],
        item,
      ),
    ).toThrow('RECIPE_INGREDIENT_QUANTITY_REQUIRED');
  });
  it.each(['0', '-1', '1.1234567', '1000000000000', '1e2', '', 'NaN'])(
    'rejects %s',
    (quantity) => {
      expect(() =>
        validateIngredientAgainstItem({ itemId: 'i', quantity }, item),
      ).toThrow('RECIPE_INGREDIENT_QUANTITY_INVALID');
    },
  );
  it.each(['1.5', '0.000001', '999999999999.999999'])(
    'accepts %s',
    (quantity) => {
      expect(() =>
        validateIngredientAgainstItem({ itemId: 'i', quantity }, item),
      ).not.toThrow();
    },
  );
  it.each(['FIVE_LEVEL', 'PRESENCE_BACKUP'] as const)(
    'requires null for %s',
    (trackingMode) => {
      expect(() =>
        validateIngredientAgainstItem(
          { itemId: 'i', quantity: '1' },
          { ...item, trackingMode },
        ),
      ).toThrow('RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED');
      expect(() =>
        validateIngredientAgainstItem(
          { itemId: 'i', quantity: null },
          { ...item, trackingMode },
        ),
      ).not.toThrow();
    },
  );
});
