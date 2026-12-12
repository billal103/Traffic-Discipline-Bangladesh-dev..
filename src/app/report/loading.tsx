import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-2xl space-y-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      </main>
      <Footer />
    </>
  );
}
