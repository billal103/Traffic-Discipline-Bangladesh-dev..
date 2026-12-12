"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { Button } from "@/components/ui/button";

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto flex min-h-[60vh] max-w-[1200px] flex-col items-center justify-center px-4 py-16 text-center">
        <span className="flex h-16 w-16 animate-scale-in items-center justify-center rounded-2xl bg-primary/10 text-3xl">⚠️</span>
        <h1 className="mt-5 animate-fade-up font-display text-2xl font-bold">Something went wrong</h1>
        <p className="mt-2 max-w-md animate-fade-up text-muted-foreground [animation-delay:80ms]">
          We hit an unexpected problem loading this page. Your data is safe. Please try again.
        </p>
        {error.digest && <p className="mt-2 text-xs text-muted-foreground/70">Reference: {error.digest}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={reset}><RefreshCw /> Try again</Button>
          <Button asChild variant="outline"><Link href="/">Back to home</Link></Button>
        </div>
      </main>
      <Footer />
    </>
  );
}
