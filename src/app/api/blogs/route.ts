import { getEngagementCounts } from "@/features/blogs/engagement-counts";
import { adminNotFound } from "@/features/auth/admin-access";
import { apiError, escapeRegex, integerParam, privateHeaders, searchParam } from "@/lib/http/api";
import { connectToDatabase } from "@/lib/mongodb";
import { rateLimit } from "@/lib/ratelimit";
import Blog from "@/models/Blog";

export async function GET(request: Request) {
  const limited = await rateLimit(request, "publicRead");
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("all") === "true") return adminNotFound();
    const page = integerParam(searchParams.get("page"), "page", 1, 1000);
    const limit = integerParam(searchParams.get("limit"), "limit", 24, 50);
    const tag = searchParam(searchParams.get("tag"), "Tag", 50).toLowerCase();
    const search = searchParam(searchParams.get("search"), "Search");
    const pattern = search ? new RegExp(escapeRegex(search), "i") : undefined;

    await connectToDatabase();
    const filter = {
      status: "published" as const,
      ...(tag && { tags: tag }),
      ...(pattern && { $or: [{ title: pattern }, { excerpt: pattern }] }),
    };
    const results = await Blog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit + 1)
      .maxTimeMS(2500)
      .select("title slug excerpt coverImage tags status author.id author.name author.image coAuthors.id coAuthors.name coAuthors.image createdAt updatedAt")
      .lean();

    const blogs = results.slice(0, limit);
    const countsFor = await getEngagementCounts(blogs.map(({ _id }) => _id));
    return Response.json({
      success: true,
      blogs: blogs.map((blog) => ({ ...blog, ...countsFor(blog._id) })),
      pagination: { page, limit, hasMore: results.length > limit },
    }, { headers: privateHeaders });
  } catch (error) {
    return apiError(error, "List published articles");
  }
}

export { POST } from "@/app/api/admin/blogs/route";
