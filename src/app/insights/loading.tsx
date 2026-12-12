import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { HeaderSkeleton, StatsSkeleton } from "@/components/site/page-skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
        <HeaderSkeleton />
        <StatsSkeleton />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </main>
      <Footer />
    </>
  );
}
