import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { ConsoleController } from './console.controller.js';
import { GraderController } from './grader.controller.js';
import { GraderGuard } from './grader.guard.js';
import { HumanGradingService } from './human-grading.service.js';
import { ResultsController } from './results.controller.js';
import { ResultsGuard } from './results.guard.js';

@Module({
  controllers: [AdminController, ConsoleController, GraderController, ResultsController],
  providers: [HumanGradingService, GraderGuard, ResultsGuard],
})
export class HumanGradingModule {}
