import { getEngagementCounts } from "@/features/blogs/engagement-counts";
import { getViewerSession } from "@/features/auth/admin-access";
import { apiError, privateHeaders, RequestError } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import { rateLimit } from "@/lib/ratelimit";
import Blog from "@/models/Blog";
import Like from "@/models/Like";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await rateLimit(request, "publicRead");
  if (limited) return limited;

  try {
    const { id } = await params;
    await connectToDatabase();

    const byId = /^[0-9a-f]{24}$/i.test(id) ? await Blog.findOne({ _id: id, status: "published" })
      .select("-author.email -coAuthors.email -revision").lean() : null;
    const blog = byId ?? await Blog.findOne({ slug: id, status: "published" })
      .select("-author.email -coAuthors.email -revision").lean();
    if (!blog) throw new RequestError(404, "Article not found.");

    const session = await getViewerSession();
    const [countsFor, liked] = await Promise.all([
      getEngagementCounts([blog._id]),
      session ? Like.exists({ blogId: blog._id, userId: session.user.id }) : null,
    ]);
    return Response.json({ success: true, blog: { ...blog, ...countsFor(blog._id) }, hasLiked: !!liked }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load published article");
  }
}

export { PUT, PATCH, DELETE } from "@/app/api/admin/blogs/[id]/route";
