import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// A real touch drag, which is what scrolls the page behind a dialog on phones.
async function drag(page: Page, x: number, y: number, distance: number) {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: at === undefined ? [] : [{ x, y: at }],
    });
  await send('touchStart', y);
  for (let step = 1; step <= 8; step++)
    await send('touchMove', y - (distance * step) / 8);
  await send('touchEnd');
  await session.detach();
  // Let any fling settle before reading positions.
  await page.waitForTimeout(400);
}

test('an open sheet keeps the page behind it still and scrolls only itself', async ({
  page,
  household: h,
}) => {
  for (let index = 0; index < 14; index++)
    await h.createItem({
      name: `Scroll item ${index}`,
      quantity: '1',
      primaryUnit: 'kg',
    });
  await page.setViewportSize({ width: 360, height: 420 });
  await h.authenticate(page);
  await page.goto(`/households/${h.household.id}/meals/recipes/new`);
  const open = page.getByRole('button', { name: 'Add ingredient' });
  await open.scrollIntoViewIfNeeded();
  const pageY = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo(0, 60));
  await open.click();
  const sheet = page.getByRole('dialog');
  const body = page.locator('.bottom-sheet-body');
  const before = await pageY();

  await expect(sheet.getByRole('checkbox')).toHaveCount(14);
  await page.waitForTimeout(300); // slide-in animation

  // Long list: the sheet body scrolls, the page does not, even past the end.
  await drag(page, 180, 260, 150);
  await expect
    .poll(() => body.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await body.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await drag(page, 180, 260, 200);
  expect(await pageY()).toBe(before);

  // Nothing to scroll, the header and the backdrop must not move the page.
  const search = sheet.getByRole('searchbox');
  await search.fill('no such item');
  await drag(page, 180, 260, 200);
  await drag(page, 180, 260, -200);
  await drag(page, 180, 50, 200);
  await drag(page, 180, 10, -200);
  await page.mouse.move(180, 260);
  await page.mouse.wheel(0, 400);
  await expect(sheet).toBeVisible();
  expect(await pageY()).toBe(before);

  // Pressing a button leaves the focus (and the phone keyboard) in the field.
  await search.focus();
  const close = sheet.getByRole('button', { name: 'Close' });
  expect(
    await close.evaluate((button) =>
      button.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
      ),
    ),
  ).toBe(false);
  await close.click();
  await expect(sheet).toHaveCount(0);

  // Scrolling works again once the sheet is closed.
  await page.evaluate(() => window.scrollTo(0, 0));
  await drag(page, 180, 260, 120);
  await expect.poll(pageY).toBeGreaterThan(0);
});
