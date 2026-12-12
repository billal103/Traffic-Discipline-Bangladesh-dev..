"use client";

import { useMemo } from "react";

function score(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4);
}

const LABELS = ["Too short", "Weak", "Okay", "Good", "Strong"];
const COLORS = ["bg-destructive", "bg-destructive", "bg-warning", "bg-success/80", "bg-success"];

export function PasswordStrength({ value }: { value: string }) {
  const s = useMemo(() => (value ? score(value) : -1), [value]);
  if (s < 0) return null;
  return (
    <div className="animate-fade-in" aria-live="polite">
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
            <span className={`block h-full origin-left rounded-full transition-all duration-500 ${i < s || (s === 0 && i === 0) ? COLORS[s] : ""}`} style={{ transform: i < Math.max(s, 1) ? "scaleX(1)" : "scaleX(0)" }} />
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Strength: <span className="font-medium text-foreground">{LABELS[s]}</span></p>
    </div>
  );
}
