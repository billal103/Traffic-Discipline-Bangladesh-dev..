import type { ExtractResult, ExtractSource, FieldConfidence, VehicleFields } from "./types";
import { EMPTY_VEHICLE_FIELDS, VEHICLE_FIELD_KEYS } from "./types";

// Gemini was clearly the more accurate reader in testing on real
// Bangladeshi vehicle photos, so it gets a head start; the built-in OCR
// wins a field only when it is meaningfully more confident than Gemini
// (e.g. Gemini unsure or empty).
const GEMINI_PRIOR = 1.2;

const norm = (v: string) => v.toUpperCase().replace(/[^A-Z0-9\u0980-\u09FF]/g, "");

// Plates: if one reading just contains the other ("13-2826" inside
// "DHAKA METRO CHA 13-2826") they agree, and we keep the fuller one.
function plateAgrees(a: string, b: string) {
  const na = norm(a);
  const nb = norm(b);
  return na.includes(nb) || nb.includes(na);
}

export type Merged = {
  fields: VehicleFields;
  sources: Partial<Record<keyof VehicleFields, ExtractSource>>;
};

export function mergeResults(gemini: ExtractResult | null, ocr: ExtractResult | null): Merged {
  const fields: VehicleFields = { ...EMPTY_VEHICLE_FIELDS };
  const sources: Merged["sources"] = {};

  for (const k of VEHICLE_FIELD_KEYS) {
    const g = gemini?.fields[k]?.trim() ?? "";
    const o = ocr?.fields[k]?.trim() ?? "";
    const gc = (gemini?.confidence as FieldConfidence | undefined)?.[k] ?? 0.8;
    const oc = (ocr?.confidence as FieldConfidence | undefined)?.[k] ?? 0.5;

    if (g && !o) {
      fields[k] = g;
      sources[k] = "Gemini";
    } else if (o && !g) {
      fields[k] = o;
      sources[k] = "OCR";
    } else if (g && o) {
      const agree = k === "vehicleRegistration" ? plateAgrees(g, o) : norm(g) === norm(o);
      if (agree) {
        // Both readers saw the same thing: keep the longer/more complete form.
        fields[k] = norm(o).length > norm(g).length ? o : g;
        sources[k] = "Gemini + OCR";
      } else if (gc * GEMINI_PRIOR >= oc) {
        fields[k] = g;
        sources[k] = "Gemini";
      } else {
        fields[k] = o;
        sources[k] = "OCR";
      }
    }
  }
  return { fields, sources };
}
