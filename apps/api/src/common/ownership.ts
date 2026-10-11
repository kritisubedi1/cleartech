import { ApiException } from './api-exception.js';

// students can only touch their own sessions, answers and reports
export function assertOwner(ownerUserId: string, currentUserId: string): void {
  if (ownerUserId !== currentUserId)
    throw new ApiException(403, 'FORBIDDEN', "You don't have access to this.");
}
