import Link from "next/link";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto flex min-h-[60vh] max-w-[1200px] flex-col items-center justify-center px-4 py-16 text-center">
        <p className="animate-fade-up font-display text-8xl font-bold tracking-tight text-primary sm:text-9xl">404</p>
        <h1 className="mt-4 animate-fade-up font-display text-2xl font-bold [animation-delay:80ms]">This road doesn&apos;t lead anywhere.</h1>
        <p className="mt-2 max-w-md animate-fade-up text-muted-foreground [animation-delay:140ms]">
          The page you are looking for was moved or never existed. Head back, or report what you saw.
        </p>
        <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-3 [animation-delay:200ms]">
          <Button asChild variant="dark"><Link href="/">Back to home</Link></Button>
          <Button asChild variant="outline"><Link href="/report">Report a violation</Link></Button>
        </div>
      </main>
      <Footer />
    </>
  );
}
