import { Module } from '@nestjs/common';
import { env } from '../config/env.js';
import { ClaudeGrader } from './claude.grader.js';
import { ContentGradingService } from './content-grading.service.js';
import { FakeGrader } from './fake.grader.js';
import { CONTENT_GRADER } from './grading.types.js';

@Module({
  providers: [
    ContentGradingService,
    {
      provide: CONTENT_GRADER,
      useFactory: () => (env().USE_FAKE_GRADING ? new FakeGrader() : new ClaudeGrader()),
    },
  ],
  exports: [ContentGradingService],
})
export class ContentGradingModule {}
