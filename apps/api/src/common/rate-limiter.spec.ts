import { RateLimiter } from './rate-limiter.js';

describe('RateLimiter', () => {
  it('allows up to the limit, then blocks until the window passes', () => {
    let t = 0;
    const rl = new RateLimiter(2, 1000, () => t);
    expect(rl.allow('ip')).toBe(true);
    expect(rl.allow('ip')).toBe(true);
    expect(rl.allow('ip')).toBe(false);
    expect(rl.allow('other-ip')).toBe(true);
    t = 1000;
    expect(rl.allow('ip')).toBe(true);
  });
});
