import "server-only";

import { isIP } from "node:net";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { authRateLimits } from "./auth-rate-limits";

const tiers = [
  ...authRateLimits.map(({ tier, max, window }) => [tier, max, `${window} s`] as const),
  ["auth", 10, "10 m"],
  ["comment", 5, "1 m"],
  ["like", 10, "1 m"],
  ["engagement", 20, "1 m"],
  ["publicRead", 60, "1 m"],
] as const satisfies readonly (readonly [string, number, Duration])[];
type Tier = (typeof tiers)[number][0];

const timeoutMs = 1000;
let limiters: Map<Tier, Ratelimit> | undefined;
let loggedMissingConfig = false;
let lastFailureWarning = -Infinity;

function warnRedisFailure(reason: string) {
  const now = Date.now();
  if (now - lastFailureWarning < 60_000) return;
  lastFailureWarning = now;
  console.warn(`[rate-limit] ${reason}. Allowing requests without a Redis limit.`);
}

function getLimiter(tier: Tier) {
  if (limiters) return limiters.get(tier);

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    if (!loggedMissingConfig) {
      loggedMissingConfig = true;
      console.warn("[rate-limit] Upstash Redis credentials are missing. Allowing requests without a Redis limit.");
    }
    return;
  }

  const redis = new Redis({ url, token, retry: false, signal: () => AbortSignal.timeout(timeoutMs) });
  const entries = tiers.map(([key, limit, window]) => {
    return [key, new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, window),
      prefix: `dao-blogs:ratelimit:${key}`,
      timeout: timeoutMs,
      ephemeralCache: false,
    })] as const;
  });
  limiters = new Map(entries);
  return limiters.get(tier);
}

function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",").at(-1);
  const platformIp = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for") : null;
  for (const candidate of [platformIp, forwarded, headers.get("x-real-ip")]) {
    const address = candidate?.trim().toLowerCase();
    if (address && isIP(address)) return address;
  }
  return "unknown";
}

export async function rateLimit(request: Request, tier: Tier, { userId }: { userId?: string } = {}) {
  try {
    const limiter = getLimiter(tier);
    if (!limiter) return;

    const identifier = userId ? `user:${userId}` : `ip:${clientIp(request.headers)}`;
    const result = await limiter.limit(identifier);
    void result.pending.catch(() => warnRedisFailure("Upstash Redis background operation failed"));
    if (result.reason === "timeout") warnRedisFailure("Upstash Redis timed out");
    if (result.success) return;

    return Response.json({ success: false, error: "Too many requests. Try again shortly." }, {
      status: 429,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": String(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(Math.max(0, result.remaining)),
        "X-RateLimit-Reset": String(Math.ceil(result.reset / 1000)),
      },
    });
  } catch {
    warnRedisFailure("Upstash Redis is unavailable");
  }
}
