import { expect, test } from '@playwright/test';
import { MockApi } from './mock-api.ts';

test.describe('admin', () => {
  test('lands on the overview and can move through the console', async ({ page }) => {
    await new MockApi({ role: 'ADMIN', loggedIn: true }).install(page);
    await page.goto('/');

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
    // graders are listed with counts only
    await expect(page.getByText('Grader A').first()).toBeVisible();
    await expect(page.getByText('Grader B').first()).toBeVisible();

    await page.getByRole('link', { name: 'Participants' }).first().click();
    await expect(page.getByRole('heading', { name: 'Participants', level: 1 })).toBeVisible();
    await expect(page.getByText('P03').first()).toBeVisible();

    await page.getByRole('link', { name: 'Question bank' }).first().click();
    await expect(page.getByRole('heading', { name: 'Question bank', level: 1 })).toBeVisible();
    await expect(page.getByText('BFS vs DFS').first()).toBeVisible();

    await page.getByRole('link', { name: 'Results' }).first().click();
    await expect(page.getByRole('heading', { name: 'Results', level: 1 })).toBeVisible();
  });

  test('the data export page explains where the files must be kept', async ({ page }) => {
    await new MockApi({ role: 'ADMIN', loggedIn: true }).install(page);
    await page.goto('/admin/exports');
    await expect(page.getByText('never inside the repo')).toBeVisible();
    await expect(page.getByRole('button', { name: /Download CSV/ })).toHaveCount(3);
  });
});
