import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { HeaderSkeleton, ListSkeleton } from "@/components/site/page-skeletons";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
        <HeaderSkeleton />
        <ListSkeleton rows={6} />
      </main>
      <Footer />
    </>
  );
}
