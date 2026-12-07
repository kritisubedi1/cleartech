import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { checkA11y } from './a11y-check.ts';
import {
  FOLLOW_UP,
  MockApi,
  REACTION,
  RESUME_FOLLOW_UP,
  RESUME_LAST_REACTION,
  RESUME_QUESTIONS,
  RESUME_REACTION,
  RESUME_STRENGTH,
} from './mock-api.ts';

const RESUME_PDF = fileURLToPath(new URL('./fixtures/resume.pdf', import.meta.url));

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

async function startCall(
  page: Page,
  api: MockApi,
  setup?: (page: Page) => Promise<void>,
  followUps = true,
) {
  await fakeVoice(page);
  await api.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Data Structures & Algorithms/ }).click();
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await expect(page.getByText('We can hear you.')).toBeVisible();
  await page.getByRole('button', { name: 'Start Data Structures & Algorithms' }).click();
  await expect(page.getByText('Interview with Alex')).toBeVisible();
  await expect(page.getByText('Practice only. Not saved or scored.')).toBeVisible();
  // follow-ups are off by default, so most tests switch them on
  if (followUps) await page.getByLabel('Follow-up questions').check();
  await setup?.(page);
  await page.getByRole('button', { name: 'Start interview' }).click();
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
    // like a real interview, the mic opens by itself once the question has been asked
    await expect(page.getByText(/Listening ·/)).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: "I'm done" }).click();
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

  test('follow-ups are off unless the student turns them on', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startCall(
      page,
      api,
      async (p) => {
        await expect(p.getByLabel('Follow-up questions')).not.toBeChecked();
        // the style only matters for follow-ups, so it stays hidden until they are on
        await expect(p.getByText('Interviewer style')).toBeHidden();
      },
      false,
    );
    await answerQuestion(page, 1);
    await expect(page.getByRole('button', { name: 'Start recording, question 2' })).toBeVisible({
      timeout: 15_000,
    });
    expect(api.calls).not.toContain('POST /answers/ans-1/follow-up');
  });

  test('the call can go full screen', async ({ page }) => {
    await startCall(page, new MockApi({ loggedIn: true, consented: true }));
    const dock = page.getByRole('toolbar', { name: 'Call controls' });
    await dock.getByRole('button', { name: 'Full screen' }).click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label')))
      .toBe('Interview call');
    await dock.getByRole('button', { name: 'Exit full screen' }).click();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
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
      await p.getByRole('radio', { name: 'Record me' }).click();
    });
    await expect(page.getByText('Recording you, on this device only')).toBeVisible();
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
    // the recording is the call itself (interviewer, captions and camera), not an empty file
    const size = await page.evaluate(async () => {
      const a = document.querySelector<HTMLAnchorElement>('a[download^="cleartech-interview-"]');
      return a ? (await (await fetch(a.href)).blob()).size : 0;
    });
    expect(size).toBeGreaterThan(1000);

    await page.getByRole('link', { name: 'Leave the call' }).click();
    await expect(page).toHaveURL(/\/summary$/);
  });

  test('the call screen fits the screen', async ({ page }) => {
    await startCall(page, new MockApi({ loggedIn: true, consented: true }));
    await expect(page.getByRole('button', { name: 'Start recording, question 1' })).toBeVisible();
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sideways).toBeLessThanOrEqual(1);
  });

  test('the topic lobby is technical only: no resume here', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startCall(page, api, async (p) => {
      await expect(p.getByLabel('Add resume (PDF)')).toHaveCount(0);
      await expect(p.getByText(/resume/i)).toHaveCount(0);
    });
  });

  test('a PDF resume is read in the browser and cleaned before it is sent', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startResumeCall(page, api, async (p) => {
      await expect(p.getByRole('button', { name: 'Start interview' })).toBeDisabled();
      await p.getByLabel('Add resume (PDF)').setInputFiles(RESUME_PDF);
      await expect(p.getByText('resume.pdf')).toBeVisible({ timeout: 15_000 });
      // the name comes from the resume and can be changed; it stays on this device
      await expect(p.getByLabel('Alex will call you')).toHaveValue('Sam');
    });
    await expect.poll(() => api.resumesSent.length).toBe(1);
    await expect.poll(() => spoken(page)).toContain("Hi Sam, I'm Alex");
    const sent = api.resumesSent[0];
    // the resume interview isn't about one topic
    expect(sent.track).toBeUndefined();
    expect(sent.resumeText).toContain('Campus bus tracker');
    expect(sent.resumeText).toContain('Kafka');
    // the name, email, phone and links never leave the browser
    expect(sent.resumeText).not.toMatch(/Sam Rivera|sam\.rivera|555|github/);
  });

  test('resume interview: questions, a follow-up conversation, then practice feedback', async ({
    page,
  }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startResumeCall(page, api, async (p) => {
      await expect(p.getByLabel('Follow-up questions')).toHaveCount(0);
      await p.getByLabel('Add resume (PDF)').setInputFiles({
        name: 'cv.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Projects: a chat app in React and Node with WebSockets and Redis for presence.\n' +
            'Experience: software intern, wrote Java microservices that read Kafka events.',
        ),
      });
      await expect(p.getByText('cv.txt')).toBeVisible();
    });

    // first item: answer, then the interviewer digs in with a follow-up
    await expect(page.getByRole('heading', { name: RESUME_QUESTIONS[0] })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Resume question 1 of 2')).toBeVisible();
    await replyOutLoud(page);
    await expect(page.getByRole('heading', { name: RESUME_FOLLOW_UP })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Follow-up on your resume, just for practice')).toBeVisible();
    await replyOutLoud(page);
    await expect.poll(() => spoken(page)).toContain(RESUME_LAST_REACTION);

    // second item: skip it
    await expect(page.getByRole('heading', { name: RESUME_QUESTIONS[1] })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: 'Skip question' }).click();
    await expect(page.getByRole('heading', { name: 'Interview finished' })).toBeVisible({
      timeout: 15_000,
    });

    // practice feedback: how they spoke and notes per question, never a score
    await expect(page.getByRole('heading', { name: 'How you spoke' })).toBeVisible();
    await expect(page.getByText(RESUME_STRENGTH).first()).toBeVisible();
    await expect(page.getByText('End each answer with the result.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to topics' })).toBeVisible();
    await expect(page.getByText(/\d+\s*(\/|out of)\s*\d+|\bpoints?\b/i)).toHaveCount(0);

    const fb = api.feedbackSent[0];
    expect(fb.items).toHaveLength(2);
    expect(fb.items[0].turns.map((t) => t.question)).toEqual([
      RESUME_QUESTIONS[0],
      RESUME_FOLLOW_UP,
    ]);
    expect(fb.items[1].turns).toEqual([{ question: RESUME_QUESTIONS[1], reply: '' }]);

    const said = await spoken(page);
    expect(said).toContain("I've read your résumé");
    expect(said).toContain(`${RESUME_REACTION} ${RESUME_FOLLOW_UP}`);
    expect(said).not.toContain('Your results are ready.');
    // the second reply carried the first one, so the interviewer knew the conversation
    expect(api.resumeReplies[1]).toContain('we used Redis for presence');
    // nothing was recorded or scored
    expect(api.calls.some((c) => c.includes('/answers') || c.includes('/sessions'))).toBe(false);

    // My progress shows how the resume interview went, from this browser only
    await page.goto('/progress');
    await expect(page.getByRole('heading', { name: 'Resume interviews' })).toBeVisible();
    await expect(page.getByText('120 wpm')).toBeVisible();
    await expect(
      page.getByText('Kept in this browser only. ClearTech never receives it.'),
    ).toBeVisible();
  });

  test('ending a resume interview early still gives feedback on what was answered', async ({
    page,
  }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await startResumeCall(page, api, async (p) => {
      await p.getByLabel('Add resume (PDF)').setInputFiles(RESUME_PDF);
      await expect(p.getByText('resume.pdf')).toBeVisible({ timeout: 15_000 });
    });
    await expect(page.getByRole('heading', { name: RESUME_QUESTIONS[0] })).toBeVisible({
      timeout: 15_000,
    });
    await replyOutLoud(page);
    await expect(page.getByRole('heading', { name: RESUME_FOLLOW_UP })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: 'End call' }).click();
    await expect(page.getByRole('heading', { name: 'Interview finished' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How you spoke' })).toBeVisible();
    expect(api.feedbackSent[0].items).toHaveLength(1);
    // the call stays on screen, so the dock points to the feedback below it
    await expect(page.getByRole('button', { name: 'End call' })).toHaveCount(0);
    await page.getByRole('button', { name: 'See feedback' }).click();
    await expect(page.getByRole('heading', { name: 'Interview finished' })).toBeInViewport();
  });

  test('accessibility: home, call lobby, the call, resume lobby and feedback', async ({ page }) => {
    test.setTimeout(90_000);
    const api = new MockApi({ loggedIn: true, consented: true });
    await fakeVoice(page);
    await api.install(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Resume interview' })).toBeVisible();
    await checkA11y(page, 'home');

    await page.getByRole('button', { name: /Data Structures & Algorithms/ }).click();
    await page.getByRole('button', { name: 'Allow microphone' }).click();
    await page.getByRole('button', { name: 'Start Data Structures & Algorithms' }).click();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
    await checkA11y(page, 'call lobby');
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(page.getByRole('button', { name: 'Start recording, question 1' })).toBeVisible({
      timeout: 15_000,
    });
    await checkA11y(page, 'in the call');

    await page.goto('/resume-interview');
    await page.getByLabel('Add resume (PDF)').setInputFiles(RESUME_PDF);
    await expect(page.getByText('resume.pdf')).toBeVisible({ timeout: 15_000 });
    await checkA11y(page, 'resume lobby');
    await page.getByRole('button', { name: 'Start interview' }).click();
    await expect(page.getByRole('heading', { name: RESUME_QUESTIONS[0] })).toBeVisible({
      timeout: 15_000,
    });
    await replyOutLoud(page);
    await expect(page.getByRole('heading', { name: RESUME_FOLLOW_UP })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: 'End call' }).click();
    await expect(page.getByRole('heading', { name: 'How you spoke' })).toBeVisible();
    await checkA11y(page, 'resume feedback');
  });

  test('a file with no readable text is refused with a clear message', async ({ page }) => {
    const api = new MockApi({ loggedIn: true, consented: true });
    await fakeVoice(page);
    await api.install(page);
    await page.goto('/resume-interview');
    await page.getByLabel('Add resume (PDF)').setInputFiles({
      name: 'scan.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hi'),
    });
    await expect(page.getByRole('alert')).toContainText("couldn't find enough text");
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeDisabled();
    expect(api.resumesSent).toEqual([]);
  });
});

/** From the home page: the resume interview card, the mic check, then the lobby. */
async function startResumeCall(page: Page, api: MockApi, setup: (page: Page) => Promise<void>) {
  await fakeVoice(page);
  await api.install(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start resume interview' }).click();
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await expect(page.getByText('We can hear you.')).toBeVisible();
  await page.getByRole('link', { name: 'Start resume interview' }).click();
  await expect(page.getByRole('heading', { name: 'Resume interview' })).toBeVisible();
  await setup(page);
  await page.getByRole('button', { name: 'Start interview' }).click();
}

/** Answer a resume question out loud and send it. */
async function replyOutLoud(page: Page) {
  await expect(page.getByText(/Listening ·/)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: "I'm done" }).click();
}
