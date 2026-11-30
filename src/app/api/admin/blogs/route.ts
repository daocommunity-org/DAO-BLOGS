import { adminNotFound, getAdminSession } from "@/features/auth/admin-access";
import { resolveCoAuthors } from "@/features/auth/admin-users";
import { maxArticleBodyBytes, parseArticle } from "@/features/blogs/blog-input";
import { revalidatePublishedPost } from "@/features/blogs/revalidate-published-post";
import { apiError, enforceRateLimit, hasDatabaseErrorCode, privateHeaders, readJson, RequestError, requireSameOrigin } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();
    requireSameOrigin(request);
    await enforceRateLimit("article-create", session.user.id, 20);
    const { coAuthorIds = [], ...article } = parseArticle(await readJson(request, maxArticleBodyBytes));
    if (!article.title || !article.slug || !article.excerpt || !article.content) {
      throw new RequestError(400, "Title, slug, summary, and content are required.");
    }

    const coAuthors = await resolveCoAuthors(coAuthorIds, session.user.id);
    await connectToDatabase();
    const { id, name, email, image } = session.user;
    const blog = await Blog.create({
      ...article,
      coverImage: article.coverImage ?? "",
      status: article.status ?? "draft",
      author: { id, name, email, image: image ?? "" },
      coAuthors,
    });
    revalidatePublishedPost(undefined, blog);
    return Response.json({ success: true, blog }, { status: 201, headers: privateHeaders });
  } catch (error) {
    if (hasDatabaseErrorCode(error, 11000)) {
      return apiError(new RequestError(409, "A blog post with this slug already exists."), "Create article");
    }
    return apiError(error, "Create article");
  }
}
