import { describe, it, expect } from "vitest";
import { mergeResults } from "@/lib/vehicle-extract/merge";
import type { ExtractResult } from "@/lib/vehicle-extract/types";

const res = (
  fields: Partial<ExtractResult["fields"]>,
  conf: Partial<ExtractResult["confidence"]> = {}
): ExtractResult => ({
  fields: { vehicleType: "", vehicleRegistration: "", vehicleColor: "", vehicleOwnerVisibleName: "", ...fields },
  confidence: { vehicleType: 0, vehicleRegistration: 0, vehicleColor: 0, vehicleOwnerVisibleName: 0, ...conf },
});

describe("mergeResults", () => {
  it("uses the only reader that found a value", () => {
    const g = res({ vehicleType: "Bus" }, { vehicleType: 0.9 });
    const o = res({ vehicleRegistration: "13-2826" }, { vehicleRegistration: 0.55 });
    const m = mergeResults(g, o);
    expect(m.fields.vehicleType).toBe("Bus");
    expect(m.sources.vehicleType).toBe("Gemini");
    expect(m.fields.vehicleRegistration).toBe("13-2826");
    expect(m.sources.vehicleRegistration).toBe("OCR");
  });

  it("keeps the fuller plate when both readers agree on it", () => {
    const g = res({ vehicleRegistration: "DHAKA METRO CHA 13-2826" }, { vehicleRegistration: 0.9 });
    const o = res({ vehicleRegistration: "13-2826" }, { vehicleRegistration: 0.55 });
    const m = mergeResults(g, o);
    expect(m.fields.vehicleRegistration).toBe("DHAKA METRO CHA 13-2826");
    expect(m.sources.vehicleRegistration).toBe("Gemini + OCR");
  });

  it("prefers Gemini on a conflict unless the OCR is clearly more confident", () => {
    const g = res({ vehicleColor: "Blue" }, { vehicleColor: 0.8 });
    const o = res({ vehicleColor: "Grey" }, { vehicleColor: 0.45 });
    expect(mergeResults(g, o).fields.vehicleColor).toBe("Blue");

    const gLow = res({ vehicleRegistration: "DHAKA METRO GA 11-0000" }, { vehicleRegistration: 0.3 });
    const oHigh = res({ vehicleRegistration: "DHAKA METRO GA 12-3456" }, { vehicleRegistration: 0.8 });
    const m = mergeResults(gLow, oHigh);
    expect(m.fields.vehicleRegistration).toBe("DHAKA METRO GA 12-3456");
    expect(m.sources.vehicleRegistration).toBe("OCR");
  });

  it("works when one reader failed entirely", () => {
    const o = res({ vehicleOwnerVisibleName: "SHYAMOLI PARIBAHAN" }, { vehicleOwnerVisibleName: 0.65 });
    expect(mergeResults(null, o).fields.vehicleOwnerVisibleName).toBe("SHYAMOLI PARIBAHAN");
    expect(mergeResults(null, null).fields.vehicleType).toBe("");
  });
});
