/**
 * Safe server-side HTTP client with strict upstream host allowlisting,
 * bounded timeouts, bounded retries (honouring Retry-After), and HTML/URL sanitisation.
 */

export const ALLOWED_UPSTREAM_HOSTS = new Set([
  'www.gardensbythebay.com.sg',
  'artshouselimited.sg',
  'www.artshousegroup.sg',
  'artshousegroup.sg',
  'singaporeccc.org.sg',
  'www.singaporeartmuseum.sg',
  'www.wildrice.com.sg',
]);

const PRIVATE_IP_RE = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1|fc00:|fe80:)/i;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap
const DEFAULT_TIMEOUT_MS = 6500;
const USER_AGENT = 'SingaporeWeekend/1.0 (+https://singapore-weekend.app; public-calendar-aggregator)';

export class UpstreamFetchError extends Error {
  constructor(message, { code = 'UPSTREAM_ERROR', statusCode = null, retryable = false } = {}) {
    super(message);
    this.name = 'UpstreamFetchError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

/**
 * Validate that a URL is strictly https:// and targets an allowlisted upstream host.
 */
export function assertAllowedUpstreamUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new UpstreamFetchError('Invalid upstream URL', { code: 'INVALID_URL' });
  }
  if (parsed.protocol !== 'https:') {
    throw new UpstreamFetchError('Only HTTPS upstream URLs are permitted', { code: 'DISALLOWED_SCHEME' });
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || PRIVATE_IP_RE.test(host) || !ALLOWED_UPSTREAM_HOSTS.has(host)) {
    throw new UpstreamFetchError(`Upstream host not allowlisted: ${host}`, { code: 'HOST_NOT_ALLOWED' });
  }
  return parsed;
}

function parseRetryAfterMs(headerValue) {
  if (!headerValue) return 0;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 2000);
  }
  const targetMs = Date.parse(headerValue);
  if (!Number.isNaN(targetMs)) {
    return Math.min(Math.max(0, targetMs - Date.now()), 2000);
  }
  return 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Perform a guarded upstream HTTP request with timeout, bounded retry, and size checks.
 */
export async function safeFetch(rawUrl, options = {}) {
  const parsed = assertAllowedUpstreamUrl(rawUrl);
  const {
    method = 'GET',
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = 1,
    expectJson = false,
  } = options;

  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(parsed.toString(), {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: expectJson
            ? 'application/json, text/plain;q=0.5'
            : 'text/html, application/xhtml+xml, application/json;q=0.8',
          ...headers,
        },
      });
      clearTimeout(timer);

      // Re-verify final redirected host is still allowlisted
      if (response.url) {
        try {
          assertAllowedUpstreamUrl(response.url);
        } catch {
          throw new UpstreamFetchError('Redirected to disallowed upstream host', {
            code: 'DISALLOWED_REDIRECT',
            statusCode: response.status,
          });
        }
      }

      if (response.status === 429 || response.status === 503) {
        const retryMs = parseRetryAfterMs(response.headers.get('retry-after')) || 600;
        if (attempt < maxRetries) {
          await sleep(retryMs);
          continue;
        }
        throw new UpstreamFetchError(
          response.status === 429 ? 'Upstream rate limit reached' : 'Upstream service unavailable',
          {
            code: response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_UNAVAILABLE',
            statusCode: response.status,
            retryable: true,
          }
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new UpstreamFetchError('Upstream authentication or access denied', {
          code: 'AUTH_OR_ACCESS_DENIED',
          statusCode: response.status,
        });
      }

      if (!response.ok) {
        throw new UpstreamFetchError(`Upstream returned HTTP ${response.status}`, {
          code: 'HTTP_ERROR',
          statusCode: response.status,
        });
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (method === 'HEAD') {
        return { status: response.status, contentType, text: '', json: null };
      }

      const text = await response.text();
      if (!text || text.trim().length === 0) {
        throw new UpstreamFetchError('Upstream returned an empty response body', {
          code: 'EMPTY_BODY',
          statusCode: response.status,
        });
      }
      if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
        throw new UpstreamFetchError('Upstream response exceeded size limit', {
          code: 'BODY_TOO_LARGE',
          statusCode: response.status,
        });
      }

      if (expectJson) {
        if (!contentType.includes('json') && !text.trim().startsWith('{') && !text.trim().startsWith('[')) {
          throw new UpstreamFetchError('Upstream returned non-JSON content', {
            code: 'UNEXPECTED_CONTENT_TYPE',
            statusCode: response.status,
          });
        }
        try {
          const json = JSON.parse(text);
          return { status: response.status, contentType, text, json };
        } catch {
          throw new UpstreamFetchError('Upstream returned malformed JSON', {
            code: 'MALFORMED_JSON',
            statusCode: response.status,
          });
        }
      }

      return { status: response.status, contentType, text, json: null };
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof UpstreamFetchError) {
        lastError = err;
        if (!err.retryable || attempt >= maxRetries) throw err;
      } else if (err?.name === 'AbortError') {
        lastError = new UpstreamFetchError(`Upstream request timed out after ${timeoutMs}ms`, {
          code: 'TIMEOUT',
          retryable: true,
        });
        if (attempt >= maxRetries) throw lastError;
      } else {
        lastError = new UpstreamFetchError('Unable to reach upstream source', {
          code: 'NETWORK_ERROR',
          retryable: true,
        });
        if (attempt >= maxRetries) throw lastError;
      }
    }
  }

  throw lastError || new UpstreamFetchError('Upstream request failed', { code: 'UPSTREAM_ERROR' });
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
};

export function decodeHtmlEntities(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

/**
 * Strip HTML tags and normalise whitespace into safe plain text.
 */
export function sanitiseText(raw, maxLength = 500) {
  if (!raw || typeof raw !== 'string') return '';
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const stripped = withoutScripts.replace(/<[^>]+>/g, ' ');
  const decoded = decodeHtmlEntities(stripped)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (decoded.length <= maxLength) return decoded;
  return `${decoded.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Validate external display URLs (bookingUrl, sourceUrl, imageUrl) to allow only http/https.
 */
export function sanitiseExternalUrl(raw, baseUrl = null) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Run async tasks with bounded concurrency.
 */
export async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}
