/**
 * One report per vehicle + place per hour.
 *
 * A second report for the same number plate within RADIUS_M of an earlier
 * one, inside WINDOW_MINUTES, is refused — whoever files it. The
 * authoritative check is the `recent_duplicate_report` SQL function
 * (supabase/011_duplicate_report_guard.sql), because anonymous reports
 * are invisible to RLS. If that function isn't installed yet we fall back
 * to an in-process list so local dev still behaves; on serverless the
 * migration is required for the guard to hold across instances.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const DUPLICATE_WINDOW_MINUTES = 60;
export const DUPLICATE_RADIUS_M = 150;

type Recent = { digits: string; lat: number; lng: number; at: number };
const recent: Recent[] = [];

/**
 * The serial number of a plate (last 6 digits, Bangla digits included).
 * City and letter parts are ignored: the photo readers spell them
 * differently from one scan to the next.
 */
export function plateDigits(raw: string | null | undefined): string {
  return (raw ?? "")
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[^0-9]/g, "")
    .slice(-6);
}

/** Same vehicle if the serials differ in at most one digit (a common misread). */
export function samePlate(a: string, b: string) {
  if (a.length < 4 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
  return diff <= 1;
}

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const dy = (aLat - bLat) * 111_320;
  const dx = (aLng - bLng) * 111_320 * Math.cos((aLat * Math.PI) / 180);
  return Math.sqrt(dx * dx + dy * dy);
}

function checkMemory(digits: string, lat: number, lng: number): number {
  const now = Date.now();
  const windowMs = DUPLICATE_WINDOW_MINUTES * 60_000;
  for (let i = recent.length - 1; i >= 0; i--) if (now - recent[i].at >= windowMs) recent.splice(i, 1);
  let oldest = Infinity;
  for (const r of recent) {
    if (samePlate(r.digits, digits) && metersBetween(r.lat, r.lng, lat, lng) <= DUPLICATE_RADIUS_M) oldest = Math.min(oldest, r.at);
  }
  return Number.isFinite(oldest) ? Math.max(1, Math.ceil((oldest + windowMs - now) / 60_000)) : 0;
}

/** Remember a just-filed report (fallback store only). */
export function rememberReport(plateRaw: string | undefined, lat: number | null, lng: number | null) {
  const digits = plateDigits(plateRaw);
  if (digits.length < 4 || lat == null || lng == null) return;
  recent.push({ digits, lat, lng, at: Date.now() });
}

/** Minutes until the same vehicle+place can be reported again; 0 = free to report. */
export async function minutesUntilReportable(
  supabase: SupabaseClient,
  plateRaw: string | undefined,
  lat: number | null,
  lng: number | null
): Promise<number> {
  const digits = plateDigits(plateRaw);
  if (digits.length < 4 || lat == null || lng == null) return 0;

  const logged = (result: number) => {
    if (process.env.NODE_ENV === "development") {
      console.info(`[duplicate-guard] serial=${digits} at ${lat.toFixed(5)},${lng.toFixed(5)} -> wait ${result} min`);
    }
    return result;
  };

  const { data, error } = await supabase.rpc("recent_duplicate_report", {
    p_plate: digits,
    p_latitude: lat,
    p_longitude: lng,
    p_window_minutes: DUPLICATE_WINDOW_MINUTES,
    p_radius_m: DUPLICATE_RADIUS_M,
  });
  if (error) {
    console.warn("recent_duplicate_report unavailable, using in-memory guard:", error.message);
    return logged(checkMemory(digits, lat, lng));
  }
  const minutes = typeof data === "number" ? data : 0;
  return logged(Math.max(minutes, checkMemory(digits, lat, lng)));
}

export function duplicateMessage(minutes: number, lang: "en" | "bn" = "en") {
  return lang === "bn"
    ? `এই গাড়ির (একই নম্বর প্লেট) একই স্থানে গত ১ ঘণ্টার মধ্যে একটি রিপোর্ট জমা হয়েছে। প্রায় ${minutes} মিনিট পর আবার চেষ্টা করুন।`
    : `A report for this vehicle at this location was already filed within the last hour. You can report it again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
