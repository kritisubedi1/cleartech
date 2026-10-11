import { open, unlink } from 'node:fs/promises';
import { ApiException } from '../common/api-exception.js';

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
// smaller than this = empty or cut off
export const MIN_AUDIO_BYTES = 1024;

// what MediaRecorder gives us (Chrome/Firefox webm or ogg, Safari mp4) + the usual audio formats
export const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'video/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
]);

// "audio/webm;codecs=opus" -> "audio/webm"
export function baseMimeType(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

// check the first few bytes, the content-type from the browser can say anything
export function looksLikeAudio(head: Buffer): boolean {
  const ascii = (start: number, text: string) =>
    head.toString('latin1', start, start + text.length) === text;
  if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return true; // webm / matroska
  if (ascii(0, 'OggS')) return true;
  if (ascii(0, 'RIFF') && ascii(8, 'WAVE')) return true;
  if (ascii(4, 'ftyp')) return true; // mp4 / m4a
  if (ascii(0, 'ID3')) return true; // mp3 with tags
  if (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return true; // mp3 / aac frame
  return false;
}

export async function checkAudioFile(path: string, size: number): Promise<void> {
  if (size < MIN_AUDIO_BYTES)
    throw new ApiException(
      400,
      'AUDIO_EMPTY',
      'The recording is empty. Please record your answer again.',
    );

  const fh = await open(path, 'r');
  try {
    const head = Buffer.alloc(16);
    const { bytesRead } = await fh.read(head, 0, 16, 0);
    if (!looksLikeAudio(head.subarray(0, bytesRead)))
      throw new ApiException(
        400,
        'AUDIO_INVALID',
        'The recording looks damaged. Please record your answer again.',
      );
  } finally {
    await fh.close();
  }
}

export async function removeFile(path: string | undefined): Promise<void> {
  if (path) await unlink(path).catch(() => undefined);
}
