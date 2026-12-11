import type { Page } from '@playwright/test';
import {
  apiJson,
  expect,
  test,
  type HouseholdFixture,
  type NamedRecord,
} from './fixtures';

type Detail = NamedRecord & {
  servings: number;
  ingredients: { itemId: string; quantity: string | null }[];
};
const base = (household: HouseholdFixture) =>
  `/households/${household.household.id}`;
async function seed(household: HouseholdFixture) {
  const quantity = await household.createItem({
    name: 'Rice',
    primaryUnit: 'kg',
  });
  const level = await apiJson<NamedRecord>(
    await household.admin.request.post(`/api${base(household)}/items`, {
      data: {
        name: `Sauce ${household.runId}`,
        primaryUnit: 'bottle',
        trackingMode: 'FIVE_LEVEL',
        categoryId: household.category.id,
        locationId: household.location.id,
        initialStock: { level: 'HALF', backupCount: 0 },
      },
    }),
  );
  return { quantity, level };
}
async function savedRecipe(household: HouseholdFixture) {
  const { quantity, level } = await seed(household);
  const recipe = await apiJson<Detail>(
    await household.admin.request.post(`/api${base(household)}/recipes`, {
      data: {
        name: `Dinner ${household.runId}`,
        servings: 2,
        ingredients: [
          { itemId: quantity.id, quantity: '0.5' },
          { itemId: level.id, quantity: null },
        ],
      },
    }),
  );
  return { quantity, level, recipe };
}
async function open(page: Page, household: HouseholdFixture, id = 'new') {
  await household.authenticate(page);
  await page.goto(`${base(household)}/meals/recipes/${id}`);
}
async function save(page: Page, household: HouseholdFixture) {
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  await expect(page).toHaveURL(`${base(household)}/meals`);
  await expect(
    page.getByRole('status').filter({ hasText: 'Recipe saved.' }),
  ).toBeVisible();
}

test('create and reopen a recipe with quantity and level ingredients', async ({
  page,
  household,
}) => {
  const { quantity, level } = await seed(household);
  await open(page, household);
  const name = `Lunch ${household.runId}`;
  await page.getByLabel('Recipe name', { exact: true }).fill(name);
  await page.getByLabel('Servings', { exact: true }).fill('3');
  const first = page.getByRole('group', { name: 'Ingredient 1', exact: true });
  await first.getByLabel('Search inventory items').fill(quantity.name);
  await first
    .getByLabel('Inventory item', { exact: true })
    .selectOption(quantity.id);
  await first.getByLabel('Quantity', { exact: true }).fill('0.75');
  await page
    .getByRole('button', { name: 'Add ingredient', exact: true })
    .click();
  const second = page.getByRole('group', { name: 'Ingredient 2', exact: true });
  await expect(
    second.getByRole('option', { name: quantity.name, exact: true }),
  ).toHaveCount(0);
  await second
    .getByLabel('Inventory item', { exact: true })
    .selectOption(level.id);
  await expect(second.getByText('Needed', { exact: true })).toBeVisible();
  await expect(second.getByLabel('Quantity', { exact: true })).toHaveCount(0);
  await save(page, household);
  await page.getByRole('link').filter({ hasText: name }).click();
  await expect(page.getByLabel('Recipe name', { exact: true })).toHaveValue(
    name,
  );
  await expect(page.getByLabel('Servings', { exact: true })).toHaveValue('3');
  await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue(
    '0.75',
  );
  await expect(page.getByText('Needed', { exact: true })).toBeVisible();
  const recipeId = page.url().split('/').pop();
  const detail = await apiJson<Detail>(
    await household.admin.request.get(
      `/api${base(household)}/recipes/${recipeId}`,
    ),
  );
  expect(detail.ingredients).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ itemId: quantity.id, quantity: '0.75' }),
      expect.objectContaining({ itemId: level.id, quantity: null }),
    ]),
  );
});

test('create a zero-stock inventory item inline and save its recipe', async ({
  page,
  household,
}) => {
  await open(page, household);
  const name = `Fresh item ${household.runId}`;
  await page
    .getByLabel('Recipe name', { exact: true })
    .fill(`Fresh recipe ${household.runId}`);
  await page
    .getByRole('button', { name: 'Create new inventory item', exact: true })
    .click();
  await page.getByLabel('Item name', { exact: true }).fill(name);
  await page.getByLabel('Unit', { exact: true }).fill('kg');
  await expect(page.getByLabel('Category', { exact: true })).not.toHaveValue(
    '',
  );
  await expect(page.getByLabel('Location', { exact: true })).not.toHaveValue(
    '',
  );
  const createdResponse = page.waitForResponse(
    (r) =>
      r.url().endsWith(`${base(household)}/items`) &&
      r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Create and select', exact: true })
    .click();
  const response = await createdResponse;
  expect(response.request().postDataJSON()).toMatchObject({
    trackingMode: 'QUANTITY',
    initialStock: { quantity: '0' },
  });
  const item = (await response.json()) as NamedRecord & { batches: unknown[] };
  expect(item.batches).toEqual([]);
  await expect(page.getByLabel('Inventory item', { exact: true })).toHaveValue(
    item.id,
  );
  await page.getByLabel('Quantity', { exact: true }).fill('1.25');
  await save(page, household);
});

test('edit quantity and remove an ingredient', async ({ page, household }) => {
  const { recipe, quantity, level } = await savedRecipe(household);
  await open(page, household, recipe.id);
  await page.getByLabel('Quantity', { exact: true }).fill('2.5');
  await page
    .locator('.recipe-ingredient')
    .filter({
      has: page.getByRole('option', { name: level.name, selected: true }),
    })
    .getByRole('button', { name: 'Remove ingredient' })
    .click();
  await save(page, household);
  const detail = await apiJson<Detail>(
    await household.admin.request.get(
      `/api${base(household)}/recipes/${recipe.id}`,
    ),
  );
  expect(detail.ingredients).toHaveLength(1);
  expect(detail.ingredients[0]).toMatchObject({
    itemId: quantity.id,
    quantity: '2.5',
  });
});

test('archive requires confirmation and removes the recipe from the list', async ({
  page,
  household,
}) => {
  const { recipe } = await savedRecipe(household);
  await open(page, household, recipe.id);
  await page
    .getByRole('button', { name: 'Delete recipe', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Confirm delete', exact: true }),
  ).toBeVisible();
  expect(
    (
      await household.admin.request.get(
        `/api${base(household)}/recipes/${recipe.id}`,
      )
    ).status(),
  ).toBe(200);
  await page
    .getByRole('button', { name: 'Confirm delete', exact: true })
    .click();
  await expect(page).toHaveURL(`${base(household)}/meals`);
  await expect(
    page.getByRole('status').filter({ hasText: 'Recipe deleted.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link').filter({ hasText: recipe.name }),
  ).toHaveCount(0);
  expect(
    (
      await household.admin.request.get(
        `/api${base(household)}/recipes/${recipe.id}`,
      )
    ).status(),
  ).toBe(404);
});

test('duplicate recipe name is shown at the name field', async ({
  page,
  household,
}) => {
  const { recipe, quantity } = await savedRecipe(household);
  await open(page, household);
  await page.getByLabel('Recipe name', { exact: true }).fill(recipe.name);
  await page
    .getByLabel('Inventory item', { exact: true })
    .selectOption(quantity.id);
  await page.getByLabel('Quantity', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  const name = page.getByLabel('Recipe name', { exact: true });
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription(
    'A recipe with this name already exists.',
  );
  await expect(page).toHaveURL(/\/meals\/recipes\/new$/);
});
