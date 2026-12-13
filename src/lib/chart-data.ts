/** Merge labels that differ only in case or spacing ("bus" and "Bus"). */
export function mergeByName(rows: { name: string; count: number }[]) {
  const merged = new Map<string, { name: string; count: number }>();
  for (const row of rows) {
    const clean = (row.name ?? "").trim().replace(/\s+/g, " ") || "Unspecified";
    const key = clean.toLowerCase();
    const hit = merged.get(key);
    if (hit) hit.count += row.count;
    else merged.set(key, { name: clean.charAt(0).toUpperCase() + clean.slice(1), count: row.count });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count);
}

/** Give every horizontal bar enough room for its label. */
export function barChartHeight(rows: number, min = 280) {
  return Math.max(min, rows * 34 + 40);
}
