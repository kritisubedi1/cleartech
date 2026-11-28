import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { AuthModule } from './auth/auth.module.js';
import { ParticipantsModule } from './participants/participants.module.js';
import { AnswersModule } from './answers/answers.module.js';
import { HealthController } from './health/health.controller.js';
import { HumanGradingModule } from './human-grading/human-grading.module.js';
import { InterviewCallModule } from './interview-call/interview-call.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QuestionsModule } from './questions/questions.module.js';
import { SessionsModule } from './sessions/sessions.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ParticipantsModule,
    QuestionsModule,
    SessionsModule,
    AnswersModule,
    HumanGradingModule,
    InterviewCallModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: AllExceptionsFilter }],
})
export class AppModule {}
