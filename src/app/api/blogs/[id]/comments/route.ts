import { Types } from "mongoose";
import { getViewerSession } from "@/features/auth/admin-access";
import { inputObject, inputText } from "@/features/blogs/blog-input";
import { engagementBlogId, writeEngagement } from "@/features/blogs/engagement-store";
import { apiError, integerParam, privateHeaders, readJson, RequestError, requireSameOrigin } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import { rateLimit } from "@/lib/ratelimit";
import Blog from "@/models/Blog";
import Comment from "@/models/Comment";

type CommentsRoute = { params: Promise<{ id: string }> };

function cursorFilter(value: string | null) {
  if (value === null) return {};
  const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)_([0-9a-f]{24})$/);
  const date = match && new Date(match[1]);
  if (!match || !date || Number.isNaN(date.getTime()) || date.toISOString() !== match[1]) {
    throw new RequestError(400, "Invalid comments cursor.");
  }
  return { $or: [{ createdAt: { $lt: date } }, { createdAt: date, _id: { $lt: new Types.ObjectId(match[2]) } }] };
}

export async function GET(request: Request, { params }: CommentsRoute) {
  const limited = await rateLimit(request, "publicRead");
  if (limited) return limited;

  try {
    const blogId = engagementBlogId((await params).id);
    const query = new URL(request.url).searchParams;
    const limit = integerParam(query.get("limit"), "limit", 30, 50);
    const cursor = cursorFilter(query.get("cursor"));
    await connectToDatabase();
    if (!(await Blog.exists({ _id: blogId, status: "published" }))) {
      throw new RequestError(404, "Article not found.");
    }

    const results = await Comment.find({ blogId, ...cursor })
      .sort({ createdAt: -1, _id: -1 })
      .select("_id userId userName userImage content createdAt")
      .limit(limit + 1).maxTimeMS(2500).lean();
    const comments = results.slice(0, limit);
    const last = comments.at(-1);
    const nextCursor = last && results.length > limit ? `${last.createdAt.toISOString()}_${last._id}` : null;
    return Response.json({ success: true, comments, nextCursor }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load comments");
  }
}

export async function POST(request: Request, { params }: CommentsRoute) {
  try {
    const viewer = await getViewerSession();
    if (viewer) requireSameOrigin(request);
    const limited = await rateLimit(request, "comment", { userId: viewer?.user.id });
    if (limited) return limited;
    if (!viewer) throw new RequestError(401, "Sign in to post a comment.");
    const blogId = engagementBlogId((await params).id);
    const { id: userId, name: userName, image: userImage } = viewer.user;

    const input = inputObject(await readJson(request, 12_000), ["content"]);
    const content = inputText(input.content, "Comment", 1500);
    const { result: comment, commentsCount } = await writeEngagement(blogId, "commentsCount", async (session) => {
      const [comment] = await Comment.create([{ blogId, userId, userName, userImage: userImage ?? "", content }], { session });
      return { result: comment, delta: 1 };
    });

    return Response.json({ success: true, comment, commentsCount }, { status: 201, headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Post comment");
  }
}
