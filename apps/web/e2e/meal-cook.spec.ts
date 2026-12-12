import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import {
  apiJson,
  expect,
  test,
  type HouseholdFixture,
  type NamedRecord,
} from './fixtures';

const loadLocale = (name: string): Record<string, string> =>
  JSON.parse(
    readFileSync(
      new URL(`../src/shared/i18n/locales/vi/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const vi = loadLocale('meals');
const common = loadLocale('common');
const base = (h: HouseholdFixture) => `/households/${h.household.id}`;
const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
const quantityLabel = (item: NamedRecord) =>
  vi.quantityFor.replace('{{name}}', item.name);
const stateLabel = (item: NamedRecord) =>
  vi.cookStateFor.replace('{{name}}', item.name);
type Ingredient = { itemId: string; quantity?: string };
type Stock = {
  stockRevision: number;
  currentLevel: string | null;
  batches: { quantity: string }[];
};

async function stock(h: HouseholdFixture, item: NamedRecord) {
  return apiJson<Stock>(
    await h.admin.request.get(`/api${base(h)}/items/${item.id}`),
  );
}
async function quantity(h: HouseholdFixture, item: NamedRecord) {
  return (await stock(h, item)).batches.reduce(
    (total, batch) => total + Number(batch.quantity),
    0,
  );
}
async function recipe(
  h: HouseholdFixture,
  name: string,
  ingredients: Ingredient[],
) {
  return apiJson<NamedRecord>(
    await h.admin.request.post(`/api${base(h)}/recipes`, {
      data: { name: `E2E Cook ${name} ${h.runId}`, servings: 2, ingredients },
    }),
  );
}
async function meal(h: HouseholdFixture, recipes: NamedRecord[]) {
  return apiJson<{ id: string }>(
    await h.admin.request.post(`/api${base(h)}/meals`, {
      data: {
        plannedDate: today(),
        dishes: recipes.map(({ id }) => ({ recipeId: id, servings: 2 })),
      },
    }),
  );
}
async function seed(h: HouseholdFixture) {
  const rice = await h.createItem({
    name: 'Cook rice',
    quantity: '10',
    primaryUnit: 'kg',
  });
  const oil = await h.createItem({
    name: 'Cook oil',
    quantity: '5',
    primaryUnit: 'bottle',
  });
  const recipes = [
    await recipe(h, 'A rice', [{ itemId: rice.id, quantity: '2' }]),
    await recipe(h, 'B oil', [{ itemId: oil.id, quantity: '1' }]),
  ];
  return { rice, oil, recipes, meal: await meal(h, recipes) };
}
async function spice(h: HouseholdFixture, name: string) {
  return apiJson<NamedRecord>(
    await h.admin.request.post(`/api${base(h)}/items`, {
      data: {
        name: `E2E Cook ${name} ${h.runId}`,
        trackingMode: 'FIVE_LEVEL',
        primaryUnit: 'bottle',
        categoryId: h.category.id,
        locationId: h.location.id,
        initialStock: { level: 'HALF', backupCount: 0 },
      },
    }),
  );
}
async function open(page: Page, h: HouseholdFixture, path: string) {
  await page.addInitScript(() => localStorage.setItem('lumio-language', 'vi'));
  await h.authenticate(page);
  await page.goto(`${base(h)}${path}`);
}
async function cookSheet(page: Page) {
  await page.getByRole('button', { name: vi.cook, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: vi.cook, exact: true });
  await expect(
    sheet.getByRole('button', {
      name: vi.confirmCooked,
      exact: true,
    }),
  ).toBeVisible();
  return sheet;
}
async function confirm(sheet: Locator) {
  await sheet
    .getByRole('button', { name: vi.confirmCooked, exact: true })
    .click();
  await expect(sheet).toHaveCount(0);
}
const upcomingMeal = (page: Page, h: HouseholdFixture, id: string) =>
  page.locator(`a[href="${base(h)}/meals/${id}"]`);
const dishRow = (page: Page, dish: NamedRecord) =>
  page
    .getByRole('listitem')
    .filter({ hasText: dish.name })
    .filter({
      has: page.locator('strong'),
    });

test('cook the whole meal with a decimal comma and undo stock and Upcoming from the snackbar', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/${data.meal.id}`);
  const sheet = await cookSheet(page);
  await sheet.getByLabel(quantityLabel(data.rice), { exact: true }).fill('1,5');
  await confirm(sheet);
  await expect.poll(() => quantity(h, data.rice)).toBe(8.5);
  await expect.poll(() => quantity(h, data.oil)).toBe(4);
  await page.getByRole('link', { name: vi.backToMeals, exact: true }).click();
  await expect(
    page.getByText(vi.noUpcomingMeals, { exact: true }),
  ).toBeVisible();
  await expect(upcomingMeal(page, h, data.meal.id)).toHaveCount(0);
  await page
    .getByRole('status')
    .getByRole('button', {
      name: vi.cookUndo,
      exact: true,
    })
    .click();
  await expect.poll(() => quantity(h, data.rice)).toBe(10);
  await expect.poll(() => quantity(h, data.oil)).toBe(5);
  await expect(upcomingMeal(page, h, data.meal.id)).toBeVisible();
});

test('cook one of two dishes, show progress, and undo from the meal page', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/${data.meal.id}`);
  const sheet = await cookSheet(page);
  await sheet
    .getByRole('checkbox', { name: data.recipes[1].name, exact: true })
    .uncheck();
  await expect(
    sheet.getByLabel(quantityLabel(data.oil), { exact: true }),
  ).toHaveCount(0);
  await confirm(sheet);
  await expect(dishRow(page, data.recipes[0])).toContainText(vi.cookedStatus);
  await expect.poll(() => quantity(h, data.rice)).toBe(8);
  await expect.poll(() => quantity(h, data.oil)).toBe(5);
  await page.getByRole('link', { name: vi.backToMeals, exact: true }).click();
  await expect(upcomingMeal(page, h, data.meal.id)).toContainText(
    vi.cookProgress.replace('{{cooked}}', '1').replace('{{total}}', '2'),
  );
  await upcomingMeal(page, h, data.meal.id).click();
  await page
    .getByRole('button', {
      name: `${vi.undoThisCook}: ${data.recipes[0].name}`,
      exact: true,
    })
    .click();
  await expect.poll(() => quantity(h, data.rice)).toBe(10);
  await expect(
    page.getByRole('button', { name: vi.cook, exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: data.recipes[0].name })
      .first(),
  ).not.toContainText(vi.cookedStatus);
});

test('insufficient stock warns in the preview and reports short ingredients after cooking', async ({
  page,
  household: h,
}) => {
  const item = await h.createItem({
    name: 'Cook short rice',
    quantity: '1',
    primaryUnit: 'kg',
  });
  const dish = await recipe(h, 'short rice', [
    { itemId: item.id, quantity: '3' },
  ]);
  const planned = await meal(h, [dish]);
  await open(page, h, `/meals/${planned.id}`);
  const sheet = await cookSheet(page);
  await expect(
    sheet.getByText(
      vi.cookOnlyAvailable
        .replaceAll('{{value}}', '1')
        .replaceAll('{{unit}}', 'kg'),
      { exact: true },
    ),
  ).toBeVisible();
  await confirm(sheet);
  await expect(
    page.getByRole('status').filter({ hasText: vi.cookSaved }),
  ).toContainText(vi.cookShortfall.replace('{{value}}', '1'));
  await expect.poll(() => quantity(h, item)).toBe(0);
  await expect(dishRow(page, dish)).toContainText(vi.cookedStatus);
});

test('an unknown recipe amount requires input and accepts zero', async ({
  page,
  household: h,
}) => {
  const item = await spice(h, 'unknown amount');
  const dish = await recipe(h, 'unknown amount', [{ itemId: item.id }]);
  // A mode change leaves the saved recipe amount null, as allowed by M1 reads.
  await apiJson(
    await h.admin.request.put(`/api${base(h)}/items/${item.id}/tracking-mode`, {
      data: {
        targetMode: 'QUANTITY',
        quantity: '2',
        primaryUnit: 'bottle',
        locationId: h.location.id,
        expectedStockRevision: (await stock(h, item)).stockRevision,
      },
    }),
  );
  const planned = await meal(h, [dish]);
  await open(page, h, `/meals/${planned.id}`);
  const sheet = await cookSheet(page);
  const amount = sheet.getByLabel(quantityLabel(item), { exact: true });
  await expect(amount).toHaveValue('');
  await expect(
    sheet.getByText(vi.cookNoRecipeAmount, { exact: true }),
  ).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: vi.confirmCooked, exact: true }),
  ).toBeDisabled();
  await amount.fill('0');
  await expect(sheet.getByText(vi.cookZero, { exact: true })).toBeVisible();
  await confirm(sheet);
  await expect.poll(() => quantity(h, item)).toBe(2);
  await expect(dishRow(page, dish)).toContainText(vi.cookedStatus);
});

test('spices default to keep as is and an explicitly changed level updates stock', async ({
  page,
  household: h,
}) => {
  const kept = await spice(h, 'kept spice');
  const changed = await spice(h, 'changed spice');
  const dish = await recipe(h, 'spices', [
    { itemId: kept.id },
    { itemId: changed.id },
  ]);
  const planned = await meal(h, [dish]);
  await open(page, h, `/meals/${planned.id}`);
  const sheet = await cookSheet(page);
  await sheet.locator('summary').filter({ hasText: vi.cookSpices }).click();
  for (const item of [kept, changed]) {
    await expect(
      sheet.getByRole('combobox', { name: stateLabel(item), exact: true }),
    ).toHaveValue('');
  }
  await sheet
    .getByRole('combobox', { name: stateLabel(changed), exact: true })
    .selectOption('QUARTER');
  await confirm(sheet);
  expect((await stock(h, kept)).currentLevel).toBe('HALF');
  expect((await stock(h, changed)).currentLevel).toBe('QUARTER');
});

test('declining a dish selection change preserves selection and edited amounts', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/${data.meal.id}`);
  const sheet = await cookSheet(page);
  const amount = sheet.getByLabel(quantityLabel(data.rice), { exact: true });
  await amount.fill('1,5');
  await sheet
    .getByRole('checkbox', { name: data.recipes[1].name, exact: true })
    .click();
  await expect(
    sheet.getByText(vi.cookDiscardEdits, { exact: true }),
  ).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: vi.confirmCooked, exact: true }),
  ).toBeDisabled();
  await sheet
    .getByRole('button', { name: vi.cookKeepEdits, exact: true })
    .click();
  await expect(amount).toHaveValue('1,5');
  for (const dish of data.recipes) {
    await expect(
      sheet.getByRole('checkbox', { name: dish.name, exact: true }),
    ).toBeChecked();
  }
  await confirm(sheet);
  await expect.poll(() => quantity(h, data.rice)).toBe(8.5);
  await expect.poll(() => quantity(h, data.oil)).toBe(4);
});

test('a new recipe ingredient refreshes the open sheet without deducting stock or losing edits', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  const extra = await h.createItem({
    name: 'Cook new ingredient',
    quantity: '6',
    primaryUnit: 'kg',
  });
  await open(page, h, `/meals/${data.meal.id}`);
  const sheet = await cookSheet(page);
  const amount = sheet.getByLabel(quantityLabel(data.rice), { exact: true });
  await amount.fill('1,5');
  await apiJson(
    await h.admin.request.put(`/api${base(h)}/recipes/${data.recipes[0].id}`, {
      data: {
        name: data.recipes[0].name,
        servings: 2,
        ingredients: [
          { itemId: data.rice.id, quantity: '2' },
          { itemId: extra.id, quantity: '1' },
        ],
      },
    }),
  );
  await sheet
    .getByRole('button', { name: vi.confirmCooked, exact: true })
    .click();
  await expect(sheet.getByRole('alert')).toContainText(vi.cookPreviewChanged);
  await expect(
    sheet.getByLabel(quantityLabel(extra), { exact: true }),
  ).toHaveValue('1');
  await expect(amount).toHaveValue('1,5');
  expect(await quantity(h, data.rice)).toBe(10);
  expect(await quantity(h, data.oil)).toBe(5);
  expect(await quantity(h, extra)).toBe(6);
  await confirm(sheet);
  await expect.poll(() => quantity(h, data.rice)).toBe(8.5);
  await expect.poll(() => quantity(h, extra)).toBe(5);
});

test('opened tracking warns before cooking and offers no undo afterwards', async ({
  page,
  household: h,
}) => {
  const item = await h.createItem({
    name: 'Cook opened bottle',
    quantity: '2',
    primaryUnit: 'bottle',
  });
  await apiJson(
    await h.admin.request.put(
      `/api${base(h)}/items/${item.id}/opening-config`,
      {
        data: {
          enabled: true,
          recommendedDaysAfterOpening: null,
          packageCountConfirmed: true,
        },
      },
    ),
  );
  const dish = await recipe(h, 'opened bottle', [
    { itemId: item.id, quantity: '0.5' },
  ]);
  const planned = await meal(h, [dish]);
  await open(page, h, `/meals/${planned.id}`);
  const sheet = await cookSheet(page);
  await expect(
    sheet.getByText(vi.cookNotUndoable.replace('{{names}}', item.name), {
      exact: true,
    }),
  ).toBeVisible();
  await confirm(sheet);
  await expect(
    page.getByRole('status').filter({ hasText: vi.cookSaved }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: vi.cookUndo, exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: new RegExp(`^${vi.undoThisCook}:`) }),
  ).toHaveCount(0);
  await expect.poll(() => quantity(h, item)).toBe(1.5);
});

test('ending a partly cooked meal warns about undo and marks the remaining dish not cooked', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/${data.meal.id}`);
  const sheet = await cookSheet(page);
  await sheet
    .getByRole('checkbox', { name: data.recipes[1].name, exact: true })
    .uncheck();
  await expect(
    sheet.getByLabel(quantityLabel(data.oil), { exact: true }),
  ).toHaveCount(0);
  await confirm(sheet);
  await page.getByRole('button', { name: vi.endMeal, exact: true }).click();
  const ending = page.getByRole('dialog', { name: vi.endMeal, exact: true });
  await expect(
    ending.getByText(vi.endMealUndoWarning, { exact: true }),
  ).toBeVisible();
  await expect(
    ending.getByText(
      vi.endMealConfirm.replace('{{names}}', data.recipes[1].name),
      { exact: true },
    ),
  ).toBeVisible();
  await ending.getByRole('button', { name: vi.endMeal, exact: true }).click();
  await expect(page).toHaveURL(`${base(h)}/meals`);
  await expect(
    page.getByText(vi.noUpcomingMeals, { exact: true }),
  ).toBeVisible();
  await expect(upcomingMeal(page, h, data.meal.id)).toHaveCount(0);
  await page.goto(`${base(h)}/meals/${data.meal.id}`);
  await expect(dishRow(page, data.recipes[0])).toContainText(vi.cookedStatus);
  await expect(dishRow(page, data.recipes[1])).toContainText(vi.notCooked);
  await expect(
    page.getByRole('button', { name: new RegExp(`^${vi.undoThisCook}:`) }),
  ).toHaveCount(0);
  expect(await quantity(h, data.oil)).toBe(5);
});

test('the meal undo button hides by itself when its deadline passes', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await page.clock.install();
  await open(page, h, `/meals/${data.meal.id}`);
  await confirm(await cookSheet(page));
  const undo = page.getByRole('button', {
    name: new RegExp(`^${vi.undoThisCook}:`),
  });
  await expect(undo).toBeVisible();
  await page.clock.fastForward(121_000);
  await expect(undo).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: vi.cookUndo, exact: true }),
  ).toHaveCount(0);
});

test('an unknown cook outcome is not resent and reloads the cooked dish', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/${data.meal.id}`);
  let requests = 0;
  await page.route(`**/meals/${data.meal.id}/cook`, async (route) => {
    requests += 1;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.abort('failed');
  });
  await confirm(await cookSheet(page));
  await expect(page.getByRole('alert')).toContainText(vi.cookUnknown);
  for (const dish of data.recipes) {
    await expect(dishRow(page, dish)).toContainText(vi.cookedStatus);
  }
  await expect(
    page.getByRole('button', { name: vi.cook, exact: true }),
  ).toHaveCount(0);
  expect(await quantity(h, data.rice)).toBe(8);
  expect(await quantity(h, data.oil)).toBe(4);
  expect(requests).toBe(1);
});

test('Cook this dish prefills recipe and date and is disabled for unsaved recipe edits', async ({
  page,
  household: h,
}) => {
  const data = await seed(h);
  await open(page, h, `/meals/recipes/${data.recipes[0].id}`);
  const cook = page.getByRole('button', { name: vi.cookThisDish, exact: true });
  await expect(cook).toBeEnabled();
  await cook.click();
  const planning = page.getByRole('dialog', { name: vi.planMeal, exact: true });
  await expect(
    planning.getByLabel(vi.cookingDate, { exact: true }),
  ).toHaveValue(today());
  await expect(
    planning.getByRole('checkbox', { name: data.recipes[0].name, exact: true }),
  ).toBeChecked();
  await expect(
    planning.getByRole('checkbox', { name: data.recipes[1].name, exact: true }),
  ).not.toBeChecked();
  await expect(
    planning.getByLabel(
      vi.servingsFor.replace('{{name}}', data.recipes[0].name),
      { exact: true },
    ),
  ).toHaveValue('2');
  await planning
    .getByRole('button', { name: common.bottomSheetClose, exact: true })
    .click();
  await page
    .getByLabel(vi.recipeName, { exact: true })
    .fill(`${data.recipes[0].name} edited`);
  await expect(cook).toBeDisabled();
  await expect(
    page.getByText(vi.saveBeforeCooking, { exact: true }),
  ).toBeVisible();
});
