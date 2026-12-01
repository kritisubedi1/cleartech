import { expect, test } from '@playwright/test';
import { LOGIN_CODE, MockApi } from './mock-api.ts';

test.describe('student', () => {
  test('a logged-out visitor sees the welcome page first', async ({ page }) => {
    await new MockApi().install(page);
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('logs in with a MUN email and a 6-digit code, then gives consent', async ({ page }) => {
    const api = new MockApi();
    await api.install(page);
    await page.goto('/login');

    await page.getByLabel('MUN email').fill('student@mun.ca');
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    // a wrong code shows the API's message and keeps the student on the page
    await page.getByLabel('Digit 1 of 6').click();
    await page.keyboard.type('999999');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByText('That code is not right')).toBeVisible();

    // each box selects its digit on focus, so typing again replaces the wrong code
    await page.getByLabel('Digit 1 of 6').click();
    await page.keyboard.type(LOGIN_CODE);
    await page.getByRole('button', { name: 'Log in' }).click();

    // first visit: the consent form comes before anything else
    await expect(page).toHaveURL(/\/consent$/);
    const agree = page.getByRole('button', { name: 'I agree, continue' });
    await expect(agree).toBeDisabled();
    await page.getByLabel('I have read this and I agree to take part.').check();
    await agree.click();

    await expect(page.getByRole('heading', { name: 'Choose a topic' })).toBeVisible();
    expect(api.calls).toContain('POST /me/consent');
  });

  test('answers a question out loud and reads the two-part report', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await api.install(page);
    await page.goto('/');

    await page.getByRole('button', { name: /Data Structures & Algorithms/ }).click();

    // mic check with the browser's fake microphone
    await expect(page.getByRole('heading', { name: 'Check your microphone' })).toBeVisible();
    await page.getByRole('button', { name: 'Allow microphone' }).click();
    await expect(page.getByText('We can hear you.')).toBeVisible();
    await page.getByRole('button', { name: 'Start Data Structures & Algorithms' }).click();

    // record, stop, submit
    await expect(page.getByRole('heading', { name: 'BFS vs DFS' })).toBeVisible();
    await page.getByRole('button', { name: 'Start recording, question 1' }).click();
    await expect(page.getByText('Recording', { exact: true })).toBeVisible();
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: 'Stop recording, question 1' }).click();
    await page.getByRole('button', { name: 'Submit answer, question 1' }).click();
    expect(api.calls.some((c) => /^POST \/sessions\/s-1\/questions\/q-bfs\/answers$/.test(c))).toBe(
      true,
    );

    // processing, then the report
    await page.getByRole('link', { name: 'View report, question 1' }).click({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Technical correctness' })).toBeVisible();

    // a summary of the technical part at the top: two points covered, one to work on
    const glance = page.locator('.glance');
    await expect(glance.getByRole('heading', { name: 'What you covered' })).toBeVisible();
    await expect(glance.locator('li')).toHaveCount(3);
    await expect(glance.getByRole('heading', { name: 'To work on' })).toBeVisible();
    await glance.getByRole('button', { name: 'Says when to choose each one' }).click();
    await expect(page.locator('#crit-when')).toBeFocused();

    // the two results stay separate: delivery is labelled as not scored
    await expect(page.getByRole('heading', { name: 'Delivery observations' })).toBeVisible();
    await expect(page.getByText('Not scored')).toBeVisible();
    // the pace gauge agrees with the delivery rules' typical range
    await expect(page.locator('.pace')).toContainText('132 wpm');
    await expect(page.locator('.pace')).toContainText('within the typical range');
    await expect(page.locator('.pace')).toContainText('110–170');

    // full marks get no tip; a partly met 2-point criterion gets one, with the right wording
    await expect(page.locator('.crit-tip')).toHaveCount(1);
    await expect(page.locator('.crit-tip')).toContainText('To get full marks');
    await expect(page.locator('.crit-tip')).toContainText('Use BFS for the shortest path');

    // the model answer is folded away until opened
    const model = page.getByText('See a model answer');
    await model.click();
    await expect(page.getByText('Breadth-first search explores level by level')).toBeVisible();
  });

  test('my progress shows scores over time, by topic, and links to each report', async ({
    page,
  }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'My progress' }).first().click();
    await expect(page.getByRole('heading', { name: 'My progress' })).toBeVisible();
    await expect(page.locator('.progress-stats')).toContainText('56%');
    await expect(page.locator('.progress-stats')).toContainText('+38 pts');
    await expect(page.getByRole('group', { name: /from 38% to 75%/ })).toBeVisible();
    // pace is a separate chart, never mixed into the technical one
    await expect(page.getByRole('heading', { name: 'Speaking pace over time' })).toBeVisible();
    await expect(page.getByText('typical range, 110–170 words per minute')).toBeVisible();
    // newest first in the table, and each row opens its report
    await expect(page.locator('.progress-table tbody tr').first()).toContainText(
      'Stacks and queues',
    );
    await page.getByRole('link', { name: 'View report, Stacks and queues' }).click();
    await expect(page.getByRole('heading', { name: 'Technical correctness' })).toBeVisible();
  });

  test('a slow report shows a page-shaped placeholder, then the report', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    // hold the report back for a moment, then let the mock answer it
    await page.route('**/api/answers/ans-1/report', async (route) => {
      await new Promise((r) => setTimeout(r, 1000));
      await route.fallback();
    });
    await page.goto('/report/ans-1');
    await expect(page.getByRole('status', { name: 'Loading report...' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Technical correctness' })).toBeVisible();
    await expect(page.getByRole('status', { name: 'Loading report...' })).toHaveCount(0);
    await expect(page.getByLabel('Score 2.5 out of 4')).toBeVisible();
  });

  test('my progress invites a first answer when there is nothing yet', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true, noProgress: true }).install(page);
    await page.goto('/progress');
    await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start an interview' })).toBeVisible();
  });

  test('a student is sent away from the grading screen', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/grader');
    await expect(page.getByRole('heading', { name: 'This page is for evaluators' })).toBeVisible();
  });
});
