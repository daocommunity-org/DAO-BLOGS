import "server-only";

import type { Types } from "mongoose";
import Like from "@/models/Like";
import Comment from "@/models/Comment";

type Count = { _id: Types.ObjectId; count: number };

export async function getEngagementCounts(blogIds: Types.ObjectId[]) {
  const pipeline = [
    { $match: { blogId: { $in: blogIds } } },
    { $group: { _id: "$blogId", count: { $sum: 1 } } },
  ];
  const [likes, comments] = blogIds.length ? await Promise.all([
    Like.aggregate<Count>(pipeline).option({ maxTimeMS: 2500 }),
    Comment.aggregate<Count>(pipeline).option({ maxTimeMS: 2500 }),
  ]) : [[], []];
  const likeCounts = new Map(likes.map(({ _id, count }) => [String(_id), count]));
  const commentCounts = new Map(comments.map(({ _id, count }) => [String(_id), count]));
  return (blogId: Types.ObjectId) => ({
    likesCount: likeCounts.get(String(blogId)) ?? 0,
    commentsCount: commentCounts.get(String(blogId)) ?? 0,
  });
}
