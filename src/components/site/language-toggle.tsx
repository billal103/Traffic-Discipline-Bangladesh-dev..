"use client";

import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

/** EN / বাংলা pill switch (site-wide). */
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  const btn = (l: "en" | "bn", label: string, bangla = false) => (
    <button
      type="button"
      onClick={() => setLang(l)}
      aria-pressed={lang === l}
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-200",
        bangla && "font-bangla",
        lang === l ? "bg-foreground text-background shadow-sm" : "text-foreground/60 hover:text-foreground"
      )}
    >
      {label}
    </button>
  );

  return (
    <div role="group" aria-label="Language" className={cn("flex items-center gap-0.5 rounded-full border border-border bg-secondary/70 p-0.5", className)}>
      {btn("en", "EN")}
      {btn("bn", "বাংলা", true)}
    </div>
  );
}
