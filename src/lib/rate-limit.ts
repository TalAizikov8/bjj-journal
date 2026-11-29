const buckets = new Map<string, { count: number; started: number }>();

export function allowAttempt(key: string, limit = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now - current.started > windowMs) {
    buckets.set(key, { count: 1, started: now });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}
