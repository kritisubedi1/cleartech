import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mapException } from '../common/all-exceptions.filter.js';
import { baseMimeType, checkAudioFile, looksLikeAudio, MIN_AUDIO_BYTES } from './audio-check.js';

const pad = (head: Buffer, size = MIN_AUDIO_BYTES + 10) =>
  Buffer.concat([head, Buffer.alloc(size - head.length)]);

describe('looksLikeAudio', () => {
  it.each([
    ['webm', Buffer.from([0x1a, 0x45, 0xdf, 0xa3])],
    ['ogg', Buffer.from('OggS')],
    ['wav', Buffer.from('RIFF\0\0\0\0WAVE')],
    ['m4a', Buffer.from('\0\0\0\x20ftypM4A ', 'latin1')],
    ['mp3 (ID3)', Buffer.from('ID3')],
    ['mp3 frame', Buffer.from([0xff, 0xfb, 0x90])],
  ])('accepts %s', (_name, head) => {
    expect(looksLikeAudio(head)).toBe(true);
  });

  it.each([
    ['text', Buffer.from('hello this is not audio')],
    ['pdf', Buffer.from('%PDF-1.7')],
    ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    ['zeros', Buffer.alloc(16)],
  ])('rejects %s', (_name, head) => {
    expect(looksLikeAudio(head)).toBe(false);
  });
});

describe('checkAudioFile', () => {
  async function file(content: Buffer) {
    const dir = await mkdtemp(join(tmpdir(), 'audio-'));
    const p = join(dir, 'a.bin');
    await writeFile(p, content);
    return p;
  }

  it('rejects an empty recording', async () => {
    const p = await file(Buffer.alloc(0));
    await expect(checkAudioFile(p, 0)).rejects.toSatisfy(
      (e) => mapException(e).code === 'AUDIO_EMPTY',
    );
  });

  it('rejects a broken file', async () => {
    const content = pad(Buffer.from('not really audio'));
    const p = await file(content);
    await expect(checkAudioFile(p, content.length)).rejects.toSatisfy(
      (e) => mapException(e).code === 'AUDIO_INVALID',
    );
  });

  it('accepts a real-looking webm', async () => {
    const content = pad(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    await expect(checkAudioFile(await file(content), content.length)).resolves.toBeUndefined();
  });
});

describe('baseMimeType', () => {
  it('drops codec details', () => {
    expect(baseMimeType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseMimeType('Audio/MP4')).toBe('audio/mp4');
  });
});
