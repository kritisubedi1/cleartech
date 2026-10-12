import { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ApiException } from './api-exception.js';

/** Validates request bodies against the SAME zod schemas the web app uses (@cleartech/shared). */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value);
    if (!r.success) {
      throw new ApiException(
        400,
        'VALIDATION_FAILED',
        'Some fields are missing or invalid',
        r.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
      );
    }
    return r.data;
  }
}
