import { Module } from '@nestjs/common';
import { AnswersModule } from './answers/answers.module.js';
import { HealthController } from './health/health.controller.js';
import { HumanGradingModule } from './human-grading/human-grading.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QuestionsModule } from './questions/questions.module.js';
import { SessionsModule } from './sessions/sessions.module.js';

@Module({
  imports: [PrismaModule, QuestionsModule, SessionsModule, AnswersModule, HumanGradingModule],
  controllers: [HealthController],
})
export class AppModule {}
