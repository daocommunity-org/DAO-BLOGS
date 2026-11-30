import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/content-security-policy";

const nextConfig: NextConfig = {
  async headers() {
    const privatePaths = [
      "/admin/:path*",
      "/api/admin/:path*",
      "/profile",
      "/sign-in/error",
      "/auth/callback",
    ];
    const publicDocumentPaths = ["/", "/blogs/:path*", "/profile", "/sign-in/:path*", "/auth/:path*"];

    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(process.env.BETTER_AUTH_URL?.startsWith("https://")
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
            : []),
        ],
      },
      ...privatePaths.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
      ...publicDocumentPaths.map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy() }],
      })),
    ];
  },
  images: {
    maximumRedirects: 0,
    remotePatterns: [
      { protocol: "https", hostname: "*.googleusercontent.com", port: "" },
      { protocol: "https", hostname: "res.cloudinary.com", port: "" },
    ],
  },
};

export default nextConfig;
