import { apiJson, expect, test } from './fixtures';

test('Shopping Finish names the item needing a location and recovers', async ({
  page,
  household,
}) => {
  const prefix = `/api/households/${household.household.id}`;
  // The transitional empty-item request creates no preference or located batch.
  const item = await apiJson<{ id: string; name: string }>(
    await household.admin.request.post(`${prefix}/items`, {
      data: {
        name: `E2E Unlocated item ${household.runId}`,
        primaryUnit: 'box',
        trackingMode: 'QUANTITY',
      },
    }),
  );
  const trip = await apiJson<{ id: string }>(
    await household.admin.request.post(`${prefix}/trips`, {
      data: {
        store: `E2E Location recovery ${household.runId}`,
        plannedDate: new Date(Date.now() + 86_400_000)
          .toISOString()
          .slice(0, 10),
      },
    }),
  );
  const tripPath = `${prefix}/trips/${trip.id}`;
  await apiJson(
    await household.admin.request.post(`${tripPath}/entries`, {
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
  await card.getByLabel('Actual bought (box)', { exact: true }).fill('2');
  const purchased = page.getByRole('checkbox', {
    name: `Purchased ${item.name}`,
    exact: true,
  });
  await purchased.click();
  await expect(purchased).toBeChecked();

  const finishPanel = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Finish shopping', exact: true }),
  });
  const failedFinish = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith(`${tripPath}/finish`),
  );
  await finishPanel
    .getByRole('button', { name: 'Finish shopping', exact: true })
    .click();
  const failure = await failedFinish;
  expect(failure.status()).toBe(400);
  expect(await failure.json()).toMatchObject({
    code: 'LOCATION_REQUIRED',
    itemId: item.id,
  });
  await expect(finishPanel.getByRole('alert')).toHaveText(
    `Choose where to put ${item.name} to finish. Nothing has been added to stock yet.`,
  );
  await expect(finishPanel).not.toContainText(item.id);
  // getByLabel cannot match exactly: the wrapping label's text includes the options.
  await finishPanel
    .getByRole('combobox', {
      name: `Where to put ${item.name}`,
      exact: true,
    })
    .selectOption(household.location.id);
  // The existing recovery action saves the entry location, then retries Finish.
  await finishPanel
    .getByRole('button', {
      name: 'Confirm location and retry Finish',
      exact: true,
    })
    .click();
  await expect(finishPanel).toBeHidden();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Shopping finished. Purchased items were recorded.' }),
  ).toBeVisible();
  const saved = await apiJson<{ status: string }>(
    await household.admin.request.get(tripPath),
  );
  expect(saved.status).toBe('RESTOCKED');
});
