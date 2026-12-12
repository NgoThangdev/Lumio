import type { Page } from '@playwright/test';
import {
  apiJson,
  expect,
  test,
  type HouseholdFixture,
  type QuantityItem,
} from './fixtures';

const expiryDate = '2035-06-15';

async function addWithExpiry(page: Page, household: HouseholdFixture) {
  const name = `E2E Expiry ${household.runId}`;
  await page.addInitScript(() => localStorage.setItem('lumio-language', 'en'));
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/inventory`);
  await page.getByRole('link', { name: 'Add item', exact: true }).click();
  // The Inventory filters keep hidden Category/Location selects; scope to the Add Item dialog.
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name', { exact: true }).fill(name);
  await dialog.getByLabel(/^Tracking mode/).selectOption('QUANTITY');
  await dialog.getByLabel('Primary unit', { exact: true }).fill('box');
  await dialog.getByLabel(/^Category/).selectOption(household.category.id);
  await dialog.getByLabel(/^Location/).selectOption(household.location.id);
  await dialog.getByLabel('Starting quantity', { exact: true }).fill('2');
  await dialog.getByText('Additional stock dates', { exact: false }).click();
  await dialog.getByLabel('Expiry date', { exact: true }).fill(expiryDate);
  await expect(dialog.getByLabel('Expiry date', { exact: true })).toHaveValue(
    expiryDate,
  );
  const createdResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response
        .url()
        .endsWith(`/api/households/${household.household.id}/items`),
  );
  await page.getByRole('button', { name: 'Create item', exact: true }).click();
  const response = await createdResponse;
  expect(response.ok(), `Create item returned HTTP ${response.status()}`).toBe(
    true,
  );
  const created = (await response.json()) as QuantityItem;
  await expect(
    page.getByRole('status').filter({ hasText: `Added ${name}` }),
  ).toBeVisible();
  await expect(page).toHaveURL(
    `/households/${household.household.id}/inventory/${created.id}`,
  );
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  return created;
}

test('Add Item preserves expiry on API read-back', async ({
  page,
  household,
}) => {
  const created = await addWithExpiry(page, household);
  const saved = await apiJson<QuantityItem>(
    await household.admin.request.get(
      `/api/households/${household.household.id}/items/${created.id}`,
    ),
  );
  expect(saved.batches).toHaveLength(1);
  // Suspected regression: the entered expiry may read back as null. Add test.fail
  // only if a live run reproduces this assertion failure; setup errors stay failures.
  expect(saved.batches[0].expiryDate?.slice(0, 10)).toBe(expiryDate);
});

test('Item Detail displays the expiry entered in Add Item', async ({
  page,
  household,
}) => {
  await addWithExpiry(page, household);
  // Reload so this checks persisted data rather than the create response/cache.
  await page.reload();
  await page.getByText('Stock breakdown & activity', { exact: true }).click();
  // Keep separate from API read-back so only a reproduced expiry failure is marked.
  await expect(
    page.getByText('Original expiry Jun 15, 2035', { exact: false }),
  ).toBeVisible();
});
