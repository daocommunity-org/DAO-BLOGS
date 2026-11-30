import { getEngagementCounts } from "@/features/blogs/engagement-counts";
import { adminNotFound, getAdminSession } from "@/features/auth/admin-access";
import { resolveCoAuthors } from "@/features/auth/admin-users";
import { collaboratorFilter, resolveArticleId, visibleArticleFilter } from "@/features/blogs/article-access";
import { maxArticleBodyBytes, parseArticle } from "@/features/blogs/blog-input";
import { revalidatePublishedPost } from "@/features/blogs/revalidate-published-post";
import { apiError, enforceRateLimit, hasDatabaseErrorCode, privateHeaders, readJson, RequestError, requireSameOrigin } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";
import Comment from "@/models/Comment";
import Like from "@/models/Like";

type ArticleRoute = { params: Promise<{ id: string }> };

function requestedRevision(request: Request) {
  const header = request.headers.get("if-match");
  const match = header?.match(/^"(0|[1-9]\d*)"$/);
  const revision = Number(match?.[1]);
  if (!Number.isSafeInteger(revision)) {
    throw new RequestError(header ? 400 : 428, "Reload the article before making changes.");
  }
  return revision;
}

function revisionFilter(revision: number) {
  return revision === 0 ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] } : { revision };
}

const revisionConflict = () => new RequestError(409, "This article changed since you opened it. Copy any unsaved edits and reload the page.");

export async function GET(_request: Request, { params }: ArticleRoute) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();
    await connectToDatabase();
    const articleId = await resolveArticleId((await params).id);
    if (!articleId) return adminNotFound();
    const blog = await Blog.findOne({ _id: articleId, ...visibleArticleFilter(session.user.id) })
      .select("-author.email -coAuthors.email").lean();
    if (!blog) return adminNotFound();

    const countsFor = await getEngagementCounts([blog._id]);
    return Response.json({
      success: true,
      blog: { ...blog, revision: blog.revision ?? 0, ...countsFor(blog._id) },
    }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Load admin article");
  }
}

export async function PUT(request: Request, { params }: ArticleRoute) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();
    requireSameOrigin(request);

    const revision = requestedRevision(request);
    await enforceRateLimit("article-update", session.user.id, 60);
    const input = await readJson(request, maxArticleBodyBytes);
    await connectToDatabase();
    const articleId = await resolveArticleId((await params).id);
    if (!articleId) return adminNotFound();

    const userId = session.user.id;
    const collaborator = collaboratorFilter(userId);
    const before = await Blog.findOne({ _id: articleId, ...collaborator }).lean();
    if (!before) return adminNotFound();
    if ((before.revision ?? 0) !== revision) throw revisionConflict();

    const { coAuthorIds, ...update } = parseArticle(input, before);
    if (coAuthorIds !== undefined && before.author?.id !== userId) return adminNotFound();
    const permission = coAuthorIds === undefined ? collaborator : { "author.id": userId };
    const changes = coAuthorIds === undefined ? update : {
      ...update, coAuthors: await resolveCoAuthors(coAuthorIds, userId, before.coAuthors),
    };
    if (!Object.keys(changes).length) {
      return Response.json({ success: true, blog: { ...before, revision } }, { headers: privateHeaders });
    }
    const blog = await Blog.findOneAndUpdate(
      { _id: articleId, $and: [permission, revisionFilter(revision)] },
      { $set: changes, $inc: { revision: 1 } },
      { returnDocument: "after", runValidators: true },
    ).lean();

    if (!blog) {
      if (!(await Blog.exists({ _id: articleId, ...permission }))) return adminNotFound();
      throw revisionConflict();
    }
    revalidatePublishedPost(before, blog);
    return Response.json({ success: true, blog }, { headers: privateHeaders });
  } catch (error) {
    if (hasDatabaseErrorCode(error, 11000)) {
      return apiError(new RequestError(409, "A blog post with this slug already exists."), "Update article");
    }
    return apiError(error, "Update article");
  }
}

export const PATCH = PUT;

export async function DELETE(request: Request, { params }: ArticleRoute) {
  try {
    const session = await getAdminSession();
    if (!session) return adminNotFound();
    requireSameOrigin(request);

    const revision = requestedRevision(request);
    await enforceRateLimit("article-delete", session.user.id, 20);
    const mongoose = await connectToDatabase();
    const articleId = await resolveArticleId((await params).id);
    if (!articleId) return adminNotFound();

    const permission = { _id: articleId, "author.id": session.user.id };
    const removed = await mongoose.connection.transaction(async (transaction) => {
      const blog = await Blog.findOneAndDelete({ ...permission, ...revisionFilter(revision) }, { session: transaction });
      if (!blog) {
        if (await Blog.exists(permission).session(transaction)) throw revisionConflict();
        return null;
      }

      await Like.deleteMany({ blogId: blog._id }, { session: transaction });
      await Comment.deleteMany({ blogId: blog._id }, { session: transaction });
      return blog;
    });
    if (!removed) return adminNotFound();
    revalidatePublishedPost(removed);
    return Response.json({ success: true }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "Delete article");
  }
}
