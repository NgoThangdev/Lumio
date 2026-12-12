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
  await pick(page, [quantity.name, level.name]);
  await page
    .getByLabel(`Quantity for ${quantity.name}`, { exact: true })
    .fill('0.75');
  await expect(page.getByText('Needed', { exact: true })).toBeVisible();
  await save(page, household);
  await page.getByRole('link').filter({ hasText: name }).click();
  await expect(page.getByLabel('Recipe name', { exact: true })).toHaveValue(
    name,
  );
  await expect(page.getByLabel('Servings', { exact: true })).toHaveValue('3');
  await expect(
    page.getByLabel(`Quantity for ${quantity.name}`, { exact: true }),
  ).toHaveValue('0.75');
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
    .getByRole('button', { name: '＋ Add ingredient', exact: true })
    .click();
  await page
    .getByRole('button', { name: '＋ Create new inventory item', exact: true })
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
  await expect(page.getByRole('checkbox', { name, exact: true })).toBeChecked();
  await page
    .getByRole('button', { name: 'Add 1 ingredients', exact: true })
    .click();
  await page.getByLabel(`Quantity for ${name}`, { exact: true }).fill('1.25');
  await save(page, household);
});

test('edit quantity and remove an ingredient', async ({ page, household }) => {
  const { recipe, quantity, level } = await savedRecipe(household);
  await open(page, household, recipe.id);
  await page
    .getByLabel(`Quantity for ${quantity.name}`, { exact: true })
    .fill('2.5');
  await page
    .getByRole('button', { name: `Remove ${level.name}`, exact: true })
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
  await pick(page, [quantity.name]);
  await page
    .getByLabel(`Quantity for ${quantity.name}`, { exact: true })
    .fill('1');
  await page.getByRole('button', { name: 'Save recipe', exact: true }).click();
  const name = page.getByLabel('Recipe name', { exact: true });
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription(
    'A recipe with this name already exists.',
  );
  await expect(page).toHaveURL(/\/meals\/recipes\/new$/);
});

async function pick(page: Page, names: string[]) {
  await page
    .getByRole('button', { name: '＋ Add ingredient', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Pick ingredients' });
  for (const name of names)
    await sheet.getByRole('checkbox', { name, exact: true }).check();
  await sheet
    .getByRole('button', {
      name: `Add ${names.length} ingredients`,
      exact: true,
    })
    .click();
  await expect(sheet).toHaveCount(0);
}

test('pick two ingredients together in the sheet', async ({
  page,
  household,
}) => {
  const { quantity, level } = await seed(household);
  await open(page, household);
  await expect(page.locator('.recipe-ingredient')).toHaveCount(0);
  await pick(page, [quantity.name, level.name]);
  await expect(page.locator('.recipe-ingredient')).toHaveCount(2);
  await expect(
    page.getByLabel(`Quantity for ${quantity.name}`, { exact: true }),
  ).toHaveValue('');
  await expect(page.getByText('Needed', { exact: true })).toBeVisible();
});

test('create from search and preserve earlier checks', async ({
  page,
  household,
}) => {
  const { quantity } = await seed(household);
  await open(page, household);
  await page
    .getByRole('button', { name: '＋ Add ingredient', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Pick ingredients' });
  await sheet
    .getByRole('checkbox', { name: quantity.name, exact: true })
    .check();
  const name = `Cà chua ${household.runId}`;
  await sheet.getByLabel('Search inventory items').fill(name);
  await sheet
    .getByRole('button', {
      name: `＋ Create “${name}” as an inventory item`,
      exact: true,
    })
    .click();
  await expect(sheet.getByLabel('Item name', { exact: true })).toHaveValue(
    name,
  );
  await sheet.getByLabel('Unit', { exact: true }).fill('kg');
  await sheet
    .getByRole('button', { name: 'Create and select', exact: true })
    .click();
  await expect(
    sheet.getByRole('checkbox', { name, exact: true }),
  ).toBeChecked();
  await expect(
    sheet.getByRole('checkbox', { name: quantity.name, exact: true }),
  ).toBeChecked();
  await sheet.getByLabel('Search inventory items').fill('CA CHUA');
  await expect(
    sheet.getByRole('checkbox', { name, exact: true }),
  ).toBeChecked();
  await sheet
    .getByRole('button', { name: 'Add 2 ingredients', exact: true })
    .click();
  await expect(
    page.getByLabel(`Quantity for ${name}`, { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.recipe-ingredient')).toHaveCount(2);
});

test('decimal comma saves and reopens as a dot', async ({
  page,
  household,
}) => {
  const { quantity } = await seed(household);
  await open(page, household);
  const name = `Comma ${household.runId}`;
  await page.getByLabel('Recipe name', { exact: true }).fill(name);
  await pick(page, [quantity.name]);
  await page
    .getByLabel(`Quantity for ${quantity.name}`, { exact: true })
    .fill('0,5');
  const request = page.waitForRequest(
    (r) => r.url().endsWith('/recipes') && r.method() === 'POST',
  );
  await save(page, household);
  expect((await request).postDataJSON().ingredients).toEqual([
    { itemId: quantity.id, quantity: '0.5' },
  ]);
  await page.getByRole('link').filter({ hasText: name }).click();
  await expect(
    page.getByLabel(`Quantity for ${quantity.name}`, { exact: true }),
  ).toHaveValue('0.5');
});

test('already added items are not offered and closing restores focus', async ({
  page,
  household,
}) => {
  const { quantity, level } = await seed(household);
  await open(page, household);
  await pick(page, [quantity.name]);
  const opener = page.getByRole('button', {
    name: '＋ Add ingredient',
    exact: true,
  });
  await opener.click();
  const sheet = page.getByRole('dialog', { name: 'Pick ingredients' });
  await expect(
    sheet.getByRole('checkbox', { name: quantity.name, exact: true }),
  ).toHaveCount(0);
  await expect(
    sheet.getByRole('checkbox', { name: level.name, exact: true }),
  ).toBeVisible();
  await sheet.getByLabel('Search inventory items').press('Enter');
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(opener).toBeFocused();
});
