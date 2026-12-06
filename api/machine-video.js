// Resolves Life Fitness QR links (`https://lfconnect.com/q?t=s&m=<code>`) server-side,
// following the 301 -> prod-qmobileapp.lfconnect.com -> 307 -> YouTube redirect chain
// without browser CORS limits.

const CODE_RE = /^[A-Za-z0-9]{2,16}$/;
const ALLOWED_REDIRECT_HOSTS = new Set([
  'lfconnect.com',
  'www.lfconnect.com',
  'prod-qmobileapp.lfconnect.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

export function isValidCode(code) {
  return typeof code === 'string' && CODE_RE.test(code.trim());
}

export function lfconnectUrlFor(code) {
  return `https://lfconnect.com/q?t=s&m=${code.trim().toLowerCase()}`;
}

export function isYoutubeUrl(raw) {
  try {
    const u = new URL(raw);
    if (!['https:', 'http:'].includes(u.protocol)) return false;
    const host = u.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return false;
    if (host === 'youtu.be') return /^[\w-]{11}$/.test(u.pathname.replace(/^\/+/, '').split('/')[0] || '');
    if (u.pathname === '/watch') return /^[\w-]{11}$/.test(u.searchParams.get('v') || '');
    const parts = u.pathname.split('/').filter(Boolean);
    return ['embed', 'shorts', 'live'].includes(parts[0]) && /^[\w-]{11}$/.test(parts[1] || '');
  } catch {
    return false;
  }
}

/**
 * Follows up to `maxHops` redirects from `lfconnect.com/q?t=s&m=<code>` using `fetchImpl`.
 * Only follows redirects to known LFconnect / YouTube hosts. Returns `{ code, qrUrl, videoUrl }`.
 */
export async function resolveLfconnectVideo(code, { fetchImpl = globalThis.fetch, timeoutMs = 8000, maxHops = 5 } = {}) {
  if (!isValidCode(code)) return null;
  const norm = code.trim().toLowerCase();
  const qrUrl = lfconnectUrlFor(norm);
  if (typeof fetchImpl !== 'function') return { code: norm, qrUrl, videoUrl: null };

  let current = qrUrl;
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    for (let hop = 0; hop < maxHops; hop++) {
      const res = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        signal: ctl ? ctl.signal : undefined,
        headers: { 'User-Agent': 'openGym/1.4' },
      });
      const loc = res?.headers?.get ? res.headers.get('location') : res?.headers?.location;
      if (loc && res.status >= 300 && res.status < 400) {
        const nextUrl = new URL(loc, current);
        if (!['https:', 'http:'].includes(nextUrl.protocol) || !ALLOWED_REDIRECT_HOSTS.has(nextUrl.hostname.toLowerCase())) {
          return { code: norm, qrUrl, videoUrl: null };
        }
        const nextStr = nextUrl.toString();
        if (isYoutubeUrl(nextStr)) {
          return { code: norm, qrUrl, videoUrl: nextStr };
        }
        current = nextStr;
        continue;
      }
      if (res?.url && isYoutubeUrl(res.url)) {
        return { code: norm, qrUrl, videoUrl: res.url };
      }
      break;
    }
  } catch {
    // Offline or timeout — return qrUrl without a resolved videoUrl.
  } finally {
    if (timer) clearTimeout(timer);
  }
  return { code: norm, qrUrl, videoUrl: null };
}
