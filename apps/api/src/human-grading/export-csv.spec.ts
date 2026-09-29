import { toCsv } from './export-csv.js';

describe('toCsv', () => {
  it('escapes commas, quotes and newlines', () => {
    expect(toCsv([{ a: 'x,y', b: 'say "hi"', c: 'l1\nl2', d: null }])).toBe(
      'a,b,c,d\n"x,y","say ""hi""","l1\nl2",\n',
    );
  });
  it('returns empty string for no rows', () => expect(toCsv([])).toBe(''));
});
