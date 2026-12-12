import { NextResponse } from "next/server";

// Approximate location from the visitor's network address. Used only as a
// fallback when the browser can't (or won't) share a precise GPS position, so
// the report map still starts near the reporter instead of on a default city.
//   1. Hosting-provided geo headers (Vercel) — nothing leaves our server.
//   2. Otherwise a lookup against ipwho.is for the caller's IP.
// Only results inside Bangladesh are returned; the pin stays adjustable.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) hits.delete(hits.keys().next().value as string);
  return recent.length > 12;
}

const isPrivate = (ip: string) =>
  !ip || ip === "::1" || ip === "local" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|fc|fd|fe80)/i.test(ip);

const inBangladesh = (lat: number, lon: number) => lat >= 20.5 && lat <= 26.7 && lon >= 88 && lon <= 92.8;

export async function GET(req: Request) {
  const h = req.headers;
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const headers = { "Cache-Control": "no-store" };

  const vLat = Number(h.get("x-vercel-ip-latitude"));
  const vLon = Number(h.get("x-vercel-ip-longitude"));
  if (Number.isFinite(vLat) && Number.isFinite(vLon) && (vLat || vLon)) {
    if (inBangladesh(vLat, vLon)) return NextResponse.json({ lat: vLat, lon: vLon, source: "edge" }, { headers });
    return NextResponse.json({ error: "Outside Bangladesh" }, { status: 404, headers });
  }

  try {
    // Local dev has no public client IP: let the service use the caller's own.
    const url = isPrivate(ip) ? "https://ipwho.is/" : `https://ipwho.is/${encodeURIComponent(ip)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500), cache: "no-store" });
    const data = (await res.json()) as { success?: boolean; latitude?: number; longitude?: number };
    if (data.success && typeof data.latitude === "number" && typeof data.longitude === "number" && inBangladesh(data.latitude, data.longitude)) {
      return NextResponse.json({ lat: data.latitude, lon: data.longitude, source: "ip" }, { headers });
    }
  } catch {
    /* fall through */
  }
  return NextResponse.json({ error: "Unavailable" }, { status: 404, headers });
}
