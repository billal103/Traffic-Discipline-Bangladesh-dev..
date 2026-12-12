"use client";

import { useMemo } from "react";

const COLORS = ["#C0262B", "#0B7A4B", "#F5A524", "#0F141B", "#19B36B", "#FF5A5F"];

/** One-shot confetti burst (CSS only). Respects reduced-motion via the global rule. */
export function Confetti({ count = 46 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: 4 + Math.random() * 92,
        dx: Math.round((Math.random() - 0.5) * 160),
        rot: Math.round((Math.random() - 0.5) * 900),
        delay: Math.random() * 0.35,
        color: COLORS[i % COLORS.length],
        w: 6 + Math.round(Math.random() * 5),
      })),
    [count]
  );
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.w,
            background: p.color,
            animationDelay: `${p.delay}s`,
            ["--dx" as string]: `${p.dx}px`,
            ["--rot" as string]: `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}
