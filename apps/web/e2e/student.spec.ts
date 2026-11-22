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

    // the two results stay separate: delivery is labelled as not scored
    await expect(page.getByRole('heading', { name: 'Delivery observations' })).toBeVisible();
    await expect(page.getByText('Not scored')).toBeVisible();

    // full marks get no tip; a partly met 2-point criterion gets one, with the right wording
    await expect(page.locator('.crit-tip')).toHaveCount(1);
    await expect(page.locator('.crit-tip')).toContainText('To get full marks');
    await expect(page.locator('.crit-tip')).toContainText('Use BFS for the shortest path');

    // the model answer is folded away until opened
    const model = page.getByText('See a model answer');
    await model.click();
    await expect(page.getByText('Breadth-first search explores level by level')).toBeVisible();
  });

  test('a student is sent away from the grading screen', async ({ page }) => {
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/grader');
    await expect(page.getByRole('heading', { name: 'This page is for evaluators' })).toBeVisible();
  });
});
