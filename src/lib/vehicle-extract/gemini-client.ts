import type { ExtractResult } from "./types";
import { cropPlate, prepareImage } from "./prepare-image";
import { decidePlate } from "./plate";

// Client helper: sends the (downscaled) photo to our own API route, which
// holds the Gemini key. The key is never exposed to the browser.
async function ask(image: Blob, mode?: "plate") {
  const form = new FormData();
  form.append("image", image, "evidence.jpg");
  if (mode) form.append("mode", mode);
  const res = await fetch("/api/vehicle-extract", { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error ?? `Gemini request failed (${res.status}).`);
  return json;
}

/** plateVerified is true only when two separate reads of the plate agree. */
export async function extractWithGemini(file: File): Promise<ExtractResult & { plateVerified: boolean }> {
  const full = await ask(await prepareImage(file));
  let plate: string = full.fields.vehicleRegistration;
  let plateVerified = false;
  if (full.plateBox) {
    try {
      const zoom = await ask(await cropPlate(file, full.plateBox), "plate");
      const decided = decidePlate(full.plateText, zoom.plateText);
      plate = decided.plate;
      plateVerified = decided.verified;
    } catch {
      // Second read unavailable: keep the first one, unverified.
    }
  }
  return { fields: { ...full.fields, vehicleRegistration: plate }, confidence: full.confidence, plateVerified };
}
