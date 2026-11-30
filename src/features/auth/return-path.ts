const localOrigin = "https://app.invalid";

export function getReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 2048 ||
      /[\\\u0000-\u0020]/.test(value)) return "/";

  const url = URL.parse(value, localOrigin);
  if (!url || url.origin !== localOrigin || url.pathname.startsWith("//")) return "/";
  const path = url.pathname.replace(/\/$/, "");
  if (["/api", "/sign-in", "/auth/callback"].some((prefix) => path === prefix || path.startsWith(prefix + "/"))) {
    return "/";
  }
  return url.pathname + url.search + url.hash;
}
