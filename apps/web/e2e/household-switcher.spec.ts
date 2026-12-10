import { apiJson, expect, test, type NamedRecord } from './fixtures';

test('switching keeps tab roots and drops nested item and trip paths', async ({
  page,
  household,
}) => {
  const second = await apiJson<NamedRecord>(
    await household.admin.request.post('/api/households', {
      data: { name: `Second ${household.runId}` },
    }),
  );
  const item = await household.createItem();
  await household.authenticate(page);
  for (const [source, target] of [
    ['inventory', 'inventory'],
    [`inventory/${item.id}`, 'inventory'],
    ['shopping/archived', 'shopping'],
    [`locations/${household.location.id}/check`, 'inventory'],
    ['manage', 'manage'],
  ]) {
    await page.goto(`/households/${household.household.id}/${source}`);
    const trigger = page.getByRole('button', {
      name: 'Switch household',
      exact: true,
    });
    await expect(trigger).toHaveText(`${household.household.name}▾`);
    await trigger.click();
    await page.getByRole('button', { name: second.name, exact: true }).click();
    await expect(page).toHaveURL(`/households/${second.id}/${target}`);
    await expect(trigger).toHaveText(`${second.name}▾`);
  }
});

test('switcher supports keyboard, Escape, and household-free pages', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  for (const path of ['/settings', '/households', '/attention']) {
    await page.goto(path);
    const trigger = page.getByRole('button', {
      name: 'Switch household',
      exact: true,
    });
    await expect(trigger).toHaveText('Choose household▾');
    await trigger.focus();
    await trigger.press('Enter');
    await expect(
      page.getByRole('button', { name: household.household.name, exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('link', { name: 'Create / manage households' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
    await trigger.press('Space');
    await page
      .getByRole('link', { name: 'Create / manage households' })
      .click();
    await expect(page).toHaveURL('/households');
  }
});

test('last household is restored, stale ids cleared, and accounts isolated', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  const home = `/households/${household.household.id}/home`;
  const key = `lumio:lastHouseholdId:${household.admin.id}`;
  await page.goto(home);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), key))
    .toBe(household.household.id);
  await page.goto('/does-not-exist');
  await expect(page).toHaveURL(home);
  await page.evaluate(
    (key) => localStorage.setItem(key, 'bogus-household'),
    key,
  );
  await page.goto('/nope');
  await expect(page).toHaveURL('/households');
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), key))
    .toBeNull();
  await page.goto(home);
  const member = await household.createMember();
  await household.authenticate(page, member);
  await expect(page).toHaveURL('/households');
});

test('sign-in restores last household but preserves an explicit deep link', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  const home = `/households/${household.household.id}/home`;
  await page.goto(home);
  await expect(
    page.getByRole('button', { name: 'Switch household', exact: true }),
  ).toContainText(household.household.name);
  for (const destination of [
    '/sign-in',
    `/households/${household.household.id}/inventory`,
  ]) {
    await page.context().clearCookies();
    await page.goto(destination);
    await page.getByLabel('Email', { exact: true }).fill(household.admin.email);
    await page
      .getByLabel('Password', { exact: true })
      .fill(household.admin.password);
    await page
      .getByRole('button', { name: 'Sign in', exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(
      destination === '/sign-in' ? home : destination,
    );
  }
});

test('unavailable localStorage does not break household navigation', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage unavailable');
      },
    });
  });
  await page.goto(`/households/${household.household.id}/home`);
  await expect(
    page.getByRole('button', { name: 'Switch household', exact: true }),
  ).toContainText(household.household.name);
  await page.goto('/unknown');
  await expect(page).toHaveURL('/households');
});
