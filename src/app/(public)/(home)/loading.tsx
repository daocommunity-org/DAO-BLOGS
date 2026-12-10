import { Skeleton } from "@/components/ui/skeleton";
import { PageShell } from "@/components/layout/page-shell";

export default function HomeLoading() {
  return (
    <main className="flex-1 w-full flex flex-col">
      {/* Hero Header */}
      <section className="w-full dashed-border-b">
        <PageShell className="py-10 sm:py-14 space-y-3">
          <Skeleton className="h-10 w-72 sm:w-96" />
          <Skeleton className="h-4 w-64 sm:w-80" />
        </PageShell>
      </section>

      {/* Featured Post Card Skeleton */}
      <section className="w-full dashed-border-b">
        <PageShell className="py-10 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />

              <div className="flex items-center gap-3 pt-2">
                <div className="flex -space-x-1.5">
                  <Skeleton className="w-6 h-6 rounded-full" />
                  <Skeleton className="w-6 h-6 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-44" />
              </div>
            </div>

            <div className="lg:col-span-5">
              <Skeleton className="w-full aspect-[16/10] rounded-2xl" />
            </div>
          </div>
        </PageShell>
      </section>

      {/* Grid of Remaining Article Skeletons */}
      <section className="w-full flex-1 flex flex-col">
        <PageShell className="flex-1 grid grid-cols-1 md:grid-cols-2">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className={`py-8 sm:py-10 ${
                i % 2 === 0 ? "md:pr-8 lg:pr-10 md:dashed-border-r" : "md:pl-8 lg:pl-10"
              } ${i < 3 ? "max-md:dashed-border-b" : ""} ${
                i < 2 ? "md:dashed-border-b" : ""
              } space-y-4 flex flex-col justify-between`}
            >
              <div className="space-y-4">
                <Skeleton className="w-full aspect-[16/10] rounded-2xl" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-3.5 w-5/6" />
              </div>
              <div className="flex items-center gap-2.5 pt-2">
                <Skeleton className="w-6 h-6 rounded-full" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ))}
        </PageShell>
      </section>
    </main>

  );
}
