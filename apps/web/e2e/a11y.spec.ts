import { expect, test } from '@playwright/test';
import { checkA11y } from './a11y-check.ts';
import { MockApi } from './mock-api.ts';

test.describe('accessibility', () => {
  test('welcome and login', async ({ page }) => {
    await new MockApi({ loggedIn: false, consented: false }).install(page);
    await page.goto('/welcome');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkA11y(page, 'welcome');
    await page.goto('/login');
    await expect(page.getByLabel('MUN email')).toBeVisible();
    await checkA11y(page, 'login');
  });

  test('consent', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: false }).install(page);
    await page.goto('/consent');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkA11y(page, 'consent');
  });

  test('home, mic check, my progress and a report', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Choose a topic' })).toBeVisible();
    await checkA11y(page, 'home');
    await page.goto('/setup');
    await expect(page.getByRole('heading', { name: 'Check your microphone' })).toBeVisible();
    await checkA11y(page, 'mic check');
    await page.goto('/progress');
    await expect(page.getByRole('heading', { name: 'My progress' })).toBeVisible();
    await checkA11y(page, 'my progress');
    await page.goto('/report/ans-1');
    await expect(page.getByRole('heading', { name: 'Delivery observations' })).toBeVisible();
    await checkA11y(page, 'report');
  });

  test('how scoring works and your data', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/how-scoring-works');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkA11y(page, 'how scoring works');
    await page.goto('/your-data');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkA11y(page, 'your data');
  });

  test('dark mode: home, my progress and a report keep enough contrast', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Choose a topic' })).toBeVisible();
    await checkA11y(page, 'home (dark)');
    await page.goto('/progress');
    await expect(page.getByRole('heading', { name: 'My progress' })).toBeVisible();
    await checkA11y(page, 'my progress (dark)');
    await page.goto('/report/ans-1');
    await expect(page.getByRole('heading', { name: 'Delivery observations' })).toBeVisible();
    await checkA11y(page, 'report (dark)');
  });
});
