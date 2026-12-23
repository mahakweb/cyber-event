const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;

/**
 * Returns a sanitized image URL safe for <img src>.
 * Allows https:, http:, safe root-relative paths (/...), and raster base64 data URLs.
 * Blocks javascript:, vbscript:, html, and SVG data URLs to prevent script execution.
 */
export function safeImageUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Returns a sanitized external URL safe for <a href>.
 * Allows only http: and https: schemes.
 */
export function safeExternalUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}
