import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { PageShell } from "@/components/layout/page-shell";
import { getReturnPath } from "@/features/auth/return-path";
import { SignInPrompt } from "@/features/auth/sign-in-dialog";

interface SignInErrorPageProps {
  searchParams: Promise<{ returnTo?: string }>;
}

export default async function SignInErrorPage({ searchParams }: SignInErrorPageProps) {
  const { returnTo } = await searchParams;

  return (
    <>
      <Navbar />
      <main className="flex-1 flex flex-col">
        <PageShell className="flex-1 flex items-center justify-center">
          <SignInPrompt
            returnTo={getReturnPath(typeof returnTo === "string" ? returnTo : undefined)}
            message="Google sign-in was cancelled or couldn’t be completed. You can try again."
          />
        </PageShell>
      </main>
      <Footer />
    </>
  );
}
