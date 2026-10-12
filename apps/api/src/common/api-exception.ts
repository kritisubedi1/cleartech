import { HttpException } from '@nestjs/common';
import type { ErrorCode, ErrorDetail } from '@cleartech/shared';

// Use when the web app needs a specific error code. Normal Nest exceptions still work.
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super({ code, message, details }, status);
  }
}
