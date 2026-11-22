import { expect, test } from '@playwright/test';
import { MockApi } from './mock-api.ts';

test.describe('grader', () => {
  test('grades blind: no AI score is asked for or shown', async ({ page }) => {
    const api = new MockApi({ role: 'GRADER', loggedIn: true, queue: 2 });
    await api.install(page);
    await page.goto('/');

    // graders land on their queue, and the sidebar has no Results or admin pages
    await expect(page).toHaveURL(/\/grader$/);
    await expect(page.getByText('Blind grading is on')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Results' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Overview' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Start next answer' }).click();
    await expect(page.getByRole('heading', { name: 'Your score' })).toBeVisible();
    await expect(page.getByText('BFS goes level by level with a queue.')).toBeVisible();

    // saving with a criterion left empty is refused, with a clear message
    const criteria = page.locator('.gd-score fieldset');
    await criteria.nth(0).getByRole('radio', { name: '1 of 1 points' }).check({ force: true });
    await page.getByRole('button', { name: 'Save and open next' }).click();
    await expect(page.getByText('Score every criterion before saving')).toBeVisible();
    expect(api.gradesSubmitted).toHaveLength(0);

    await criteria.nth(1).getByRole('radio', { name: '0.5 of 1 points' }).check({ force: true });
    await page.getByRole('button', { name: 'Save and open next' }).click();

    // straight on to the next answer in the queue
    await expect(page).toHaveURL(/\/grader\/a-2$/);
    expect(api.gradesSubmitted).toEqual([
      {
        scores: [
          { criterionKey: 'bfs', pointsAwarded: 1 },
          { criterionKey: 'dfs', pointsAwarded: 0.5 },
        ],
      },
    ]);

    // the grader screens never touch the AI results or the admin console
    expect(api.calls.some((c) => /results|console|report/.test(c))).toBe(false);
  });

  test('a grader cannot open the Results page', async ({ page }) => {
    await new MockApi({ role: 'GRADER', loggedIn: true }).install(page);
    await page.goto('/results');
    await expect(page.getByText('Only the research admin can open this page.')).toBeVisible();
  });
});
