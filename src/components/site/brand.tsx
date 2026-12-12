/** TRAFFIX mark + wordmark (shared by header, footer and auth screens). */
export function BrandMark({ size = 36, dark = false }: { size?: number; dark?: boolean }) {
  const base = dark ? "#1A222D" : "#0F141B";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="TRAFFIX mark">
      <rect x="4" y="4" width="92" height="92" rx="22" fill={base} stroke={dark ? "#2B3644" : undefined} strokeWidth={dark ? 1.5 : undefined} />
      <line x1="27" y1="27" x2="73" y2="73" stroke="#FFFFFF" strokeWidth="13" strokeLinecap="round" />
      <line x1="38" y1="62" x2="62" y2="38" stroke={base} strokeWidth="22" />
      <line x1="27" y1="73" x2="42" y2="58" stroke="#FF5A5F" strokeWidth="13" strokeLinecap="round" />
      <line x1="73" y1="27" x2="58" y2="42" stroke="#19B36B" strokeWidth="13" strokeLinecap="round" />
      <line x1="42" y1="58" x2="58" y2="42" stroke="#F5A524" strokeWidth="13" />
    </svg>
  );
}

export function BrandLogo({ size = 36, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark size={size} dark={light} />
      <span
        className="font-display font-bold leading-none tracking-[-0.025em]"
        style={{ fontSize: Math.round(size * 0.62), color: light ? "#fff" : "#0F141B" }}
      >
        TRAFFIX
      </span>
    </span>
  );
}
