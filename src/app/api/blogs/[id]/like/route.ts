import { getViewerSession } from "@/features/auth/admin-access";
import { inputObject } from "@/features/blogs/blog-input";
import { engagementBlogId, writeEngagement } from "@/features/blogs/engagement-store";
import { apiError, enforceRateLimit, privateHeaders, readJson, RequestError, requireSameOrigin } from "@/lib/http/api";
import Like from "@/models/Like";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const viewer = await getViewerSession();
    if (!viewer) throw new RequestError(401, "Sign in to like this article.");
    requireSameOrigin(request);
    const blogId = engagementBlogId((await params).id);
    const userId = viewer.user.id;
    await enforceRateLimit("article-like", userId, 60);

    let desired: boolean | undefined;
    if (request.body) {
      const input = inputObject(await readJson(request, 512), ["liked"]);
      if (typeof input.liked !== "boolean") throw new RequestError(400, "Provide the desired like state.");
      desired = input.liked;
    }

    const { result: liked, likesCount } = await writeEngagement(blogId, "likesCount", async (session) => {
      const filter = { blogId, userId };
      const exists = await Like.exists(filter).session(session);
      const liked = desired ?? !exists;
      if (liked && !exists) {
        await Like.create([{ blogId, userId }], { session });
        return { result: liked, delta: 1 };
      }
      if (!liked && exists) {
        const { deletedCount } = await Like.deleteOne(filter, { session });
        return { result: liked, delta: deletedCount ? -1 : 0 };
      }
      return { result: liked, delta: 0 };
    });
    return Response.json({ success: true, liked, likesCount }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Update article like");
  }
}
