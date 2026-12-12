import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Spinner } from "@/components/ui/spinner";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Spinner className="h-7 w-7 text-primary" />
          <p className="text-sm font-medium">Loading…</p>
        </div>
      </main>
      <Footer />
    </>
  );
}
