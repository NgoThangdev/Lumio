import { apiJson, expect, test } from './fixtures';

test('Shopping saves the typed purchased quantity', async ({
  page,
  household,
}) => {
  const item = await household.createItem();
  const trips = `/api/households/${household.household.id}/trips`;
  const trip = await apiJson<{ id: string }>(
    await household.admin.request.post(trips, {
      data: {
        store: `E2E Store ${household.runId}`,
        // The API accepts today through 30 days ahead.
        plannedDate: new Date(Date.now() + 86_400_000)
          .toISOString()
          .slice(0, 10),
      },
    }),
  );
  await apiJson(
    await household.admin.request.post(`${trips}/${trip.id}/entries`, {
      data: { itemId: item.id },
    }),
  );
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/shopping/${trip.id}`);
  await page
    .getByRole('button', { name: 'Start shopping', exact: true })
    .click();
  const card = page.getByRole('article', {
    name: new RegExp(`^${item.name} (Show|Hide) details$`),
  });
  await card
    .getByRole('button', { name: `${item.name} Show details`, exact: true })
    .click();
  const quantity = '3.5';
  await card.getByLabel('Actual bought (box)', { exact: true }).fill(quantity);
  const purchased = page.getByRole('checkbox', {
    name: `Purchased ${item.name}`,
    exact: true,
  });
  // The checkbox reflects the saved decision, so it flips only after the API responds.
  await purchased.click();
  await expect(purchased).toBeChecked();
  const saved = await apiJson<{
    entries: Array<{
      itemId: string;
      status: string;
      actualQuantity: string | null;
    }>;
  }>(await household.admin.request.get(`${trips}/${trip.id}`));
  const entry = saved.entries.find((candidate) => candidate.itemId === item.id);
  expect(entry?.status).toBe('PURCHASED');
  expect(entry?.actualQuantity).toBe(quantity);
});
