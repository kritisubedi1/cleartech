import type { NextFunction, Request, Response } from 'express';
import { securityHeaders } from './security-headers.js';

describe('security headers', () => {
  it('sets the basic API headers and continues', () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;
    securityHeaders({} as Request, res, next);
    expect(headers).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    });
    expect(next).toHaveBeenCalledOnce();
  });
});
