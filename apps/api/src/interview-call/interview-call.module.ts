import { Module } from '@nestjs/common';
import { env } from '../config/env.js';
import { TranscriptionModule } from '../transcription/transcription.module.js';
import { ClaudeCoach } from './claude.coach.js';
import { FakeCoach } from './fake.coach.js';
import { FOLLOW_UP_COACH } from './follow-up.types.js';
import { InterviewCallController, InterviewCallEnabledGuard } from './interview-call.controller.js';
import { ResumeController } from './resume.controller.js';

@Module({
  imports: [TranscriptionModule],
  controllers: [InterviewCallController, ResumeController],
  providers: [
    InterviewCallEnabledGuard,
    {
      provide: FOLLOW_UP_COACH,
      useFactory: () => (env().USE_FAKE_GRADING ? new FakeCoach() : new ClaudeCoach()),
    },
  ],
})
export class InterviewCallModule {}
