import { expect, test } from './fixtures';

test('Settings reserves household name and Danger zone for Admin', async ({
  page,
  household,
}) => {
  // createMember creates an Admin invitation, registers a user, then accepts it.
  const member = await household.createMember();
  await household.authenticate(page, member);
  await page.goto(`/settings?householdId=${household.household.id}`);
  await expect(
    page.getByText('Your role: Member, view only', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Danger zone', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Household name', { exact: true })).toHaveCount(
    0,
  );

  await household.authenticate(page);
  await page.goto(`/settings?householdId=${household.household.id}`);
  await expect(
    page.getByText('Your role: Admin', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Danger zone', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Household name', { exact: true })).toHaveValue(
    household.household.name,
  );
  await expect(
    page.getByLabel('Household name', { exact: true }),
  ).toBeVisible();
});
