import type { INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CONSENT_VERSION,
  FollowUpQuestionResponseSchema,
  FollowUpReplyResponseSchema,
  ResumeQuestionsResponseSchema,
  ResumeFeedbackResponseSchema,
  ResumeReplyResponseSchema,
} from '@cleartech/shared';
import { AuthModule } from '../auth/auth.module.js';
import { fakeAuthPrisma } from '../auth/fake-auth-prisma.js';
import { MAILER, type Mailer } from '../auth/mailer.js';
import { AllExceptionsFilter } from '../common/all-exceptions.filter.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  TRANSCRIPTION_PROVIDER,
  type TranscriptionProvider,
} from '../transcription/transcription.types.js';
import {
  FOLLOW_UP_COACH,
  type FollowUpCoach,
  type FollowUpInput,
  type ReactionInput,
  type ResumeChatInput,
  type ResumeInput,
  type ResumeQuestion,
} from './follow-up.types.js';
import { InterviewCallController, InterviewCallEnabledGuard } from './interview-call.controller.js';
import { ResumeController } from './resume.controller.js';

const audioDir = mkdtempSync(join(tmpdir(), 'ct-followup-'));
process.env.DATABASE_URL ||= 'postgresql://test:test@localhost:5432/test';
process.env.ADMIN_TOKEN ||= 'test-admin-token';
process.env.USE_FAKE_PROVIDERS ||= 'true';
process.env.AUDIO_STORAGE_DIR = audioDir;

// switch the feature on and off per test without touching the cached env
let callOn = true;
vi.mock('../config/env.js', async (orig) => {
  const real = await orig<typeof import('../config/env.js')>();
  return { ...real, env: () => ({ ...real.env(), INTERVIEW_CALL: callOn }) };
});

const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4096, 1)]);

describe('interview call follow-ups (HTTP)', () => {
  let app: INestApplication;
  let db: ReturnType<typeof fakeAuthPrisma>;
  const sent: string[] = [];
  const mailer: Mailer = { sendLoginCode: async (_to, code) => void sent.push(code) };
  const asked: FollowUpInput[] = [];
  const reacted: ReactionInput[] = [];
  const resumes: ResumeInput[] = [];
  const chats: ResumeChatInput[] = [];
  const feedbackAsked: { items: unknown[] }[] = [];
  let feedbackFails = false;
  // what the fake interviewer "writes" for resume questions; tests can swap in made-up ones
  let resumeAnswer: ResumeQuestion[][] = [];
  const coach: FollowUpCoach = {
    ask: async (input) => {
      asked.push(input);
      return 'Why does BFS need a queue?';
    },
    askAboutResume: async (input) => {
      resumes.push(input);
      return (
        resumeAnswer.shift() ?? [
          {
            question: 'Tell me about the chat app you built. How did presence work?',
            anchor: 'chat app',
          },
          {
            question: 'How did you test the Java microservices that read Kafka?',
            anchor: 'Java microservices',
          },
          {
            question: 'Why did you choose PostgreSQL for the chat app data?',
            anchor: 'PostgreSQL',
          },
        ]
      );
    },
    converse: async (input) => {
      chats.push(input);
      return { reaction: 'Good, that is clear.', followUp: 'How did you handle reconnects?' };
    },
    resumeFeedback: async (input) => {
      feedbackAsked.push(input);
      if (feedbackFails) throw new Error('busy');
      return {
        items: input.items.map(() => ({ strength: 'Clear.', improve: 'Add a number.' })),
        overall: 'Say the result first.',
      };
    },
    react: async (input) => {
      reacted.push(input);
      return 'Nice, that is right.';
    },
  };
  const deleted: string[] = [];
  const transcriber: TranscriptionProvider = {
    transcribe: async () => ({
      providerJobId: 'job-1',
      text: 'because it visits nodes level by level',
      // 7 words in 2.8 seconds: 150 words a minute
      words: 'because it visits nodes level by level'
        .split(' ')
        .map((text, i) => ({ text, start: i * 400, end: i * 400 + 400, confidence: 0.9 })),
      confidence: 0.9,
      durationMs: 2000,
    }),
    deleteJob: async (id) => void deleted.push(id),
  };
  let answer: Record<string, unknown>;

  beforeEach(async () => {
    callOn = true;
    asked.length = 0;
    reacted.length = 0;
    resumes.length = 0;
    chats.length = 0;
    feedbackAsked.length = 0;
    feedbackFails = false;
    resumeAnswer = [];
    deleted.length = 0;
    db = fakeAuthPrisma();
    answer = {
      id: 'a1',
      status: 'COMPLETE',
      session: { userId: 'nobody' },
      question: { prompt: 'Explain BFS vs DFS.', keyTerms: ['BFS'] },
      transcript: { text: 'BFS goes wide and DFS goes deep.' },
      contentGrade: {
        scores: [
          {
            pointsAwarded: 2,
            criterion: { points: 2, sortOrder: 0, description: 'Says what BFS does' },
          },
          {
            pointsAwarded: 0,
            criterion: { points: 2, sortOrder: 1, description: 'BFS uses a queue' },
          },
        ],
      },
    };
    Object.assign(db, { answer: { findUnique: async () => answer } });
    const mod = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule],
      controllers: [InterviewCallController, ResumeController],
      providers: [
        InterviewCallEnabledGuard,
        { provide: FOLLOW_UP_COACH, useValue: coach },
        { provide: TRANSCRIPTION_PROVIDER, useValue: transcriber },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(db)
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = mod.createNestApplication({ logger: false });
    await app.init();
  });
  afterEach(async () => app?.close());

  async function student(consented = true) {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/auth/request-code').send({ email: 'student@mun.ca' }).expect(200);
    await agent
      .post('/auth/verify-code')
      .send({ email: 'student@mun.ca', code: sent.at(-1) })
      .expect(200);
    const user = db.users.at(-1)!;
    if (consented)
      Object.assign(user, { consentVersion: CONSENT_VERSION, consentGivenAt: new Date() });
    answer.session = { userId: user.id };
    return agent;
  }

  it('is hidden when the feature is off, even for the owner', async () => {
    const s = await student();
    callOn = false;
    await s.post('/answers/a1/follow-up').expect(404);
    await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why?')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(404);
    expect(
      readdirSync(audioDir, { recursive: true }).filter((f) => String(f).endsWith('.webm')),
    ).toEqual([]);
  });

  it('needs a login and consent', async () => {
    await request(app.getHttpServer()).post('/answers/a1/follow-up').expect(401);
    const s = await student(false);
    const res = await s.post('/answers/a1/follow-up').expect(403);
    expect(res.body.error.code).toBe('CONSENT_REQUIRED');
  });

  it("won't ask about someone else's answer", async () => {
    const s = await student();
    answer.session = { userId: 'someone-else' };
    await s.post('/answers/a1/follow-up').expect(403);
  });

  it('waits until the answer is graded', async () => {
    const s = await student();
    answer.status = 'SCORING';
    const res = await s.post('/answers/a1/follow-up').expect(409);
    expect(res.body.error.code).toBe('REPORT_NOT_READY');
  });

  it('asks a follow-up about the points the student missed', async () => {
    const s = await student();
    const res = await s.post('/answers/a1/follow-up').expect(200);
    expect(FollowUpQuestionResponseSchema.parse(res.body).question).toBe(
      'Why does BFS need a queue?',
    );
    expect(asked[0].missedPoints).toEqual(['BFS uses a queue']);
    expect(asked[0].transcript).toBe('BFS goes wide and DFS goes deep.');
    expect(asked[0].style).toBe('friendly'); // no body means friendly
  });

  it('passes the chosen style on, and rejects unknown ones', async () => {
    const s = await student();
    await s.post('/answers/a1/follow-up').send({ style: 'tough' }).expect(200);
    expect(asked[0].style).toBe('tough');
    const bad = await s.post('/answers/a1/follow-up').send({ style: 'mean' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('reacts to the spoken reply, then deletes the audio and the provider copy', async () => {
    const s = await student();
    const res = await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why does BFS need a queue?')
      .field('style', 'neutral')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(200);
    expect(FollowUpReplyResponseSchema.parse(res.body)).toEqual({
      transcript: 'because it visits nodes level by level',
      reaction: 'Nice, that is right.',
    });
    expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
    expect(deleted).toEqual(['job-1']);
    expect(reacted[0].style).toBe('neutral');
  });

  it('deletes the audio even when the reply is rejected', async () => {
    const s = await student();
    answer.status = 'FAILED';
    await s
      .post('/answers/a1/follow-up/reply')
      .field('followUp', 'Why?')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(409);
    expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
  });

  it('needs the follow-up question with the reply', async () => {
    const s = await student();
    await s
      .post('/answers/a1/follow-up/reply')
      .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
      .expect(400); // the audio is deleted even though the request was rejected
    expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
  });

  describe('resume questions', () => {
    const resumeText = [
      'Jane Doe',
      'jane.doe@mun.ca | (709) 555-0123 | github.com/janedoe',
      'Projects: a chat app in React and Node with PostgreSQL and WebSockets.',
      'Experience: software intern, wrote Java microservices with Kafka.',
    ].join('\n');

    it('asks questions from a cleaned resume and keeps nothing', async () => {
      const s = await student();
      const res = await s
        .post('/interview-call/resume/questions')
        .send({ resumeText, track: 'DSA', style: 'tough' })
        .expect(200);
      expect(ResumeQuestionsResponseSchema.parse(res.body).questions).toHaveLength(3);
      expect(resumes[0].track).toBe('DSA');
      expect(resumes[0].style).toBe('tough');
      // the name line and contact details never reach the interviewer
      expect(resumes[0].resume).not.toMatch(/Jane|jane\.doe|555|github/);
      expect(resumes[0].resume).toContain('chat app in React');
    });

    it('drops questions about things that are not on the resume, and asks again', async () => {
      resumeAnswer = [
        [
          {
            question: 'Tell me about your Rust compiler project and its parser?',
            anchor: 'Rust compiler',
          },
          {
            question: 'Tell me about the chat app you built. How did presence work?',
            anchor: 'chat app',
          },
        ],
        [
          {
            question: 'How did you test the Java microservices that read Kafka?',
            anchor: 'Java microservices',
          },
          {
            question: 'Tell me about the chat app you built. How did presence work?',
            anchor: 'chat app',
          },
        ],
      ];
      const s = await student();
      const res = await s
        .post('/interview-call/resume/questions')
        .send({ resumeText, track: 'DSA' })
        .expect(200);
      expect(resumes).toHaveLength(2);
      expect(res.body.questions).toEqual([
        'How did you test the Java microservices that read Kafka?',
        'Tell me about the chat app you built. How did presence work?',
      ]);
    });

    it('says so when no real question could be made', async () => {
      resumeAnswer = [
        [{ question: 'Tell me about your time at Google?', anchor: 'Google' }],
        [{ question: 'Tell me about your time at Google?', anchor: 'Google' }],
      ];
      const s = await student();
      await s
        .post('/interview-call/resume/questions')
        .send({ resumeText, track: 'DSA' })
        .expect(503);
    });

    it('needs a login, consent and the feature switched on', async () => {
      const body = { resumeText, track: 'DSA' };
      await request(app.getHttpServer())
        .post('/interview-call/resume/questions')
        .send(body)
        .expect(401);
      const s = await student(false);
      await s.post('/interview-call/resume/questions').send(body).expect(403);
      callOn = false;
      await s.post('/interview-call/resume/questions').send(body).expect(404);
    });

    it('rejects a resume that is empty or far too long', async () => {
      const s = await student();
      await s
        .post('/interview-call/resume/questions')
        .send({ resumeText: 'too short', track: 'DSA' })
        .expect(400);
      await s
        .post('/interview-call/resume/questions')
        .send({ resumeText: 'x'.repeat(9000), track: 'DSA' })
        .expect(400);
    });

    it('reacts, may ask a follow-up, then deletes the audio and the provider copy', async () => {
      const s = await student();
      const res = await s
        .post('/interview-call/resume/reply')
        .field('question', 'Tell me about the chat app you built.')
        .field('resumeText', resumeText)
        .field('turns', '[]')
        .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
        .expect(200);
      expect(ResumeReplyResponseSchema.parse(res.body)).toEqual({
        transcript: 'because it visits nodes level by level',
        reaction: 'Good, that is clear.',
        followUp: 'How did you handle reconnects?',
        delivery: {
          wordCount: 7,
          speakingTimeMs: 2800,
          wordsPerMinute: 150,
          fillerCount: 0,
          longPauseCount: 0,
          hedges: [],
        },
      });
      expect(chats[0].turns).toEqual([
        {
          question: 'Tell me about the chat app you built.',
          reply: 'because it visits nodes level by level',
        },
      ]);
      expect(chats[0].resume).not.toMatch(/Jane|555/);
      expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
      expect(deleted).toEqual(['job-1']);
    });

    it('stops asking follow-ups after two on the same item', async () => {
      const s = await student();
      const turns = [
        { question: 'Tell me about the chat app.', reply: 'React and Node' },
        { question: 'How did presence work?', reply: 'Redis' },
      ];
      const res = await s
        .post('/interview-call/resume/reply')
        .field('question', 'How did you handle reconnects?')
        .field('resumeText', resumeText)
        .field('turns', JSON.stringify(turns))
        .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
        .expect(200);
      expect(res.body.followUp).toBeNull();
      expect(chats[0].canFollowUp).toBe(false);
      expect(chats[0].turns).toHaveLength(3);
    });

    it('deletes the audio when the fields are wrong', async () => {
      const s = await student();
      await s
        .post('/interview-call/resume/reply')
        .field('question', 'Tell me about the chat app.')
        .attach('audio', webm(), { filename: 'r.webm', contentType: 'audio/webm' })
        .expect(400);
      expect(readdirSync(join(audioDir, 'follow-ups'))).toEqual([]);
    });

    it('gives practice feedback: delivery from rules, notes from the interviewer, no score', async () => {
      const s = await student();
      const delivery = {
        wordCount: 150,
        speakingTimeMs: 60_000,
        wordsPerMinute: 150,
        fillerCount: 2,
        longPauseCount: 0,
        hedges: ['i think', 'maybe'],
      };
      const res = await s
        .post('/interview-call/resume/feedback')
        .send({
          resumeText,
          items: [
            {
              turns: [
                { question: 'Tell me about the chat app.', reply: 'React and Node', delivery },
              ],
            },
            { turns: [{ question: 'How did you test the services?', reply: '' }] },
          ],
        })
        .expect(200);
      const body = ResumeFeedbackResponseSchema.parse(res.body);
      expect(body.delivery).toMatchObject({ wordsPerMinute: 150, pace: 'typical', fillerCount: 2 });
      expect(body.items).toEqual([
        { question: 'Tell me about the chat app.', strength: 'Clear.', improve: 'Add a number.' },
        {
          question: 'How did you test the services?',
          strength: 'Clear.',
          improve: 'Add a number.',
        },
      ]);
      expect(body.overall).toBe('Say the result first.');
      expect(JSON.stringify(body)).not.toMatch(/score|grade|\/10|%/i);
    });

    it('still gives the delivery part when the interviewer is busy', async () => {
      feedbackFails = true;
      const s = await student();
      const res = await s
        .post('/interview-call/resume/feedback')
        .send({ resumeText, items: [{ turns: [{ question: 'Q?', reply: 'an answer' }] }] })
        .expect(200);
      expect(res.body.items).toBeNull();
      expect(res.body.delivery.pace).toBe('none');
    });

    it('does not ask for written feedback when every question was skipped', async () => {
      const s = await student();
      await s
        .post('/interview-call/resume/feedback')
        .send({ resumeText, items: [{ turns: [{ question: 'Q?', reply: '' }] }] })
        .expect(200);
      expect(feedbackAsked).toEqual([]);
    });
  });
});
