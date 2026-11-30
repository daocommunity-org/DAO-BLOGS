import "server-only";

import type { ClientSession } from "mongoose";
import { Types } from "mongoose";
import { RequestError } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";
import Comment from "@/models/Comment";
import Like from "@/models/Like";

export function engagementBlogId(value: string) {
  if (!/^[0-9a-f]{24}$/i.test(value)) throw new RequestError(400, "Invalid article ID.");
  return new Types.ObjectId(value);
}

export async function writeEngagement<T>(
  blogId: Types.ObjectId,
  counter: "likesCount" | "commentsCount",
  write: (session: ClientSession) => Promise<{ result: T; delta: -1 | 0 | 1 }>,
) {
  const mongoose = await connectToDatabase();
  return mongoose.connection.transaction(async (session) => {
    const filter = { _id: blogId, status: "published" as const };
    const blog = await Blog.findOne(filter).select("likesCount commentsCount +engagementVersion")
      .session(session).lean();
    if (!blog) throw new RequestError(404, "Article not found.");

    // Reconcile legacy counters in the transaction snapshot before acquiring the parent write lock.
    const needsReconciliation = blog.engagementVersion === undefined;
    const counts = {
      likesCount: needsReconciliation
        ? await Like.countDocuments({ blogId }).session(session).maxTimeMS(2500)
        : blog.likesCount,
      commentsCount: needsReconciliation
        ? await Comment.countDocuments({ blogId }).session(session).maxTimeMS(2500)
        : blog.commentsCount,
    };

    // A write to the parent serializes engagement with other writers and article deletion.
    const lock = await Blog.updateOne(
      filter,
      { $inc: { engagementVersion: 1 } },
      { session, timestamps: false },
    );
    if (!lock.matchedCount) throw new RequestError(404, "Article not found.");
    const { result, delta } = await write(session);
    counts[counter] += delta;
    if (needsReconciliation || delta) {
      const update = needsReconciliation ? { $set: counts } : { $inc: { [counter]: delta } };
      await Blog.updateOne({ _id: blogId }, update, { session, timestamps: false });
    }
    return { result, ...counts };
  }, { readConcern: { level: "snapshot" } });
}
