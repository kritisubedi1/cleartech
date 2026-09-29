import { Module } from '@nestjs/common';
import { env } from '../config/env.js';
import { AssemblyAiProvider } from './assemblyai.provider.js';
import { FakeTranscriptionProvider } from './fake.provider.js';
import { TranscriptionService } from './transcription.service.js';
import { TRANSCRIPTION_PROVIDER } from './transcription.types.js';

@Module({
  providers: [
    TranscriptionService,
    {
      provide: TRANSCRIPTION_PROVIDER,
      useFactory: () => (env().USE_FAKE_PROVIDERS ? new FakeTranscriptionProvider() : new AssemblyAiProvider()),
    },
  ],
  exports: [TranscriptionService],
})
export class TranscriptionModule {}
