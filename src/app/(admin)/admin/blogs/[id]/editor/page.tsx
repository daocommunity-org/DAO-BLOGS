import { requireAdminPage } from "@/features/auth/admin-access";
import { notFound } from "next/navigation";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";
import { collaboratorFilter, resolveArticleId } from "@/features/blogs/article-access";
import { BlogContentEditor } from "@/features/admin/blog-content-editor";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface EditorPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditorPage({ params }: EditorPageProps) {
  const session = await requireAdminPage();
  await connectToDatabase();
  const id = await resolveArticleId((await params).id);
  if (!id) notFound();

  const blog = await Blog.findOne({ _id: id, ...collaboratorFilter(session.user.id) })
    .select("title slug status revision content").lean();
  if (!blog) notFound();

  return (
    <BlogContentEditor
      key={String(blog._id)}
      blogId={String(blog._id)}
      slug={blog.slug}
      title={blog.title}
      status={blog.status}
      initialContent={blog.content || ""}
      initialRevision={blog.revision ?? 0}
    />
  );
}
