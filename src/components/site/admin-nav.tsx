"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/reports", label: "All Reports" },
  { href: "/admin/assignments", label: "Assignments" },
  { href: "/admin/jurisdiction", label: "Jurisdiction" },
  { href: "/admin/officers", label: "Officers" },
  { href: "/admin/citizens", label: "Citizens" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/rules", label: "Traffic Rules" },
  { href: "/admin/spam", label: "Spam Review" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="mb-8 flex gap-1 overflow-x-auto rounded-2xl border bg-card p-1.5 shadow-[0_1px_2px_rgba(15,20,27,0.04)] [scrollbar-width:none]">
      {LINKS.map((l) => {
        const active = l.href === "/admin" ? pathname === "/admin" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-200",
              active ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
