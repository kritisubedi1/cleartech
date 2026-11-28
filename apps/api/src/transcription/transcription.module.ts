import { Module } from '@nestjs/common';
import { env } from '../config/env.js';
import { AssemblyAiProvider } from './assemblyai.provider.js';
import { FakeTranscriptionProvider } from './fake.provider.js';
import { TranscriptionService } from './transcription.service.js';
import { TRANSCRIPTION_PROVIDER } from './transcription.types.js';
import { AudioRetentionService } from './audio-retention.service.js';
import { ProviderCleanupService } from './provider-cleanup.service.js';

@Module({
  providers: [
    AudioRetentionService,
    ProviderCleanupService,
    TranscriptionService,
    {
      provide: TRANSCRIPTION_PROVIDER,
      useFactory: () =>
        env().USE_FAKE_TRANSCRIPTION ? new FakeTranscriptionProvider() : new AssemblyAiProvider(),
    },
  ],
  // the provider is also used by the interview call, which transcribes follow-up replies without saving them
  exports: [TranscriptionService, AudioRetentionService, TRANSCRIPTION_PROVIDER],
})
export class TranscriptionModule {}
