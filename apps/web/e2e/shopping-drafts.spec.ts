import { apiJson, expect, test } from './fixtures';

test('Saving one Shopping entry keeps the unsaved amount of another', async ({
  page,
  household,
}) => {
  const prefix = `/api/households/${household.household.id}`;
  const trip = await apiJson<{ id: string }>(
    await household.admin.request.post(`${prefix}/trips`, {
      data: {
        store: `E2E Drafts ${household.runId}`,
        plannedDate: new Date(Date.now() + 86_400_000)
          .toISOString()
          .slice(0, 10),
      },
    }),
  );
  const [typed, bought] = [
    await household.createItem({ name: `E2E Typed ${household.runId}` }),
    await household.createItem({ name: `E2E Bought ${household.runId}` }),
  ];
  for (const item of [typed, bought]) {
    await apiJson(
      await household.admin.request.post(`${prefix}/trips/${trip.id}/entries`, {
        data: { itemId: item.id },
      }),
    );
  }
  await apiJson(
    await household.admin.request.post(`${prefix}/trips/${trip.id}/start`),
  );
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/shopping/${trip.id}`);

  async function fillAmount(name: string, amount: string) {
    const card = page.getByRole('article', {
      name: new RegExp(`^${name} (Show|Hide) details$`),
    });
    await card
      .getByRole('button', { name: `${name} Show details`, exact: true })
      .click();
    const input = card.getByLabel(/^Actual bought/);
    await input.fill(amount);
    return input;
  }
  const typedAmount = await fillAmount(typed.name, '3');
  await fillAmount(bought.name, '2');

  const purchased = page.getByRole('checkbox', {
    name: `Purchased ${bought.name}`,
    exact: true,
  });
  await purchased.click();
  await expect(purchased).toBeChecked();
  // The checkbox stays disabled until the whole save, including refetches, ends.
  await expect(purchased).toBeEnabled();
  await expect(typedAmount).toHaveValue('3');
});
