import { describe, expect, it } from 'vitest';
import { latestAnswerPerQuestion, mmss, stageIndex, timeCue } from './answer-progress.ts';

describe('stageIndex', () => {
  it('maps each status to one of the four steps', () => {
    expect(stageIndex('UPLOADING')).toBe(0);
    expect(stageIndex('UPLOADED')).toBe(1);
    expect(stageIndex('TRANSCRIBING')).toBe(1);
    expect(stageIndex('TRANSCRIBED')).toBe(2);
    expect(stageIndex('SCORING')).toBe(2);
    expect(stageIndex('COMPLETE')).toBe(3);
  });

  it('shows no step for failed or not-started answers', () => {
    expect(stageIndex('FAILED')).toBe(-1);
    expect(stageIndex(null)).toBe(-1);
  });
});

describe('timer helpers', () => {
  it('formats minutes and seconds, never negative', () => {
    expect(mmss(185)).toBe('3:05');
    expect(mmss(0)).toBe('0:00');
    expect(mmss(-3)).toBe('0:00');
  });

  it('only speaks at a few moments', () => {
    expect(timeCue(30)).toBe('30 seconds left');
    expect(timeCue(29)).toBe('');
  });
});

describe('latestAnswerPerQuestion', () => {
  it('keeps the newest attempt for each question', () => {
    const latest = latestAnswerPerQuestion([
      { questionId: 'q1', createdAt: '2026-10-21T10:00:00Z', answerId: 'old' },
      { questionId: 'q1', createdAt: '2026-10-21T10:05:00Z', answerId: 'new' },
      { questionId: 'q2', createdAt: '2026-10-21T10:01:00Z', answerId: 'only' },
    ]);
    expect(latest.get('q1')?.answerId).toBe('new');
    expect(latest.get('q2')?.answerId).toBe('only');
  });
});
