import { getEngagementCounts } from "@/features/blogs/engagement-counts";
import { getViewerSession, hasAdminPermission } from "@/features/auth/admin-access";
import { engagementBlogId } from "@/features/blogs/engagement-store";
import { apiError, privateHeaders, RequestError } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import { rateLimit } from "@/lib/ratelimit";
import Blog from "@/models/Blog";
import Like from "@/models/Like";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getViewerSession();
    const userId = session?.user.id;
    const limited = await rateLimit(request, "engagement", { userId });
    if (limited) return limited;

    const blogId = engagementBlogId((await params).id);
    await connectToDatabase();
    if (!(await Blog.exists({ _id: blogId, status: "published" }))) {
      throw new RequestError(404, "Article not found.");
    }

    const [countsFor, liked] = await Promise.all([
      getEngagementCounts([blogId]),
      userId ? Like.exists({ blogId, userId }) : null,
    ]);
    return Response.json({
      ...countsFor(blogId),
      hasLiked: !!liked,
      canModerate: !!userId && hasAdminPermission(userId),
    }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load article engagement");
  }
}
