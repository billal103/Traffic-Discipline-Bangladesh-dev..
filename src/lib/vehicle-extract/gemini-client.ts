import type { ExtractResult } from "./types";
import { prepareImage } from "./prepare-image";

// Client helper: sends the (downscaled) photo to our own API route, which
// holds the Gemini key. The key is never exposed to the browser.
export async function extractWithGemini(file: File): Promise<ExtractResult> {
  const blob = await prepareImage(file);
  const form = new FormData();
  form.append("image", blob, "evidence.jpg");
  const res = await fetch("/api/vehicle-extract", { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error ?? `Gemini request failed (${res.status}).`);
  return { fields: json.fields, confidence: json.confidence };
}
