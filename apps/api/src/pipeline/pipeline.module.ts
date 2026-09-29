import { Module } from '@nestjs/common';
import { ContentGradingModule } from '../content-grading/content-grading.module.js';
import { DeliveryModule } from '../delivery/delivery.module.js';
import { TranscriptionModule } from '../transcription/transcription.module.js';
import { PipelineService } from './pipeline.service.js';

@Module({
  imports: [TranscriptionModule, ContentGradingModule, DeliveryModule],
  providers: [PipelineService],
  exports: [PipelineService],
})
export class PipelineModule {}
