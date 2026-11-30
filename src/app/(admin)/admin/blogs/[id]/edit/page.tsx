import { requireAdminPage } from "@/features/auth/admin-access";
import { notFound } from "next/navigation";
import { connectToDatabase } from "@/lib/mongodb";
import Blog from "@/models/Blog";
import { Navbar } from "@/components/layout/navbar";
import { BlogEditorForm } from "@/features/admin/blog-editor-form";
import { collaboratorFilter, resolveArticleId } from "@/features/blogs/article-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface EditBlogPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditBlogPage({ params }: EditBlogPageProps) {
  const session = await requireAdminPage();

  await connectToDatabase();
  const id = await resolveArticleId((await params).id);
  if (!id) notFound();
  const blog = await Blog.findOne({ _id: id, ...collaboratorFilter(session.user.id) }).lean();

  if (!blog) {
    notFound();
  }

  // Permission enforcement: must be primary author or designated co-author
  const isPrimaryAuthor = blog.author?.id === session.user.id;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1 w-full flex flex-col">
        <BlogEditorForm
          key={String(blog._id)}
          viewerId={session.user.id}
          canManageAuthors={isPrimaryAuthor}
          initialData={{
            _id: String(blog._id),
            revision: blog.revision ?? 0,
            title: blog.title,
            slug: blog.slug,
            excerpt: blog.excerpt,
            coverImage: blog.coverImage ?? "",
            tags: blog.tags ?? [],
            content: blog.content,
            status: blog.status,
            authorName: blog.author?.name,
            coAuthors: (blog.coAuthors ?? []).map(({ id, name, email }) => ({ id, name, email })),
          }}
        />
      </main>
    </div>
  );
}
