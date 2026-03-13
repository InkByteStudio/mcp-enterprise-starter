import { rateLimitError } from "../utils/errors.js";

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

const buckets = new Map<string, TokenBucket>();

function getRpm(): number {
  return parseInt(process.env.RATE_LIMIT_RPM || "60", 10);
}

export function checkRateLimit(apiKey: string): void {
  const rpm = getRpm();
  const now = Date.now();

  let bucket = buckets.get(apiKey);
  if (!bucket) {
    bucket = { tokens: rpm, lastRefill: now };
    buckets.set(apiKey, bucket);
  }

  const elapsed = (now - bucket.lastRefill) / 1000;
  const refill = (elapsed / 60) * rpm;
  bucket.tokens = Math.min(rpm, bucket.tokens + refill);
  bucket.lastRefill = now;

  if (bucket.tokens < 1) {
    const retryAfter = Math.ceil((1 - bucket.tokens) * (60 / rpm));
    throw rateLimitError(retryAfter);
  }

  bucket.tokens -= 1;
}

export function resetRateLimits(): void {
  buckets.clear();
}
