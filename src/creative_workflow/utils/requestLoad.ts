import { isAxiosError } from 'axios';
import { getApiErrorMessage } from '../../utils/apiError';

// Message for a failed request load. 404/403 get fixed wording (the API sends no useful body for
// them); anything else falls back to the server's message, then a generic one.
export function getRequestLoadErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 404) return 'Request not found';
    if (error.response?.status === 403) return "You don't have access to this request";
  }
  return getApiErrorMessage(error, 'Could not load this request');
}

// Don't retry a 4xx (not found / forbidden won't fix itself) — otherwise the spinner hangs
// through the whole backoff before the error state appears.
export function shouldRetryRequestLoad(failureCount: number, error: unknown): boolean {
  if (isAxiosError(error) && error.response && error.response.status < 500) return false;
  return failureCount < 3;
}
