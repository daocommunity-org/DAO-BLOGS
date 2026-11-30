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
  write: (session: ClientSession) => Promise<T>,
) {
  const mongoose = await connectToDatabase();
  return mongoose.connection.transaction(async (session) => {
    // A write to the parent serializes engagement with other writers and article deletion.
    const blog = await Blog.findOneAndUpdate(
      { _id: blogId, status: "published" },
      { $inc: { engagementVersion: 1 } },
      { session, timestamps: false, projection: { _id: 1 } },
    );
    if (!blog) throw new RequestError(404, "Article not found.");
    const result = await write(session);
    const likesCount = await Like.countDocuments({ blogId }).session(session).maxTimeMS(2500);
    const commentsCount = await Comment.countDocuments({ blogId }).session(session).maxTimeMS(2500);
    await Blog.updateOne({ _id: blogId }, { $set: { likesCount, commentsCount } }, { session, timestamps: false });
    return { result, likesCount, commentsCount };
  });
}
