import { getViewerSession, hasAdminPermission } from "@/features/auth/admin-access";
import { engagementBlogId, writeEngagement } from "@/features/blogs/engagement-store";
import { apiError, enforceRateLimit, privateHeaders, RequestError, requireSameOrigin } from "@/lib/http/api";
import Comment from "@/models/Comment";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; commentId: string }> }) {
  try {
    const viewer = await getViewerSession();
    if (!viewer) throw new RequestError(401, "Sign in to delete a comment.");
    requireSameOrigin(request);
    const { id, commentId } = await params;
    const blogId = engagementBlogId(id);
    if (!/^[0-9a-f]{24}$/i.test(commentId)) throw new RequestError(400, "Invalid comment ID.");
    const userId = viewer.user.id;
    await enforceRateLimit("comment-delete", userId, 30);

    const { commentsCount } = await writeEngagement(blogId, "commentsCount", async (session) => {
      const removed = await Comment.deleteOne({
        _id: commentId,
        blogId,
        ...(!hasAdminPermission(userId) && { userId }),
      }, { session });
      if (!removed.deletedCount) throw new RequestError(404, "Comment not found.");
      return { result: undefined, delta: -1 };
    });
    return Response.json({ success: true, commentsCount }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Delete comment");
  }
}
