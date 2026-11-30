import { ObjectId } from "mongodb";
import type { Types } from "mongoose";
import { adminNotFound, getAdminSession } from "@/features/auth/admin-access";
import { visibleArticleFilter } from "@/features/blogs/article-access";
import { apiError, escapeRegex, integerParam, privateHeaders, RequestError, searchParam } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import client from "@/lib/mongodb-client";
import Blog from "@/models/Blog";
import Comment from "@/models/Comment";
import Like from "@/models/Like";

const queryTimeout = 3000;
const maxPage = 1000;

export async function GET(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();

    const params = new URL(request.url).searchParams;
    const tab = params.get("tab") ?? "likes";
    if (tab !== "likes" && tab !== "comments") throw new RequestError(400, "Invalid analytics tab.");
    const page = integerParam(params.get("page"), "page", 1, maxPage);
    const limit = integerParam(params.get("limit"), "limit", 15, 50);
    const blogId = params.get("blogId");
    if (blogId !== null && !/^[0-9a-f]{24}$/i.test(blogId)) throw new RequestError(400, "Invalid article ID.");
    const query = searchParam(params.get("query"), "Search");
    const pattern = query ? new RegExp(escapeRegex(query), "i") : undefined;

    await connectToDatabase();
    const visible = visibleArticleFilter(session.user.id);
    const idFilter = blogId ? { _id: blogId, ...visible } : visible;
    const blogIds = await Blog.distinct("_id", idFilter).maxTimeMS(queryTimeout);
    if (blogId && !blogIds.length) return adminNotFound();

    const scope = { blogId: { $in: blogIds } };
    const [totalLikes, totalComments, activeBlogs] = await Promise.all([
      Like.countDocuments(scope).maxTimeMS(queryTimeout),
      Comment.countDocuments(scope).maxTimeMS(queryTimeout),
      Blog.find(idFilter).sort({ createdAt: -1 }).select("title slug")
        .limit(100).maxTimeMS(queryTimeout).lean(),
    ]);
    const skip = (page - 1) * limit;

    const data = tab === "likes"
      ? await readLikes(scope, pattern, skip, limit)
      : await readComments(scope, pattern, skip, limit);
    const pageArticles = await Blog.find({
      _id: { $in: data.items.map(({ blogId }) => blogId) }, ...visible,
    }).select("title slug coverImage").maxTimeMS(queryTimeout).lean();
    const articles = new Map(pageArticles.map(({ _id, title, slug, coverImage }) =>
      [String(_id), { id: String(_id), title, slug, coverImage }]));

    return Response.json({
      success: true,
      data: {
        items: data.items.map((item) => {
          const { blogId: id, ...row } = item;
          return { ...row, blog: articles.get(String(id)) ?? null };
        }),
        pagination: {
          page,
          limit,
          totalItems: data.totalItems,
          totalPages: Math.max(1, Math.min(maxPage, Math.ceil(data.totalItems / limit))),
        },
        summary: { totalLikes, totalComments, totalBlogs: blogIds.length },
        activeBlogs: activeBlogs.map(({ _id, title, slug }) => ({ id: String(_id), title, slug })),
      },
    }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load article analytics");
  }
}

type Scope = { blogId: { $in: Types.ObjectId[] } };

const users = client.db().collection<{
  _id: ObjectId | string;
  name?: string;
  email?: string;
  image?: string;
}>("user");

async function readLikes(scope: Scope, pattern: RegExp | undefined, skip: number, limit: number) {
  const matchingIds = pattern ? await users.find({ $or: [{ name: pattern }, { email: pattern }] })
    .project<{ _id: ObjectId | string }>({ _id: 1 }).maxTimeMS(queryTimeout).limit(501).toArray() : null;
  if (matchingIds && matchingIds.length > 500) throw new RequestError(400, "Narrow the user search and try again.");
  const filter = {
    ...scope,
    ...(matchingIds && { userId: { $in: matchingIds.map(({ _id }) => String(_id)) } }),
  };
  const [totalItems, likes] = await Promise.all([
    Like.countDocuments(filter).maxTimeMS(queryTimeout),
    Like.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).maxTimeMS(queryTimeout).lean(),
  ]);
  const ids = [...new Set(likes.map(({ userId }) => userId))];
  const objectIds = ids.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));
  const records = await users.find({ _id: { $in: [...ids, ...objectIds] } })
    .project<{ _id: ObjectId | string; name?: string; email?: string; image?: string }>({ _id: 1, name: 1, email: 1, image: 1 })
    .maxTimeMS(queryTimeout).toArray();
  const profiles = new Map(records.map((user) => [String(user._id), user]));

  return {
    totalItems,
    items: likes.map((like) => {
      const profile = profiles.get(like.userId);
      return {
        id: String(like._id), blogId: like.blogId, createdAt: like.createdAt,
        user: {
          id: like.userId,
          name: profile?.name || "Community member",
          email: profile?.email || "",
          image: profile?.image || "",
        },
      };
    }),
  };
}

async function readComments(scope: Scope, pattern: RegExp | undefined, skip: number, limit: number) {
  const filter = { ...scope, ...(pattern && { $or: [{ userName: pattern }, { content: pattern }] }) };
  const [totalItems, comments] = await Promise.all([
    Comment.countDocuments(filter).maxTimeMS(queryTimeout),
    Comment.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).maxTimeMS(queryTimeout).lean(),
  ]);
  return {
    totalItems,
    items: comments.map((comment) => ({
      id: String(comment._id), blogId: comment.blogId, createdAt: comment.createdAt, content: comment.content,
      user: { id: comment.userId, name: comment.userName || "Community member", image: comment.userImage || "" },
    })),
  };
}
