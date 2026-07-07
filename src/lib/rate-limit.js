const requestCounts = new Map();

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 60;

export function rateLimit(ip) {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;

  if (!requestCounts.has(ip)) {
    requestCounts.set(ip, []);
  }

  const timestamps = requestCounts.get(ip).filter(t => t > windowStart);
  timestamps.push(now);
  requestCounts.set(ip, timestamps);

  if (timestamps.length > MAX_REQUESTS) {
    return { limited: true, retryAfter: Math.ceil((timestamps[0] + WINDOW_MS - now) / 1000) };
  }

  return { limited: false };
}

setInterval(() => {
  const cutoff = Date.now() - WINDOW_MS;
  for (const [ip, timestamps] of requestCounts.entries()) {
    const valid = timestamps.filter(t => t > cutoff);
    if (valid.length === 0) requestCounts.delete(ip);
    else requestCounts.set(ip, valid);
  }
}, 60000);
