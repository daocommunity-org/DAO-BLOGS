import "server-only";

import { Types } from "mongoose";
import Blog from "@/models/Blog";
import { isArticleSlug } from "./blog-input";

export function collaboratorFilter(userId: string) {
  return { $or: [{ "author.id": userId }, { "coAuthors.id": userId }] };
}

export function visibleArticleFilter(userId: string) {
  return { $or: [{ status: "published" as const }, ...collaboratorFilter(userId).$or] };
}

export async function resolveArticleId(value: string) {
  if (!isArticleSlug(value)) return null;
  if (/^[0-9a-f]{24}$/i.test(value)) {
    const id = new Types.ObjectId(value);
    if (await Blog.exists({ _id: id })) return id;
  }
  return (await Blog.exists({ slug: value }))?._id ?? null;
}
