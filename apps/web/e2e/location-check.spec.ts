import { apiJson, expect, test } from './fixtures';

test('Confirming location stock removes Pending from the item', async ({
  page,
  household,
}) => {
  const item = await household.createItem();
  await household.authenticate(page);
  await page.goto(
    `/households/${household.household.id}/locations/${household.location.id}/check`,
  );
  // This isolated household has exactly one item, so the only Pending badge is its card.
  await expect(
    page.getByRole('heading', { name: item.name, exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Pending', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Confirm stock here', exact: true })
    .click();
  await expect(page.getByText('Pending', { exact: true })).toHaveCount(0);
  const saved = await apiJson<{
    items: Array<{ itemId: string; status: string }>;
  }>(
    await household.admin.request.get(
      `/api/households/${household.household.id}/locations/${household.location.id}/stock-check`,
    ),
  );
  expect(
    saved.items.find((candidate) => candidate.itemId === item.id)?.status,
  ).toBe('CONFIRM');
});
