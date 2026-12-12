"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { NavAuthButtons } from "@/components/site/nav-auth-buttons";
import { LanguageToggle } from "@/components/site/language-toggle";
import { BrandLogo } from "@/components/site/brand";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { t } = useLanguage();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const links = [
    { href: "/report", label: t.tx.nav.report },
    { href: "/track", label: t.tx.nav.track },
    { href: "/map", label: t.tx.nav.map },
    { href: "/insights", label: t.tx.nav.insights },
    { href: "/education", label: t.tx.nav.education },
  ];

  // Close the mobile menu whenever the route changes.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock page scroll while the drawer is open; Escape closes it.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-border/80 bg-white/90 backdrop-blur-md transition-shadow duration-300",
        scrolled && "shadow-[0_6px_24px_-12px_rgba(15,20,27,0.25)]"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-background"
      >
        {t.nav.skipToContent}
      </a>
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label={t.tx.brandAria} className="shrink-0 transition-opacity hover:opacity-85">
          <BrandLogo size={38} />
        </Link>

        <nav aria-label={t.tx.navAria} className="ml-3 hidden items-center gap-7 text-[15px] font-semibold md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={cn(
                "border-b-2 py-1.5 transition-colors",
                isActive(l.href)
                  ? "border-primary text-foreground"
                  : "border-transparent text-foreground/65 hover:border-primary/60 hover:text-foreground"
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          <LanguageToggle />
          <NavAuthButtons />
        </div>

        <div className="ml-auto flex items-center gap-2 md:hidden">
          <LanguageToggle />
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card transition-colors hover:bg-secondary"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 top-[68px] z-30 animate-fade-in bg-foreground/30 backdrop-blur-[2px] md:hidden"
          />
          <div
            id="mobile-menu"
            className="absolute inset-x-0 top-full z-40 animate-slide-down border-b border-border bg-white px-4 pb-5 pt-2 shadow-xl md:hidden"
          >
            <nav aria-label={t.tx.navAria} className="stagger flex flex-col">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={isActive(l.href) ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-3.5 text-base font-semibold transition-colors",
                    isActive(l.href) ? "bg-secondary text-primary" : "hover:bg-secondary"
                  )}
                >
                  {l.label}
                  <span aria-hidden="true" className="text-foreground/30">→</span>
                </Link>
              ))}
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-border pt-4">
              <NavAuthButtons />
            </div>
          </div>
        </>
      )}
    </header>
  );
}
