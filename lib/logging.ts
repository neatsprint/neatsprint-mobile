/**
 * Structured, allow-listed logging.
 *
 * Mobile logs and crash reports must never carry tokens, passwords, message bodies, item text or
 * email addresses (SECURITY.md §3.13, `MOBILE_GUIDE.md` §6). Call sites can therefore only emit
 * fields from a fixed list of non-identifying diagnostics; everything else is dropped before a
 * value reaches the console or a crash reporter.
 */
const ALLOWED_FIELDS = new Set([
  'status',
  'code',
  'path',
  'method',
  'duration_ms',
  'count',
  'screen',
  'reason',
  'bytes',
  'attempt',
]);

export type LogValue = string | number | boolean | null | undefined;

/** Keep only allow-listed, primitive diagnostic fields. */
export function redactFields(fields: Record<string, unknown>): Record<string, LogValue> {
  const safe: Record<string, LogValue> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!ALLOWED_FIELDS.has(key)) {
      continue;
    }
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      safe[key] = value;
    }
  }
  return safe;
}

export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  if (!__DEV__) {
    return;
  }
  const safe = redactFields(fields);
  console.info(`[neatsprint] ${event}`, safe);
}

export function logError(event: string, error: unknown, fields: Record<string, unknown> = {}): void {
  if (!__DEV__) {
    return;
  }
  const safe = redactFields(fields);
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'unknown';
  console.warn(`[neatsprint] ${event}`, { ...safe, code });
}
