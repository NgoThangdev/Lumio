import { expect, test } from './fixtures';

test('a member starts an empty inventory with three tracking modes', async ({
  page,
  household,
}) => {
  await page.addInitScript(() => localStorage.setItem('lumio-language', 'en'));
  const member = await household.createMember();
  await household.authenticate(page, member);
  const base = `/households/${household.household.id}/inventory`;
  await page.goto(base);
  await page.getByRole('link', { name: 'Quick start', exact: true }).click();
  const names: string[] = [];
  for (const mode of ['QUANTITY', 'FIVE_LEVEL', 'PRESENCE_BACKUP']) {
    const row = page
      .locator(
        `[data-testid="quick-start-template"][data-tracking-mode="${mode}"]`,
      )
      .first();
    names.push((await row.getByTestId('template-name').innerText()).trim());
    await row.getByRole('checkbox').check();
    for (const select of await row.locator('select').all()) {
      const value = await select.locator('option').nth(1).getAttribute('value');
      expect(value).toBeTruthy();
      await select.selectOption(value!);
    }
  }
  const requests: unknown[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      request
        .url()
        .endsWith(`/api/households/${household.household.id}/items/bulk`)
    )
      requests.push(request.postDataJSON());
  });
  const response = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response
        .url()
        .endsWith(`/api/households/${household.household.id}/items/bulk`),
  );
  await page.getByRole('button', { name: 'Add 3 items', exact: true }).click();
  expect((await response).status()).toBe(201);
  await expect(
    page.getByRole('heading', { name: 'Added 3 items', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Added 3 items' }),
  ).toBeVisible();
  expect(requests).toHaveLength(1);
  const body = requests[0] as {
    locale: string;
    items: Record<string, unknown>[];
  };
  expect(Object.keys(body).sort()).toEqual(['items', 'locale']);
  expect(body.locale).toBe('en');
  expect(body.items).toHaveLength(3);
  for (const item of body.items)
    expect(Object.keys(item).sort()).toEqual([
      'categoryId',
      'initialStock',
      'locationId',
      'templateKey',
    ]);
  await page
    .getByRole('link', { name: 'Back to Inventory', exact: true })
    .click();
  for (const name of names)
    await expect(
      page.locator('.inventory-row').filter({ hasText: name }).first(),
    ).toBeVisible();
});

test('reselecting a template restores the values entered before unselect', async ({
  page,
  household,
}) => {
  await page.addInitScript(() => localStorage.setItem('lumio-language', 'en'));
  const member = await household.createMember();
  await household.authenticate(page, member);
  await page.goto(
    `/households/${household.household.id}/inventory/quick-start`,
  );
  const row = page
    .locator(
      '[data-testid="quick-start-template"][data-tracking-mode="QUANTITY"]',
    )
    .first();
  const checkbox = row.getByRole('checkbox');
  await checkbox.check();
  await row.getByRole('spinbutton').fill('7');
  await checkbox.uncheck();
  await expect(row.getByRole('spinbutton')).toHaveCount(0);
  await checkbox.check();
  await expect(row.getByRole('spinbutton')).toHaveValue('7');
});
