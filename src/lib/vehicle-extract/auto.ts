import type { ExtractResult } from "./types";
import { extractWithGemini } from "./gemini-client";
import { extractWithInternalOcr } from "./internal-ocr";
import { mergeResults, type Merged } from "./merge";

export type AutoResult = Merged & {
  errors: { gemini?: string; ocr?: string };
  /** A plate that was read but not confirmed: shown to the reporter, never filled in. */
  plateSuggestion: string;
};

// Runs both readers at the same time, then keeps whichever is more
// accurate for each field. If one fails (e.g. Gemini is overloaded) the
// other still fills the form.
export async function extractBest(file: File, onProgress?: (pct: number) => void): Promise<AutoResult> {
  const [g, o] = await Promise.allSettled([extractWithGemini(file), extractWithInternalOcr(file, onProgress)]);
  const errors: AutoResult["errors"] = {};
  const gemini: (ExtractResult & { plateVerified: boolean }) | null = g.status === "fulfilled" ? g.value : null;
  const ocr: ExtractResult | null = o.status === "fulfilled" ? o.value : null;
  if (g.status === "rejected") errors.gemini = g.reason instanceof Error ? g.reason.message : "failed";
  if (o.status === "rejected") errors.ocr = o.reason instanceof Error ? o.reason.message : "failed";
  const merged = mergeResults(gemini, ocr);
  // A wrong plate could accuse an innocent owner, so only a confirmed one is filled in.
  const confirmed = !!gemini?.plateVerified && merged.fields.vehicleRegistration.includes(gemini.fields.vehicleRegistration);
  let plateSuggestion = "";
  if (confirmed) {
    merged.fields.vehicleRegistration = gemini.fields.vehicleRegistration;
  } else {
    plateSuggestion = merged.fields.vehicleRegistration;
    merged.fields.vehicleRegistration = "";
    delete merged.sources.vehicleRegistration;
  }
  return { ...merged, errors, plateSuggestion };
}
