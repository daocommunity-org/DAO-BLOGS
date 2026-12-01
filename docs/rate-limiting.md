# API rate limiting

DAO Blogs limits how often a client can call certain APIs. A quota applies to requests, so an attempt can count even when validation fails or a write makes no change. The application uses Upstash Redis for public and user-facing quotas and MongoDB for selected write quotas.

## Upstash quotas

| Tier | Requests in scope | Quota | Who shares it | Why |
| --- | --- | --- | --- | --- |
| `authSession` | `GET`, `HEAD`, and `POST /api/auth/get-session` | 300 per minute | One IP | Give routine session checks their own allowance |
| `authSignIn` | `GET`, `HEAD`, and `POST /api/auth/sign-in/social` | 120 per minute | One IP | Allow sign-in bursts on shared networks while limiting repeated attempts |
| `authCallback` | `GET`, `HEAD`, and `POST /api/auth/callback/google` | 240 per minute | One IP | Give in-progress Google sign-ins a separate allowance to finish |
| `auth` | `GET`, `HEAD`, and `POST` on other `/api/auth/*` paths | 10 per 10 minutes | One IP across the remaining auth paths and covered methods | Limit repeated calls to other auth operations |
| `publicRead` | `GET` and `HEAD` on `/api/blogs`, `/api/blogs/[id]`, and `/api/blogs/[id]/comments` | 60 per minute | One IP across all three endpoints and search terms | Limit scraping and repeated search queries |
| `comment` | `POST /api/blogs/[id]/comments` | 5 per minute | One signed-in user, or one IP for signed-out attempts, across all articles | Limit comment spam |
| `like` | `POST /api/blogs/[id]/like` | 10 per minute | One signed-in user, or one IP for signed-out attempts, across all articles | Limit repeated like and unlike writes |
| `engagement` | `GET` and automatic `HEAD` on `/api/blogs/[id]/engagement` | 20 per minute | One signed-in user, or one IP for signed-out reads, across all articles | Limit repeated reads of reaction and comment counts |

For example, 30 list requests, 20 article requests, and 10 comment-list requests from the same IP use the same 60-request allowance. The engagement endpoint returns counts and viewer state. Page views are outside this policy. `OPTIONS` requests pass through the IP rules without consuming quota.

## Where a request is checked

1. **IP-only rules run in Proxy.** The static Next.js matcher selects the auth and public read paths. The policy table checks the method before calling Redis. Some blog paths also have admin write handlers, so a public-read limit applies only to `GET` and `HEAD` on those paths. The existing admin Proxy branch supplies the Content Security Policy and nonce. [Proxy policy table](../src/proxy.ts)
2. **Rules that use identity run in the route handler.** Comments, likes, and engagement use the verified Better Auth user ID when a session exists. Comments and likes check the request origin first for signed-in callers, then check quota before parsing the body or writing to MongoDB. Signed-out attempts use an IP quota and still require sign-in to post or like. [Session verification](../src/features/auth/admin-access.ts)
3. **The protected operation checks permissions.** Admin pages and APIs verify the session and admin allowlist. Article operations also check the relevant ownership or collaboration rules. Rate limiting and authorization are independent. [Admin article handler](../src/app/api/admin/blogs/%5Bid%5D/route.ts)

Each Upstash tier has its own Redis namespace. A user who changes IPs keeps the same user quota. For IP-based rules, the helper checks `x-vercel-forwarded-for` on Vercel first, then the last address in `x-forwarded-for`, then `x-real-ip`. Valid IPv4 and IPv6 addresses are accepted. Requests with no valid address share an `unknown` bucket within that tier. [Upstash helper](../src/lib/ratelimit.ts)

## Windows and responses

Upstash uses a sliding window that combines the current bucket with a declining share of the previous bucket. Traffic just before a boundary continues to count after the boundary. Redis shares each tier's counters across app instances. [Upstash sliding window algorithm](https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms#sliding-window)

A limit rejection returns HTTP `429 Too Many Requests` with `Cache-Control: private, no-store` and the following headers.

| Header | Meaning |
| --- | --- |
| `Retry-After` | Seconds to wait before trying again, rounded up to at least one second |
| `X-RateLimit-Limit` | Configured quota for the applicable tier |
| `X-RateLimit-Remaining` | Remaining allowance reported by Upstash, with a minimum of zero |
| `X-RateLimit-Reset` | Next window boundary as a Unix timestamp in seconds |

Clients should wait for `Retry-After` and back off again if they receive another `429`. A previous bucket can still contribute usage after the reported boundary.

The Like and Post comment controls show an inline message on `429` and pause the affected button for the time in `Retry-After`. The UI restores the reaction count or comment draft and lets the reader retry manually when the button is available.

Proxy is the quota authority for session checks, social sign-in, and Google callbacks. Better Auth skips its own limiter on these three paths and still verifies sessions and OAuth state. Other auth paths use Better Auth's production defaults in addition to the remaining-auth Redis bucket. A Better Auth quota rejection uses `X-Retry-After`. [Shared auth quotas](../src/lib/auth-rate-limits.ts) · [Better Auth configuration](../src/lib/auth.ts)

## MongoDB write quotas

These quotas use independent, fixed one-minute buckets keyed by action and signed-in user ID. The `appRateLimits` collection increments the bucket atomically and uses a TTL index to remove expired records. Aliases call the same handlers and share the same buckets. Each quota rejection returns `429` with `Retry-After`. A MongoDB error aborts the operation and goes through the API error handler. [MongoDB limiter](../src/lib/http/api.ts)

| Operation | Endpoint | Requests per minute per user |
| --- | --- | ---: |
| Create article | `POST /api/admin/blogs` or `POST /api/blogs` | 20 |
| Update article | `PUT` or `PATCH /api/admin/blogs/[id]` or `/api/blogs/[id]` | 60 |
| Delete article | `DELETE /api/admin/blogs/[id]` or `/api/blogs/[id]` | 20 |
| Upload image | `POST /api/admin/upload` or `POST /api/upload` | 10 |
| Delete comment | `DELETE /api/blogs/[id]/comments/[commentId]` | 30 |

## Configuration and troubleshooting

- Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in the server environment. Local development can use `.env`. Use separate Redis databases for environments that need independent quotas. Keep the token server-side. [.env.template](../.env.template)
- The Upstash check has a one-second timeout and Redis client retries are disabled. Missing credentials, Redis errors, and timeouts let the application continue through the usual auth and validation checks. Look for `[rate-limit]` warnings in server logs to identify when Redis enforcement is bypassed.
- For self-hosting, route traffic through a trusted reverse proxy that overwrites the forwarded IP headers with the verified client address. If many clients unexpectedly share a quota, verify what the deployment forwards and whether requests are falling into the shared `unknown` bucket.
- A request rejected by the app's Upstash limiter has all four rate headers listed above. A MongoDB quota rejection has `Retry-After`, and a Better Auth quota rejection has `X-Retry-After`. Use those differences to identify which limiter handled a request.

## Changing or verifying a quota

Change the three dedicated auth quotas in the [shared auth quota definitions](../src/lib/auth-rate-limits.ts) and other Redis quotas in the [Upstash tier definitions](../src/lib/ratelimit.ts). For a new IP-only endpoint, check both the static matcher and the path and method policy in [Proxy](../src/proxy.ts). For a user quota, use the shared helper after resolving the session. Put each Redis tier check in one place so a request consumes its quota once.

Use a test deployment or disposable Redis database to verify the change. Check the last allowed request and the first `429`, then confirm that a different verified identity has its own quota. For shared tiers, alternate endpoints during the check. Repeat with Redis unavailable and verify that the underlying auth and permission checks still apply. After changing Proxy paths, also verify that authorized admin write aliases work from an IP whose public-read quota is exhausted.
