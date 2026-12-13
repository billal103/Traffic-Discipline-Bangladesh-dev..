import { describe, expect, it, vi, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { minutesUntilReportable, plateDigits, rememberReport } from "@/lib/duplicate-guard";

const rpcMissing = { rpc: async () => ({ data: null, error: { message: "function not found" } }) } as unknown as SupabaseClient;
const rpcSays = (n: number) => ({ rpc: async () => ({ data: n, error: null }) }) as unknown as SupabaseClient;

afterEach(() => vi.useRealTimers());

describe("duplicate guard", () => {
  it("reads the serial number in either script", () => {
    expect(plateDigits("Dhaka Metro-GA 12-3456")).toBe("123456");
    expect(plateDigits("ঢাকা মেট্রো-গ ১২-৩৪৫৬")).toBe("123456");
  });

  it("uses the database answer when the function exists", async () => {
    expect(await minutesUntilReportable(rpcSays(37), "DHAKA METRO GA 12-3456", 23.76, 90.43)).toBe(37);
    expect(await minutesUntilReportable(rpcSays(0), "DHAKA METRO GA 12-3456", 23.9, 90.9)).toBe(0);
  });

  it("ignores reports with no usable plate or location", async () => {
    expect(await minutesUntilReportable(rpcSays(50), "", 23.7, 90.4)).toBe(0);
    expect(await minutesUntilReportable(rpcSays(50), "AB", 23.7, 90.4)).toBe(0);
    expect(await minutesUntilReportable(rpcSays(50), "DHAKA GA 1234", null, null)).toBe(0);
  });

  it("falls back to the in-memory guard: same plate + place blocked for an hour", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T10:00:00Z"));
    rememberReport("KHULNA METRO-BA 11-0942", 23.71468, 90.40847);

    // same vehicle, ~40 m away, formatted differently → blocked
    expect(await minutesUntilReportable(rpcMissing, "khulna metro ba 11 0942", 23.71490, 90.40870)).toBe(60);
    // one digit misread, or the city spelled differently → still blocked
    expect(await minutesUntilReportable(rpcMissing, "KHULNA METRO-BA 11-0142", 23.71468, 90.40847)).toBe(60);
    expect(await minutesUntilReportable(rpcMissing, "11-0942", 23.71468, 90.40847)).toBe(60);
    // two digits differ → another vehicle
    expect(await minutesUntilReportable(rpcMissing, "KHULNA METRO-BA 11-0143", 23.71468, 90.40847)).toBe(0);
    // same vehicle but ~5 km away → allowed
    expect(await minutesUntilReportable(rpcMissing, "KHULNA METRO-BA 11-0942", 23.76, 90.43)).toBe(0);
    // different vehicle, same place → allowed
    expect(await minutesUntilReportable(rpcMissing, "DHAKA METRO GA 12-3456", 23.71468, 90.40847)).toBe(0);

    vi.setSystemTime(new Date("2026-12-13T10:30:00Z"));
    expect(await minutesUntilReportable(rpcMissing, "KHULNA METRO-BA 11-0942", 23.71468, 90.40847)).toBe(30);

    vi.setSystemTime(new Date("2026-12-13T11:00:01Z"));
    expect(await minutesUntilReportable(rpcMissing, "KHULNA METRO-BA 11-0942", 23.71468, 90.40847)).toBe(0);
  });
});
