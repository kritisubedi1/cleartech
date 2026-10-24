import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { GraderController } from './grader.controller.js';
import { GraderGuard } from './grader.guard.js';
import { HumanGradingService } from './human-grading.service.js';

@Module({
  controllers: [AdminController, GraderController],
  providers: [HumanGradingService, GraderGuard],
})
export class HumanGradingModule {}
