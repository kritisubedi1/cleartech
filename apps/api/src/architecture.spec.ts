/**
 * Architecture test: the core claim of the project is that the two scores are independent.
 * This test fails the build if anyone makes one pipeline import the other.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

function importsIn(dir: string): Array<{ file: string; spec: string }> {
  const out: Array<{ file: string; spec: string }> = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...importsIn(p));
    else if (p.endsWith('.ts'))
      for (const m of readFileSync(p, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g))
        out.push({ file: p, spec: m[1] });
  }
  return out;
}

describe('pipeline independence', () => {
  it('delivery/ never imports content-grading/', () => {
    const bad = importsIn(join(here, 'delivery')).filter((i) => i.spec.includes('content-grading'));
    expect(bad).toEqual([]);
  });

  it('content-grading/ never imports delivery/', () => {
    const bad = importsIn(join(here, 'content-grading')).filter((i) => /(^|\/)delivery(\/|$)/.test(i.spec));
    expect(bad).toEqual([]);
  });
});
