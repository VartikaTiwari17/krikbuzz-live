const hits = new Map();

// Sliding window: har user ke last 10 second ke messages ginte hain
export function allow(key, limit = 5, windowMs = 10_000) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { ok: true };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, times] of hits) {
    if (times.every(t => now - t > 10_000)) hits.delete(key);
  }
}, 60_000).unref();