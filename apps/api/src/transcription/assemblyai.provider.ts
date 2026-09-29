import { AssemblyAI } from 'assemblyai';
import { env } from '../config/env.js';
import type { TranscriptionProvider, TranscriptionResult } from './transcription.types.js';

export class AssemblyAiProvider implements TranscriptionProvider {
  private readonly client = new AssemblyAI({ apiKey: env().ASSEMBLYAI_API_KEY! });

  async transcribe({ filePath, keyTerms }: { filePath: string; keyTerms: string[] }): Promise<TranscriptionResult> {
    const t = await this.client.transcripts.transcribe({
      audio: filePath, // SDK uploads the local file for us
      language_code: 'en',
      disfluencies: true, // keep "um"/"uh" so the delivery pipeline can count them
      punctuate: true,
      format_text: false, // keep raw tokens; formatting can alter filler words
      // Risk mitigation: bias recognition toward this question's technical vocabulary.
      // Check AssemblyAI docs for your speech model: newer models use `keyterms_prompt`.
      word_boost: keyTerms.slice(0, 100),
      boost_param: 'high',
    });
    if (t.status === 'error') throw new Error(`AssemblyAI error: ${t.error}`);

    return {
      providerJobId: t.id,
      text: t.text ?? '',
      words: (t.words ?? []).map((w) => ({ text: w.text, start: w.start, end: w.end, confidence: w.confidence })),
      confidence: t.confidence ?? null,
      durationMs: t.audio_duration ? Math.round(t.audio_duration * 1000) : null,
    };
  }
}
