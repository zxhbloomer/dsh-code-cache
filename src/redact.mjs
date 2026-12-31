/**
 * Secret scrubbing and structured payload redaction for snippets and logs.
 * Prevents credentials, bearer tokens, private keys, and env secrets from
 * leaking into tool outputs or NDJSON diagnostic logs.
 * @module dsh-code-cache/redact
 */

const PATTERNS = [
  {
    name: 'bearer_jwt_token',
    regex: /Bearer\s+[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+\.?[A-Za-z0-9\-_=]*/g,
    replace: 'Bearer [REDACTED_TOKEN]',
  },
  {
    name: 'secret_key_assignment',
    regex: /(api[_-]?key|secret|password|passwd|token|auth[_-]?token|access[_-]?key|private[_-]?key)\s*[:=]\s*["']([^"']{8,})["']/gi,
    replace: '$1: "[REDACTED_SECRET]"',
  },
  {
    name: 'prefixed_api_token',
    regex: /\b(ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|ghu_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    replace: '[REDACTED_KEY]',
  },
  {
    name: 'pem_private_key',
    regex: /-----BEGIN [A-Z\s]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z\s]+ PRIVATE KEY-----/g,
    replace: '[REDACTED_PRIVATE_KEY]',
  },
  {
    name: 'env_assignment',
    regex: /\b([A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|ACCESS_KEY)[A-Z0-9_]*)\s*=\s*["']?([^\s"']{8,})["']?/g,
    replace: '$1=[REDACTED_ENV]',
  },
  {
    name: 'url_basic_auth',
    regex: /(https?:\/\/)([^:@\s/]+):([^@\s/]+)@/gi,
    replace: '$1[REDACTED_USER]:[REDACTED_PASS]@',
  },
]

const SENSITIVE_KEY_NAME = /(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|authorization)/i

/**
 * Scrub secrets from a text value.
 *
 * @param {unknown} content - Input text to scan.
 * @returns {{ clean: boolean, scrubbed: string, redactionsCount: number, detectedPatterns: string[] }} Scrub report.
 */
export function scrub(content) {
  if (typeof content !== 'string') {
    return { clean: true, scrubbed: '', redactionsCount: 0, detectedPatterns: [] }
  }

  let scrubbed = content
  let redactionsCount = 0
  const detectedPatterns = []

  for (const pattern of PATTERNS) {
    pattern.regex.lastIndex = 0
    if (pattern.regex.test(scrubbed)) {
      detectedPatterns.push(pattern.name)
      pattern.regex.lastIndex = 0
      const before = scrubbed
      scrubbed = scrubbed.replace(pattern.regex, pattern.replace)
      if (scrubbed !== before) redactionsCount += 1
    }
  }

  return {
    clean: redactionsCount === 0,
    scrubbed,
    redactionsCount,
    detectedPatterns,
  }
}

/**
 * Return only the redacted string.
 *
 * @param {unknown} content - Input text to redact.
 * @returns {string} Redacted string.
 */
export function redact(content) {
  return scrub(content).scrubbed
}

/**
 * Truncate a single text field after redacting secrets.
 *
 * @param {unknown} value - Input text value.
 * @param {number} [maxChars=512] - Maximum length to keep.
 * @returns {string} Redacted and bounded string.
 */
export function redactBounded(value, maxChars = 512) {
  const clean = redact(String(value ?? ''))
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, Math.max(0, maxChars - 1))}…`
}

/**
 * Recursively redact sensitive keys and secret patterns in a JSON-like value.
 * Protects log details and event payloads against accidental secret leakage.
 *
 * @param {unknown} value - Any nested object, array, or primitive.
 * @param {number} [maxChars=512] - Per-string length limit.
 * @param {number} [depth=0] - Current recursion depth.
 * @returns {unknown} Redacted deep copy.
 */
export function redactObject(value, maxChars = 512, depth = 0) {
  if (depth > 6) return '[TRUNCATED_DEPTH]'
  if (typeof value === 'string') return redactBounded(value, maxChars)
  if (value === null || value === undefined || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactObject(item, maxChars, depth + 1))
  }
  const out = {}
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEY_NAME.test(key)) {
      out[key] = '[REDACTED_FIELD]'
    } else {
      out[key] = redactObject(item, maxChars, depth + 1)
    }
  }
  return out
}
