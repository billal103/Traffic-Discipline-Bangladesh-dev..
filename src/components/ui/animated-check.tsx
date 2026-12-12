/** Circle + check that draws itself in. */
export function AnimatedCheck({ size = 64 }: { size?: number }) {
  return (
    <svg viewBox="0 0 52 52" width={size} height={size} aria-hidden="true" className="anim-pop">
      <circle cx="26" cy="26" r="24" fill="hsl(var(--success) / .12)" />
      <circle cx="26" cy="26" r="24" fill="none" stroke="hsl(var(--success))" strokeWidth="2.5" strokeDasharray="151" strokeDashoffset="151" style={{ animation: "draw .6s .1s ease-out forwards" }} />
      <path d="M15 27 l8 8 l15 -17" fill="none" stroke="hsl(var(--success))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="40" strokeDashoffset="40" style={{ animation: "draw .45s .55s ease-out forwards" }} />
    </svg>
  );
}
