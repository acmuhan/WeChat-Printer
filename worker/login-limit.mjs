export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

export function clientIp(request) {
  const forwarded = String(request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || '')
    .split(',')[0]
    .trim();
  return forwarded || 'unknown';
}

export function pruneLoginRecord(record, now = Date.now()) {
  const failures = (record?.failures || []).filter((stamp) => now - stamp < LOGIN_WINDOW_MS);
  const lockedUntil = Number(record?.lockedUntil) || 0;
  return { failures, lockedUntil: lockedUntil > now ? lockedUntil : 0 };
}

export function loginAllowed(record, now = Date.now()) {
  const next = pruneLoginRecord(record, now);
  if (next.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((next.lockedUntil - now) / 1000)), record: next };
  }
  return { allowed: true, retryAfterSeconds: 0, record: next };
}

export function recordLoginFailure(record, now = Date.now()) {
  const current = pruneLoginRecord(record, now);
  const failures = [...current.failures, now];
  const lockedUntil = failures.length >= LOGIN_MAX_FAILURES ? now + LOGIN_LOCK_MS : 0;
  return { failures, lockedUntil };
}
