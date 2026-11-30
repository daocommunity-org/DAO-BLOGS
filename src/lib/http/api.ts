import { MongoServerError } from "mongodb";
import client from "@/lib/mongodb-client";

export const privateHeaders = { "Cache-Control": "private, no-store" };

export class RequestError extends Error {
  constructor(readonly status: number, message: string, readonly headers?: Record<string, string>) {
    super(message);
  }
}

export function hasDatabaseErrorCode(error: unknown, code: number) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export function apiError(error: unknown, operation: string) {
  if (error instanceof RequestError) {
    return Response.json({ success: false, error: error.message }, {
      status: error.status,
      headers: { ...privateHeaders, ...error.headers },
    });
  }
  console.error(operation, error);
  if (hasDatabaseErrorCode(error, 50)) {
    return Response.json({ success: false, error: "The request timed out. Try again." }, {
      status: 503,
      headers: privateHeaders,
    });
  }
  return Response.json({ success: false, error: "Something went wrong. Try again." }, {
    status: 500,
    headers: privateHeaders,
  });
}

export function requireSameOrigin(request: Request) {
  const configuredOrigin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
  const expectedOrigin = new URL(configuredOrigin).origin;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");

  if ((origin === expectedOrigin && (!site || site === "same-origin")) ||
      (!origin && site === "same-origin")) return;

  throw new RequestError(403, "This request must come from the application.");
}

export async function readBody(request: Request, maxBytes: number) {
  const length = request.headers.get("content-length");
  if (length !== null && Number(length) > maxBytes) {
    throw new RequestError(413, "Request body is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, "A request body is required.");

  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new RequestError(413, "Request body is too large.");
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    reader.releaseLock();
  }
}

export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new RequestError(415, "Send an application/json request.");
  }
  const body = await readBody(request, maxBytes);
  try {
    return JSON.parse(body.toString("utf8"));
  } catch {
    throw new RequestError(400, "Invalid JSON.");
  }
}

export function integerParam(value: string | null, name: string, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) throw new RequestError(400, `Invalid ${name}.`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) {
    throw new RequestError(400, `Invalid ${name}.`);
  }
  return number;
}

export function searchParam(value: string | null, name: string, maxLength = 100) {
  const text = value?.trim() ?? "";
  if (text.length > maxLength) throw new RequestError(400, `${name} is too long.`);
  return text;
}

export function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const rateLimits = client.db().collection<{ _id: string; count: number; expiresAt: Date }>("appRateLimits");
let rateLimitIndex: Promise<string> | undefined;

export async function enforceRateLimit(action: string, userId: string, max: number) {
  rateLimitIndex ??= rateLimits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
    rateLimitIndex = undefined;
    throw error;
  });
  await rateLimitIndex;

  const now = Date.now();
  const windowMs = 60_000;
  const bucket = Math.floor(now / windowMs);
  const expiresAt = new Date((bucket + 1) * windowMs);
  const filter = { _id: `${action}:${userId}:${bucket}` };
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt } };
  let result;
  try {
    result = await rateLimits.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" });
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    result = await rateLimits.findOneAndUpdate(filter, update, { returnDocument: "after" });
  }

  if (!result || result.count > max) {
    throw new RequestError(429, "Too many requests. Try again shortly.", {
      "Retry-After": String(Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000))),
    });
  }
}
