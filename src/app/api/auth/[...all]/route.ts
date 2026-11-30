import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

export async function GET(request: Request) {
  return (await rateLimit(request, "auth")) ?? handlers.GET(request);
}

export async function POST(request: Request) {
  return (await rateLimit(request, "auth")) ?? handlers.POST(request);
}
