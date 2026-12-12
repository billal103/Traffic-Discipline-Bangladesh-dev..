"use client";

import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { BrandMark } from "@/components/site/brand";
import { useLanguage } from "@/lib/i18n/language-context";
import { CheckCircle2 } from "lucide-react";

/** Two-column sign-in / sign-up layout: brand panel on the left, form on the right. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const a = t.tx.auth;
  return (
    <>
      <Navbar />
      <main id="main-content" className="mx-auto grid max-w-[1200px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-16">
        <aside className="relative hidden overflow-hidden rounded-3xl bg-[#0F141B] p-10 text-white lg:block">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-success/25 blur-3xl" />
          <div className="relative flex h-full flex-col justify-between gap-10">
            <BrandMark size={52} dark />
            <div>
              <h2 className="font-display text-4xl font-bold leading-[1.08]">{a.panelTitle}</h2>
              <p className="mt-4 max-w-sm text-white/70">{a.panelBody}</p>
              <ul className="stagger mt-8 space-y-3.5">
                {a.points.map((p) => (
                  <li key={p} className="flex items-center gap-3 text-sm font-medium text-white/90">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#19B36B]" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <p className="inline-flex gap-1.5 font-display text-sm font-bold">
              <span className="text-[#FF5A5F]">Report.</span>
              <span className="text-[#F5A524]">Respond.</span>
              <span className="text-[#19B36B]">Reform.</span>
            </p>
          </div>
        </aside>
        <div className="flex items-center justify-center">{children}</div>
      </main>
      <Footer />
    </>
  );
}
