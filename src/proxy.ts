import { NextResponse, type NextRequest } from "next/server";
import { authRateLimits } from "./lib/auth-rate-limits";
import { contentSecurityPolicy } from "./lib/content-security-policy";
import { rateLimit } from "./lib/ratelimit";

const authPrefix = "/api/auth";
const publicReadPath = /^\/api\/blogs(?:\/[^/]+(?:\/comments)?)?\/?$/;

function ipRateLimitTier(pathname: string, method: string) {
  const isRead = method === "GET" || method === "HEAD";
  if (pathname.startsWith(`${authPrefix}/`) && (isRead || method === "POST")) {
    const path = pathname.slice(authPrefix.length).replace(/\/$/, "");
    return authRateLimits.find((rule) => rule.path === path)?.tier ?? "auth";
  }
  if (isRead && publicReadPath.test(pathname)) return "publicRead";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const tier = ipRateLimitTier(pathname, request.method);
  if (tier) return (await rateLimit(request, tier)) ?? NextResponse.next();

  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/api/auth/:path+", "/api/blogs", "/api/blogs/:id", "/api/blogs/:id/comments"],
};
