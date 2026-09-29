import { Module } from '@nestjs/common';
import { PipelineModule } from '../pipeline/pipeline.module.js';
import { AnswersController } from './answers.controller.js';

@Module({ imports: [PipelineModule], controllers: [AnswersController] })
export class AnswersModule {}
