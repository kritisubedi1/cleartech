import { expect, test, type Page } from '@playwright/test';
import { FOLLOW_UP, MockApi, REACTION } from './mock-api.ts';

// Runs against a second copy of the web app started with VITE_INTERVIEW_CALL=on
// (see playwright.config.ts). The normal tests check the app with the call switched off.

// The browser's voice is replaced with a quick fake that remembers what it was asked to say.
async function fakeVoice(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    (window as unknown as { spoken: string[] }).spoken = spoken;
    class Utterance {
      text: string;
      voice: unknown = null;
      rate = 1;
      pitch = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    let timers: number[] = [];
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [],
        speak: (u: Utterance) => {
          spoken.push(u.text);
          timers.push(window.setTimeout(() => u.onend?.(), 20));
        },
        cancel: () => {
          timers.forEach((t) => window.clearTimeout(t));
          timers = [];
        },
      },
    });
  });
}

const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.join(' '));

async function startCall(page: Page, api: MockApi, setup?: (page: Page) => Promise<void>) {
  await fakeVoice(page);
  await api.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Data Structures & Algorithms/ }).click();
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await expect(page.getByText('We can hear you.')).toBeVisible();
  await page.getByRole('button', { name: 'Start Data Structures & Algorithms' }).click();
  await expect(page.getByText('Interview with Alex')).toBeVisible();
  await expect(page.getByText('They are not saved or scored.')).toBeVisible();
  await setup?.(page);
  await page.getByRole('button', { name: 'Join the interview' }).click();
}

async function answerQuestion(page: Page, n: number) {
  await page.getByRole('button', { name: `Start recording, question ${n}` }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: `Stop recording, question ${n}` }).click();
  await page.getByRole('button', { name: `Submit answer, question ${n}` }).click();
}

test.describe('interview call', () => {
  test('Alex asks each question, then a follow-up, and reacts to the reply', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startCall(page, api);

    // question 1 is read out, then the normal recorder appears
    await expect(page.getByRole('heading', { name: 'BFS vs DFS' })).toBeVisible();
    await answerQuestion(page, 1);

    // graded as usual, then one follow-up that is only for practice
    await expect(page.getByRole('heading', { name: FOLLOW_UP })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Answer the follow-up' }).click();
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: 'Stop' }).click();
    await page.getByRole('button', { name: 'Send reply' }).click();
    // the fake voice finishes in 20 ms, so the reaction is on screen only briefly: check it was said
    await expect.poll(() => spoken(page)).toContain(REACTION);

    // then on to question 2, and this time the student skips the follow-up
    await expect(page.getByRole('heading', { name: 'Stacks and queues' })).toBeVisible();
    await answerQuestion(page, 2);
    await page.getByRole('button', { name: 'Skip follow-up' }).click({ timeout: 15_000 });

    await expect(page.getByRole('heading', { name: 'Interview finished' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'See your results' })).toBeVisible();

    const said = await spoken(page);
    expect(said).toContain("Hi, I'm Alex");
    expect(said).toContain('First question.');
    expect(said).toContain('breadth-first search and depth-first search');
    expect(said).toContain(FOLLOW_UP);
    expect(said).toContain("That's the end of the interview.");
    expect(api.calls).toContain('POST /answers/ans-1/follow-up');
    expect(api.calls).toContain('POST /answers/ans-1/follow-up/reply');
    expect(api.followUpStyles[0]).toBe('friendly');
  });

  test('the student picks the interviewer and the style before joining', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startCall(page, api, async (p) => {
      await p.getByText('Maya', { exact: true }).click();
      await p.getByText('Tough', { exact: true }).click();
      await expect(p.getByText('Interview with Maya')).toBeVisible();
    });
    await answerQuestion(page, 1);
    await expect(page.getByRole('heading', { name: FOLLOW_UP })).toBeVisible({ timeout: 15_000 });
    expect(api.followUpStyles).toEqual(['tough']);
    expect(await spoken(page)).toContain("Hi, I'm Maya");
  });

  test('follow-ups can be switched off', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startCall(page, api, async (p) => {
      await p.getByLabel('Ask me a follow-up after each answer').uncheck();
    });
    await answerQuestion(page, 1);
    await expect(page.getByRole('button', { name: 'Start recording, question 2' })).toBeVisible({
      timeout: 15_000,
    });
    expect(api.calls).not.toContain('POST /answers/ans-1/follow-up');
  });

  test('the controls work: captions, mute and end call', async ({ page }) => {
    await startCall(page, new MockApi({ loggedIn: true, consented: true }));
    const dock = page.getByRole('toolbar', { name: 'Call controls' });
    const captions = dock.getByRole('button', { name: 'Captions' });
    await expect(captions).toHaveAttribute('aria-pressed', 'true');
    await captions.click();
    await expect(captions).toHaveAttribute('aria-pressed', 'false');
    await dock.getByRole('button', { name: 'Mute' }).click();
    await expect(dock.getByRole('button', { name: 'Unmute' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(dock.getByRole('link', { name: 'End call' })).toHaveAttribute(
      'href',
      /\/session\/.+\/summary$/,
    );
  });

  test('carries on without follow-ups when the API has them switched off', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true, followUps: false });
    await startCall(page, api);
    await answerQuestion(page, 1);
    await expect(page.getByRole('button', { name: 'Start recording, question 2' })).toBeVisible({
      timeout: 15_000,
    });
    expect(api.calls).toContain('POST /answers/ans-1/follow-up');
  });

  test('the student can record themselves and download it, and the video is never uploaded', async ({
    page,
  }) => {
    await page.context().grantPermissions(['microphone', 'camera']);
    // anything sent to a server that looks like video would be an upload we promised not to do
    const videoSent: string[] = [];
    page.on('request', (r) => {
      const body = r.postDataBuffer()?.toString('latin1') ?? '';
      if (/video\//.test(r.headers()['content-type'] ?? '') || body.includes('video/')) {
        videoSent.push(r.url());
      }
    });
    await startCall(page, new MockApi({ loggedIn: true, consented: true }), async (p) => {
      await p.getByText('Camera and recording', { exact: true }).click();
    });
    await expect(page.getByText('REC, this device only')).toBeVisible();
    await page.waitForTimeout(1500);

    // ending the call offers the video first, so it isn't lost
    await page
      .getByRole('toolbar', { name: 'Call controls' })
      .getByRole('button', { name: 'End call' })
      .click();
    await expect(page.getByRole('heading', { name: 'Your video is ready' })).toBeVisible();
    const download = page.getByRole('link', { name: 'Download my video' });
    await expect(download).toHaveAttribute('href', /^blob:/);
    await expect(download).toHaveAttribute('download', /^cleartech-interview-.+\.(webm|mp4)$/);
    expect(videoSent).toEqual([]);

    await page.getByRole('link', { name: 'Leave the call' }).click();
    await expect(page).toHaveURL(/\/summary$/);
  });

  test('the student can skip the interviewer and just record their answers', async ({ page }) => {
    await fakeVoice(page);
    await new MockApi({ loggedIn: true, consented: true }).install(page);
    await page.goto('/');
    await page.getByRole('button', { name: /Data Structures & Algorithms/ }).click();
    await page.getByRole('button', { name: 'Allow microphone' }).click();
    await expect(page.getByText('We can hear you.')).toBeVisible();
    await page.getByRole('button', { name: 'Start Data Structures & Algorithms' }).click();
    await expect(page.getByText('How do you want to practise?')).toBeVisible();

    await page.getByRole('button', { name: 'Just record my answers, no interviewer' }).click();
    // the plain recorder: every question on the page, and no call
    await expect(page.getByRole('button', { name: 'Start recording, question 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start recording, question 2' })).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'Call controls' })).toHaveCount(0);
    expect(await spoken(page)).toBe('');
  });

  test('the call screen fits the screen', async ({ page }) => {
    await startCall(page, new MockApi({ loggedIn: true, consented: true }));
    await expect(page.getByRole('button', { name: 'Start recording, question 1' })).toBeVisible();
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBeLessThanOrEqual(1);
  });
});
