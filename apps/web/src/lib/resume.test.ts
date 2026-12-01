import { describe, expect, it } from 'vitest';
import { readResume, RESUME_MAX_BYTES, ResumeReadError } from './resume.ts';

const text = (body: string, name = 'cv.txt', type = 'text/plain') =>
  new File([body], name, { type });

const RESUME = [
  'Sam Rivera',
  'sam.rivera@mun.ca | (709) 555-0199 | github.com/samrivera',
  'Projects: Campus bus tracker, a Kotlin Android app with a Spring Boot API and PostgreSQL.',
  'Experience: software intern, wrote Java microservices that read Kafka events.',
].join('\n');

describe('reading a resume in the browser', () => {
  it('returns the text with the name and contact details taken out', async () => {
    const out = await readResume(text(RESUME));
    expect(out.text).toContain('Campus bus tracker');
    expect(out.text).toContain('[name]');
    expect(out.text).not.toMatch(/Sam Rivera|sam\.rivera|555|github/);
  });

  it('keeps the first name apart, for the interviewer to greet the student on this device', async () => {
    expect((await readResume(text(RESUME))).firstName).toBe('Sam');
    const noName = RESUME.split('\n').slice(1).join('\n');
    expect((await readResume(text(noName))).firstName).toBeNull();
  });

  it('accepts a .txt or .md file even without a type', async () => {
    expect((await readResume(text(RESUME, 'cv.md', ''))).text).toContain('Kafka');
  });

  it('refuses other file types, huge files and files with too little text', async () => {
    await expect(readResume(text(RESUME, 'cv.docx', 'application/msword'))).rejects.toThrow(
      /PDF or a plain text/,
    );
    const big = new File([new Uint8Array(RESUME_MAX_BYTES + 1)], 'cv.pdf', {
      type: 'application/pdf',
    });
    await expect(readResume(big)).rejects.toThrow(/too big/);
    await expect(readResume(text('Sam Rivera'))).rejects.toThrow(/enough text/);
    await expect(readResume(text('hi'))).rejects.toBeInstanceOf(ResumeReadError);
  });
});
