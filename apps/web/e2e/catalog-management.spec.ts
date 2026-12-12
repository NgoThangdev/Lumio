import { apiJson, expect, test } from './fixtures';

test('Admin creates, renames and deletes a location', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/manage`);
  await page
    .getByRole('link', { name: 'Categories & locations', exact: true })
    .click();
  await page.getByRole('tab', { name: 'Locations', exact: true }).click();
  await expect(page).toHaveURL(/\?tab=locations$/);
  const panel = page.getByRole('tabpanel');
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  await panel
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('E2E Loc');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Added E2E Loc');
  const row = panel.getByRole('listitem', { name: 'E2E Loc', exact: true });
  await row.getByRole('button', { name: 'Rename', exact: true }).click();
  await row
    .getByRole('textbox', { name: 'Name', exact: true })
    .fill('E2E Loc 2');
  await row.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Renamed E2E Loc 2');
  const renamed = panel.getByRole('listitem', {
    name: 'E2E Loc 2',
    exact: true,
  });
  await renamed.getByRole('button', { name: 'Delete', exact: true }).click();
  await renamed
    .getByRole('group')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  await expect(renamed).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Deleted E2E Loc 2');
});

test('Duplicate creates and renames preserve the input', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto(
    `/households/${household.household.id}/manage/catalog?tab=locations`,
  );
  const panel = page.getByRole('tabpanel');
  await panel.getByRole('button', { name: 'Add', exact: true }).click();
  const input = panel.getByRole('textbox', { name: 'Name', exact: true });
  await input.fill(household.location.name);
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByRole('alert')).toHaveText(
    'An entry with this name already exists.',
  );
  await expect(input).toHaveValue(household.location.name);
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
  const row = panel.getByRole('listitem', {
    name: household.location.name,
    exact: true,
  });
  const other = await apiJson<{ name: string }>(
    await household.admin.request.post(
      `/api/households/${household.household.id}/locations`,
      { data: { name: 'Other E2E location' } },
    ),
  );
  await row.getByRole('button', { name: 'Rename', exact: true }).click();
  await row.getByRole('textbox').fill(other.name);
  await row.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.getByRole('alert')).toHaveText(
    'An entry with this name already exists.',
  );
  await expect(row.getByRole('textbox')).toHaveValue(other.name);
});

test('In-use category remains and Tags never offer deletion', async ({
  page,
  household,
}) => {
  await household.createItem();
  await apiJson(
    await household.admin.request.post(
      `/api/households/${household.household.id}/tags`,
      { data: { name: 'E2E Tag' } },
    ),
  );
  await household.authenticate(page);
  await page.goto(
    `/households/${household.household.id}/manage/catalog?tab=invalid`,
  );
  await expect(page).toHaveURL(/\?tab=categories$/);
  const row = page.getByRole('listitem', {
    name: household.category.name,
    exact: true,
  });
  await row.getByRole('button', { name: 'Delete', exact: true }).click();
  await row
    .getByRole('group')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
  const snackbar = page.getByRole('alert');
  await expect(snackbar).toContainText(
    'In use by items or shopping trips, change the category of those items first',
  );
  await expect(row.getByRole('alert')).toHaveCount(0);
  await expect(snackbar).not.toContainText('CATEGORY_IN_USE');
  await expect(
    snackbar.getByRole('button', { name: 'Retry', exact: true }),
  ).toHaveCount(0);
  // Advance beyond both success durations: errors must remain until dismissed.
  await page.clock.install();
  await page.mouse.move(0, 0);
  await page.clock.fastForward(15_000);
  await expect(snackbar).toBeVisible();
  await snackbar.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(snackbar).toHaveCount(0);
  await expect(row).toBeVisible();
  await page.getByRole('tab', { name: 'Tags', exact: true }).click();
  await expect(page).toHaveURL(/\?tab=tags$/);
  await expect(
    page.getByRole('listitem', { name: 'E2E Tag', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('tabpanel')
      .getByRole('button', { name: 'Delete', exact: true }),
  ).toHaveCount(0);
});

test('Member lists have no mutation controls and Add Item link is Admin-only', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/inventory`);
  await page.getByRole('link', { name: 'Add item', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('link', { name: 'Manage categories', exact: true }),
  ).toBeVisible();
  const member = await household.createMember();
  await household.authenticate(page, member);
  await page.goto(
    `/households/${household.household.id}/manage/catalog?tab=categories`,
  );
  await expect(
    page.getByRole('listitem', { name: household.category.name, exact: true }),
  ).toBeVisible();
  for (const tab of ['Categories', 'Locations', 'Tags']) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(
      page
        .getByRole('tabpanel')
        .getByRole('button', { name: /^(Add|Rename|Delete|Settings)$/ }),
    ).toHaveCount(0);
  }
  await page.goto(`/households/${household.household.id}/inventory`);
  await page.getByRole('link', { name: 'Add item', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('link', { name: 'Manage categories', exact: true }),
  ).toHaveCount(0);
});
