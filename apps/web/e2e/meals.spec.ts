import type { Page } from '@playwright/test';
import {
  apiJson,
  expect,
  test,
  type HouseholdFixture,
  type NamedRecord,
} from './fixtures';
import { readFileSync } from 'node:fs';
const loadLocale = (name: string): Record<string, string> =>
  JSON.parse(
    readFileSync(
      new URL(
        '../src/shared/i18n/locales/vi/' + name + '.json',
        import.meta.url,
      ),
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

async function seed(h: HouseholdFixture, withMeal = true) {
  const rice = await h.createItem({
    name: 'Meal rice',
    quantity: '2',
    primaryUnit: 'kg',
  });
  const oil = await h.createItem({
    name: 'Meal oil',
    quantity: '10',
    primaryUnit: 'bottle',
  });
  const recipes: NamedRecord[] = [];
  for (const [index, item] of [rice, oil].entries()) {
    recipes.push(
      await apiJson<NamedRecord>(
        await h.admin.request.post(`/api${base(h)}/recipes`, {
          data: {
            name: `E2E Meal dish ${index} ${h.runId}`,
            servings: 2,
            ingredients: [
              { itemId: item.id, quantity: index === 0 ? '4' : '1' },
            ],
          },
        }),
      ),
    );
  }
  const meal = withMeal
    ? await apiJson<{ id: string }>(
        await h.admin.request.post(`/api${base(h)}/meals`, {
          data: {
            plannedDate: today(),
            dishes: recipes.map((recipe) => ({
              recipeId: recipe.id,
              servings: 2,
            })),
          },
        }),
      )
    : null;
  return { rice, oil, recipes, meal };
}
async function open(page: Page, h: HouseholdFixture, path: string) {
  await page.addInitScript(() => localStorage.setItem('lumio-language', 'vi'));
  await h.authenticate(page);
  await page.goto(`${base(h)}${path}`);
}
async function createTrip(h: HouseholdFixture) {
  return apiJson<{ id: string; store: string }>(
    await h.admin.request.post(`/api${base(h)}/trips`, {
      data: { store: `E2E Meal store ${h.runId}`, plannedDate: today() },
    }),
  );
}
async function tripList(h: HouseholdFixture) {
  return apiJson<{ id: string; store: string }[]>(
    await h.admin.request.get(`/api${base(h)}/trips`),
  );
}
async function picker(page: Page) {
  await page
    .getByRole('button', {
      name: vi.addShortages.replace('{{value}}', '1'),
      exact: true,
    })
    .click();
  const sheet = page.getByRole('dialog', {
    name: vi.tripPickerTitle,
    exact: true,
  });
  await expect(sheet.getByLabel(vi.chooseTrip, { exact: true })).toBeVisible();
  return sheet;
}
async function add(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: vi.addToTrip, exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: vi.shortagesAdded.replace('{{value}}', '1') }),
  ).toBeVisible();
}

test('plan two recipes, scale servings, and show server Missing and Enough groups', async ({
  page,
  household: h,
}) => {
  const { rice, oil, recipes } = await seed(h, false);
  await open(page, h, '/meals');
  await page.getByRole('button', { name: vi.planMeal, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: vi.planMeal });
  for (const recipe of recipes)
    await sheet
      .getByRole('checkbox', { name: recipe.name, exact: true })
      .check();
  await sheet
    .getByLabel(vi.servingsFor.replace('{{name}}', recipes[0].name), {
      exact: true,
    })
    .fill('4');
  await sheet.getByRole('button', { name: vi.planMeal, exact: true }).click();
  await expect(page).toHaveURL(/\/meals\/[^/]+$/);
  const missing = page.getByRole('region', {
    name: vi.missingGroup,
    exact: true,
  });
  const row = missing.getByRole('listitem').filter({ hasText: rice.name });
  await expect(
    row.getByRole('checkbox', { name: rice.name, exact: true }),
  ).toBeChecked();
  await expect(row).toContainText(
    vi.shortageSummary
      .replace('{{shortage}}', '6')
      .replace('{{unit}}', 'kg')
      .replace('{{required}}', '8')
      .replace('{{available}}', '2'),
  );
  await page.locator('summary').filter({ hasText: vi.enoughGroup }).click();
  await expect(
    page.locator('details').getByRole('listitem').filter({ hasText: oil.name }),
  ).toBeVisible();
});

test('add to an existing Draft and follow the meal label in Draft and Shopping', async ({
  page,
  household: h,
}) => {
  const { rice, meal } = await seed(h);
  const trip = await createTrip(h);
  await open(page, h, `/meals/${meal!.id}`);
  const sheet = await picker(page);
  await expect(sheet.getByLabel(vi.chooseTrip, { exact: true })).toHaveValue(
    trip.id,
  );
  await add(page);
  await expect(
    page.getByRole('checkbox', { name: rice.name, exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('checkbox', { name: rice.name, exact: true }),
  ).not.toBeChecked();
  await expect(
    page.getByRole('link', {
      name: `Đã có trong chuyến ${trip.store}`,
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: vi.openTrip, exact: true }).click();
  await expect(page).toHaveURL(`${base(h)}/shopping/${trip.id}`);
  const entry = page.getByRole('article').filter({ hasText: rice.name });
  const label = entry.getByRole('link', { name: /^Cho bữa / });
  await expect(label).toHaveAttribute('href', `${base(h)}/meals/${meal!.id}`);
  await expect(entry.locator('.entry-toggle')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await label.click();
  await expect(page).toHaveURL(`${base(h)}/meals/${meal!.id}`);
  await page
    .getByRole('link', {
      name: `Đã có trong chuyến ${trip.store}`,
      exact: true,
    })
    .click();
  await page
    .getByRole('button', { name: common.startShopping, exact: true })
    .click();
  await expect(entry.getByRole('checkbox')).toBeEnabled();
  await label.click();
  await expect(page).toHaveURL(`${base(h)}/meals/${meal!.id}`);
  const saved = await apiJson<{
    entries: { status: string; meal: { id: string } }[];
  }>(await h.admin.request.get(`/api${base(h)}/trips/${trip.id}`));
  expect(saved.entries).toHaveLength(1);
  expect(saved.entries[0]).toMatchObject({
    status: 'PENDING',
    meal: { id: meal!.id },
  });
});

test('create a trip inside the picker when there are no trips', async ({
  page,
  household: h,
}) => {
  const { meal } = await seed(h);
  expect(await tripList(h)).toHaveLength(0);
  await open(page, h, `/meals/${meal!.id}`);
  const sheet = await picker(page);
  await expect(sheet.getByLabel(vi.tripDate, { exact: true })).toHaveValue(
    today(),
  );
  await sheet
    .getByLabel(vi.tripStore, { exact: true })
    .fill(`E2E New meal trip ${h.runId}`);
  await add(page);
  expect(await tripList(h)).toHaveLength(1);
  await page.getByRole('button', { name: vi.openTrip, exact: true }).click();
  await expect(page.getByRole('link', { name: /^Cho bữa / })).toBeVisible();
});

test('retry after a created trip and failed add reuses the same trip', async ({
  page,
  household: h,
}) => {
  const { meal } = await seed(h);
  await open(page, h, `/meals/${meal!.id}`);
  let attempts = 0;
  await page.route(`**/meals/${meal!.id}/shortages-to-trip`, async (route) => {
    attempts += 1;
    if (attempts === 1) await route.abort('failed');
    else await route.continue();
  });
  const sheet = await picker(page);
  await sheet
    .getByLabel(vi.tripStore, { exact: true })
    .fill(`E2E Retry trip ${h.runId}`);
  await sheet.getByRole('button', { name: vi.addToTrip, exact: true }).click();
  await expect(sheet.getByRole('alert')).toContainText(vi.shortagesUnknown);
  const trips = await tripList(h);
  expect(trips).toHaveLength(1);
  await expect(sheet.getByLabel(vi.chooseTrip, { exact: true })).toHaveValue(
    trips[0].id,
  );
  expect(attempts).toBe(1);
  await add(page);
  expect(attempts).toBe(2);
  expect((await tripList(h)).map((trip) => trip.id)).toEqual([trips[0].id]);
});

test('editing meal servings recomputes the stock check', async ({
  page,
  household: h,
}) => {
  const { rice, recipes, meal } = await seed(h);
  await open(page, h, `/meals/${meal!.id}`);
  await expect(
    page.getByRole('checkbox', { name: rice.name, exact: true }),
  ).toBeChecked();
  await page.getByRole('button', { name: vi.editMeal, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: vi.editMeal });
  await sheet
    .getByLabel(vi.servingsFor.replace('{{name}}', recipes[0].name), {
      exact: true,
    })
    .fill('1');
  await sheet.getByRole('button', { name: vi.saveMeal, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(
    page.getByText(vi.allIngredientsAvailable, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: vi.missingGroup, exact: true }),
  ).toHaveCount(0);
  await page.locator('summary').filter({ hasText: vi.enoughGroup }).click();
  const row = page
    .locator('details')
    .getByRole('listitem')
    .filter({ hasText: rice.name });
  await expect(row.locator('dd').first()).toHaveText('2 kg');
});

test('confirmed cancellation removes Upcoming meal but preserves its shopping entry', async ({
  page,
  household: h,
}) => {
  const { rice, meal } = await seed(h);
  const trip = await createTrip(h);
  await apiJson(
    await h.admin.request.post(
      `/api${base(h)}/meals/${meal!.id}/shortages-to-trip`,
      { data: { tripId: trip.id, itemIds: [rice.id] } },
    ),
  );
  await open(page, h, `/meals/${meal!.id}`);
  await page.getByRole('button', { name: vi.cancelMeal, exact: true }).click();
  const sheet = page.getByRole('dialog', { name: vi.cancelMeal });
  await expect(
    sheet.getByText(vi.cancelMealConfirm, { exact: true }),
  ).toBeVisible();
  await sheet
    .getByRole('button', { name: vi.confirmCancelMeal, exact: true })
    .click();
  await expect(page).toHaveURL(`${base(h)}/meals`);
  await expect(
    page.getByText(vi.noUpcomingMeals, { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="${base(h)}/meals/${meal!.id}"]`),
  ).toHaveCount(0);
  await page.goto(`${base(h)}/shopping/${trip.id}`);
  await expect(
    page
      .getByRole('article')
      .filter({ hasText: rice.name })
      .getByRole('link', { name: /^Cho bữa / }),
  ).toBeVisible();
});

test('cannot delete a recipe that belongs to a planned meal', async ({
  page,
  household: h,
}) => {
  const { recipes } = await seed(h);
  await open(page, h, `/meals/recipes/${recipes[0].id}`);
  await page
    .getByRole('button', { name: vi.archiveRecipe, exact: true })
    .click();
  await page
    .getByRole('button', { name: vi.confirmArchive, exact: true })
    .click();
  await expect(page.locator('#main-content').getByRole('alert')).toContainText(
    vi.recipeInPlannedMeal,
  );
  await expect(page).toHaveURL(`${base(h)}/meals/recipes/${recipes[0].id}`);
  expect(
    (
      await h.admin.request.get(`/api${base(h)}/recipes/${recipes[0].id}`)
    ).status(),
  ).toBe(200);
});
