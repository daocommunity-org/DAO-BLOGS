import { notFound } from "next/navigation";
import { resolveArticleId, visibleArticleFilter } from "@/features/blogs/article-access";
import { requireAdminPage } from "@/features/auth/admin-access";
import { ArticlePage } from "@/features/blogs/article-page";
import { articleFields } from "@/features/blogs/published-post";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Article preview - DAO Blogs",
  robots: { index: false, follow: false },
};

interface PreviewPageProps {
  params: Promise<{ id: string }>;
}

export default async function PreviewPage({ params }: PreviewPageProps) {
  const session = await requireAdminPage();
  await connectToDatabase();
  const id = await resolveArticleId((await params).id);
  if (!id) notFound();
  const blog = await Blog.findOne({ _id: id, ...visibleArticleFilter(session.user.id) }).select(articleFields).lean();
  if (!blog) notFound();
  return <ArticlePage blog={{ ...blog, _id: String(blog._id) }} preview />;
}
