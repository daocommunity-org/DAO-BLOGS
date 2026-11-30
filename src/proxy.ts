import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "./lib/content-security-policy";
import { rateLimit } from "./lib/ratelimit";

const ipPolicies: { path: RegExp; methods: readonly string[]; tier: "auth" | "publicRead" }[] = [
  { path: /^\/api\/auth\/.+$/, methods: ["GET", "HEAD", "POST"], tier: "auth" },
  { path: /^\/api\/blogs(?:\/[^/]+(?:\/comments)?)?\/?$/, methods: ["GET", "HEAD"], tier: "publicRead" },
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ipPolicy = ipPolicies.find(({ path, methods }) => methods.includes(request.method) && path.test(pathname));
  if (ipPolicy) return (await rateLimit(request, ipPolicy.tier)) ?? NextResponse.next();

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
