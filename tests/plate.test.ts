import { describe, expect, it } from "vitest";
import { decidePlate, parsePlate } from "@/lib/vehicle-extract/plate";

describe("parsePlate", () => {
  it("reads a metro plate written in Bangla", () => {
    expect(parsePlate("ঢাকা মেট্রো-গ\n২৬-১৩০৫")).toEqual({ text: "DHAKA METRO GA 26-1305", complete: true });
  });
  it("reads a district plate", () => {
    expect(parsePlate("ভোলা-শ ১১-০০০৫")).toEqual({ text: "BHOLA SHA 11-0005", complete: true });
  });
  it("handles both encodings of য়", () => {
    expect(parsePlate("নারায়ণগঞ্জ-শ ১১-০০৩০").text).toBe("NARAYANGANJ SHA 11-0030");
  });
  it("reads army plates", () => {
    expect(parsePlate("↑০৮২৬০৪")).toEqual({ text: "ARMY 082604", complete: true });
  });
  it("never calls a partial or unclear plate complete", () => {
    expect(parsePlate("ঢাকা মেট্রো").complete).toBe(false);
    expect(parsePlate("ঢাকা মেট্রো-গ ২৬-১৩?৫").complete).toBe(false);
    expect(parsePlate("ঢাকা মেট্রো-গ ২৬-১৩০৫৭").complete).toBe(false);
  });
});

describe("decidePlate", () => {
  it("verifies only when both readings match", () => {
    expect(decidePlate("ঢাকা মেট্রো-ছ ৭১-২২৩০", "ঢাকা মেট্রো-ছ ৭১-২২৩০").verified).toBe(true);
    expect(decidePlate("ঢাকা মেট্রো-ছ ৭১-২১৩০", "ঢাকা মেট্রো-ছ ৭১-২২৩০")).toEqual({ plate: "DHAKA METRO CHHA 71-2230", verified: false });
  });
});
