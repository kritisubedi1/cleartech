import { expect, test, type Page } from '@playwright/test';
import { MockApi } from './mock-api.ts';

// nothing on the page may be wider than the screen (no sideways scrolling on a phone)
async function expectNoSidewaysScroll(page: Page) {
  const widths = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(widths[0]).toBeLessThanOrEqual(widths[1]);
}

test.describe('layout on every screen size', () => {
  for (const path of ['/welcome', '/login']) {
    test(`${path} fits the screen`, async ({ page }) => {
      await new MockApi().install(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoSidewaysScroll(page);
    });
  }

  test('the student pages fit the screen and Log out is always reachable', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    for (const path of ['/', '/progress', '/how-scoring-works', '/your-data', '/setup']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    }
  });

  test('the admin tables fit the screen', async ({ page }) => {
    await new MockApi({ role: 'ADMIN', loggedIn: true }).install(page);
    for (const path of ['/admin', '/admin/participants', '/admin/questions', '/results']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
  });

  test('logging out returns to the login page', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
