import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Consistent page title block used across inner pages (matches the home design). */
export function PageHeader({
  kicker,
  title,
  subtitle,
  actions,
  className,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-8 flex animate-fade-up flex-wrap items-end justify-between gap-4", className)}>
      <div className="max-w-2xl">
        {kicker && (
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <span className="h-[3px] w-5 rounded-full bg-primary" />
            {kicker}
          </span>
        )}
        <h1 className="mt-2 font-display text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-3 text-base text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
