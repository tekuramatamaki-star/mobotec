/**
 * Simple in-memory sliding-window rate limiter (best-effort, per instance).
 *
 * On serverless each instance keeps its own counters, so the effective
 * ceiling is higher than the configured max — this is a spam/abuse brake,
 * not a hard quota. It still stops a single client hammering one instance
 * and costs nothing to run.
 */

const hits = new Map<string, number[]>();

function prune(key: string, windowMs: number, now: number): number[] {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length === 0) {
    hits.delete(key);
  } else {
    hits.set(key, recent);
  }
  return recent;
}

/** Occasionally drop expired buckets so the map cannot grow unbounded. */
function sweep(windowMs: number, now: number): void {
  if (hits.size < 10_000) return;
  for (const key of hits.keys()) {
    prune(key, windowMs, now);
  }
}

/** True when `key` already has `max` hits inside the window (no recording). */
export function rateLimitExceeded(
  key: string,
  max: number,
  windowMs: number,
): boolean {
  return prune(key, windowMs, Date.now()).length >= max;
}

/** Record one hit for `key`. */
export function recordRateLimitHit(key: string, windowMs: number): void {
  const now = Date.now();
  sweep(windowMs, now);
  const recent = prune(key, windowMs, now);
  recent.push(now);
  hits.set(key, recent);
}

/**
 * Check-and-record in one step: returns true (and records nothing) when the
 * caller is over the limit, otherwise records the hit and returns false.
 */
export function consumeRateLimit(
  key: string,
  max: number,
  windowMs: number,
): boolean {
  if (rateLimitExceeded(key, max, windowMs)) return true;
  recordRateLimitHit(key, windowMs);
  return false;
}
