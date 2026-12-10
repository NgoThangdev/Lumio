import { expect, test } from './fixtures';

test('Admin opens Household tab and sees management sections', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto(`/households/${household.household.id}/home`);
  await page
    .getByRole('navigation', { name: 'Household sections' })
    .getByRole('link', { name: 'Household', exact: true })
    .click();
  await expect(page).toHaveURL(`/households/${household.household.id}/manage`);
  await expect(
    page.getByRole('heading', { name: 'Danger zone', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Members', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Create invitation', exact: true }),
  ).toBeVisible();
});

test('Member opens Household tab without Admin controls', async ({
  page,
  household,
}) => {
  const member = await household.createMember();
  await household.authenticate(page, member);
  await page.goto(`/households/${household.household.id}/home`);
  await page
    .getByRole('navigation', { name: 'Household sections' })
    .getByRole('link', { name: 'Household', exact: true })
    .click();
  await expect(
    page.getByText('Your role: Member, view only', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Danger zone', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Household name', { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('button', { name: 'Create invitation', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('.settings-disclosure')).toHaveCount(0);
  // The existing API restricts member-list reads to Admins.
  await expect(
    page.getByText('Only household Admins can view the members list.', {
      exact: true,
    }),
  ).toBeVisible();
});

test('Legacy members route replaces history with Household management', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto('/settings');
  await page.goto(`/households/${household.household.id}/members`);
  await expect(page).toHaveURL(`/households/${household.household.id}/manage`);
  await page.goBack();
  await expect(page).toHaveURL('/settings');
});

test('Personal Settings excludes household management and pending deletions', async ({
  page,
  household,
}) => {
  await household.authenticate(page);
  await page.goto(`/settings?householdId=${household.household.id}`);
  await expect(
    page.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#household-settings')).toHaveCount(0);
  await expect(page.locator('#danger-zone-settings')).toHaveCount(0);
  await expect(page.locator('#pending-deletions-settings')).toHaveCount(0);
  await page.goto('/households');
  await expect(page.locator('#pending-deletions-settings')).toBeVisible();
});
