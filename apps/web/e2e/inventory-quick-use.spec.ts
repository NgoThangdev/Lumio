import { apiJson, expect, test, type QuantityItem } from './fixtures';

test('Inventory quick use deducts one and Undo restores it', async ({
  page,
  household,
}) => {
  const prefix = `/api/households/${household.household.id}/items`;
  const item = await apiJson<QuantityItem>(
    await household.admin.request.post(prefix, {
      data: {
        name: `E2E Quick use ${household.runId}`,
        trackingMode: 'QUANTITY',
        openedTrackingEnabled: false,
        primaryUnit: 'box',
        categoryId: household.category.id,
        locationId: household.location.id,
        initialStock: { quantity: '3' },
      },
    }),
  );
  // The shared fixture retains its isolated data and disposes its API clients.
  await household.authenticate(page);
  await page.goto(
    `/households/${household.household.id}/inventory?groupBy=none`,
  );
  await page
    .getByRole('button', { name: `Use 1 of ${item.name}`, exact: true })
    .click();
  const status = page
    .getByRole('status')
    .filter({ hasText: `Used 1 – ${item.name}` });
  await expect(status).toBeVisible();
  await expect(page).toHaveURL(/\/inventory\?groupBy=none$/);
  const quantity = async () => {
    const saved = await apiJson<QuantityItem>(
      await household.admin.request.get(`${prefix}/${item.id}`),
    );
    return saved.batches.reduce(
      (total, batch) => total + Number(batch.quantity),
      0,
    );
  };
  await expect.poll(quantity).toBe(2);
  await status.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(quantity).toBe(3);
});
