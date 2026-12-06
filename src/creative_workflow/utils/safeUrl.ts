/**
 * True only for http(s) URLs. Anything else (javascript:, data:, a \\server\share path, plain text)
 * must not be rendered as a clickable href. Pass `base` to also accept relative URLs, which are
 * resolved against it (used for uploaded-file URLs that the API may return as relative paths).
 */
export function isSafeHttpUrl(value: string, base?: string): boolean {
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Same check for uploaded-file / attachment URLs, which may be same-origin relative paths. */
export function isSafeFileUrl(value: string): boolean {
  return isSafeHttpUrl(value, window.location.origin);
}
