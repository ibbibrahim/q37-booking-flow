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

// The Creative shared drive. Every PC maps it under a different drive letter (Y:, Z:, …), so a
// pasted drive-letter path is rewritten to this network path, which opens on every PC.
const SHARE_ROOT = '\\\\172.20.120.51\\shares';
const CREATIVE_FOLDER = 'Creative-Department';

/**
 * Turns a pasted shared-folder location into a network path every PC can open:
 * strips surrounding quotes (Explorer's "Copy as path" adds them), and replaces a drive letter
 * (`Y:\…`) with `\\172.20.120.51\shares\Creative-Department\…` — without doubling
 * Creative-Department when the copied path already starts with it. Links, `\\server` paths and
 * anything else are returned trimmed but otherwise unchanged.
 */
export function toSharedNetworkPath(value: string): string {
  let v = value.trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).trim();
  if (!/^[a-z]:[\\/]/i.test(v)) return v;
  const rest = v.slice(3).replace(/\//g, '\\').replace(/^\\+/, '');
  const firstSegment = rest.split('\\')[0];
  if (firstSegment.toLowerCase() === CREATIVE_FOLDER.toLowerCase()) return `${SHARE_ROOT}\\${rest}`;
  return rest ? `${SHARE_ROOT}\\${CREATIVE_FOLDER}\\${rest}` : `${SHARE_ROOT}\\${CREATIVE_FOLDER}`;
}

/** True for a network path like `\\server\share\…`. */
export function isUncPath(value: string): boolean {
  return /^\\\\[^\\/]+[\\/][^\\/]+/.test(value.trim());
}
