import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPersonalData } from './research-export.js';

describe('findPersonalData', () => {
  it('passes a normal export', () => {
    const csv = 'answer_id,participant,missed_terms\na1,P07,hash map; O(n log n)\n';
    expect(findPersonalData(csv)).toEqual([]);
  });

  it('finds emails', () => {
    expect(findPersonalData('answer_id,participant\na1,student@mun.ca\n')).toEqual([
      'row 1 looks like it has an email',
    ]);
  });

  it('finds audio file names', () => {
    expect(findPersonalData('answer_id,file\na1,abc123.webm\n')).toEqual([
      'row 1 looks like it has an audio file name',
    ]);
  });

  it('does not allow name, transcript or notes columns', () => {
    expect(findPersonalData('name,transcript,notes\n')).toHaveLength(3);
  });
});

describe('research export code', () => {
  it('never selects transcripts, notes, comments or audio paths', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const code = readFileSync(join(here, 'research-export.ts'), 'utf8');
    const query = code.slice(
      code.indexOf('const answerInclude'),
      code.indexOf('function completeAnswers'),
    );
    expect(query).not.toMatch(/transcript|notes|comment|audioPath|email/i);
  });
});
