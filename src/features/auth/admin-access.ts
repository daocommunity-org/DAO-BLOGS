import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ADMIN_USER_IDS } from "@/config/admins";

export const getViewerSession = cache(async () =>
  auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  }),
);

// Better Auth verifies the session. Only the configured IDs grant application admin access.
export function hasAdminPermission(userId: string) {
  return ADMIN_USER_IDS.includes(userId);
}

export const getAdminSession = cache(async () => {
  const session = await getViewerSession();
  if (!session) return null;
  return hasAdminPermission(session.user.id) ? session : null;
});

export async function requireAdminPage() {
  const session = await getAdminSession();
  if (!session) notFound();
  return session;
}

export function adminNotFound() {
  return NextResponse.json(
    { success: false, error: "Not found." },
    { status: 404, headers: { "Cache-Control": "private, no-store" } },
  );
}
