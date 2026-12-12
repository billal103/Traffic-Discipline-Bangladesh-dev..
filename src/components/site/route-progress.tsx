"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Slim top-of-page progress bar for navigation, so every click gives instant
 * feedback while the next route loads. Starts on internal link clicks and
 * finishes when the pathname / query changes.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const [pct, setPct] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tick = useRef<ReturnType<typeof setInterval>>();

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (tick.current) clearInterval(tick.current);
  };

  // Finish whenever the location changes.
  useEffect(() => {
    if (state !== "running") return;
    clear();
    setPct(100);
    setState("done");
    timers.current.push(setTimeout(() => setState("idle"), 350));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  // Start on internal link clicks.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      clear();
      setState("running");
      setPct(12);
      tick.current = setInterval(() => setPct((p) => (p < 85 ? p + (90 - p) * 0.12 : p)), 220);
      // Safety: never leave the bar hanging.
      timers.current.push(setTimeout(() => { clear(); setState("idle"); }, 15000));
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] transition-opacity duration-300"
      style={{ opacity: state === "done" ? 0 : 1 }}
    >
      <div
        className="h-full rounded-r-full bg-gradient-to-r from-primary via-warning to-success shadow-[0_0_10px_hsl(var(--primary)/0.55)] transition-[width] duration-300 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
