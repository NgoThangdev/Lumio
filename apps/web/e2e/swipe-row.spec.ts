import { expect, test } from './fixtures';

test('Tapping an opened row closes it instead of opening the item', async ({
  page,
  household,
}) => {
  const item = await household.createItem({ name: 'Swipe' });
  const list = `/households/${household.household.id}/inventory`;
  await household.authenticate(page);
  await page.goto(list);
  const toggle = page.getByRole('button', {
    name: `Show actions for ${item.name}`,
    exact: true,
  });
  await toggle.focus();
  await page.keyboard.press('Enter');
  const swipe = page.locator('.swipe-reveal', { hasText: item.name });
  await expect(swipe).toHaveAttribute('data-revealed', 'true');
  const row = swipe.locator('.inventory-row');
  await row.locator('.item-identity').click();
  await expect(swipe).toHaveAttribute('data-revealed', 'false');
  await expect(page).toHaveURL(new RegExp(`${list}$`));
  // Closed actions must not show behind the rounded corners of the row.
  await expect(swipe.locator('.swipe-reveal-actions')).toBeHidden();
  await row.locator('.item-identity').click();
  await expect(page).toHaveURL(new RegExp(`${list}/${item.id}`));
});
