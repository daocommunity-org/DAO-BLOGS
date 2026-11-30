import { getEngagementCounts } from "@/features/blogs/engagement-counts";
import { getViewerSession, hasAdminPermission } from "@/features/auth/admin-access";
import { engagementBlogId } from "@/features/blogs/engagement-store";
import { apiError, privateHeaders, RequestError } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";
import Like from "@/models/Like";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const blogId = engagementBlogId((await params).id);
    await connectToDatabase();
    if (!(await Blog.exists({ _id: blogId, status: "published" }))) {
      throw new RequestError(404, "Article not found.");
    }

    const session = await getViewerSession();
    const userId = session?.user.id;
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
