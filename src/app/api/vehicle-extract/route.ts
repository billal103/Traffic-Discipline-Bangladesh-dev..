import { NextResponse } from "next/server";

// Reads vehicle details (type, plate, colour, operator name painted on the
// vehicle) from an evidence photo using Google Gemini. The API key stays
// on the server (GEMINI_API_KEY). The result only pre-fills optional form
// fields — the reporter reviews/edits before submitting.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 6 * 1024 * 1024;
// Primary model is configurable; if Google retires it (404) we fall back to
// the lighter, longer-lived model. Avoid the "-latest" aliases: they point at
// slow thinking models (30-40s per photo).
const MODELS = [process.env.GEMINI_MODEL || "gemini-3-flash-preview", "gemini-3.5-flash-lite"];

// Tiny in-memory limiter so an open (anonymous) endpoint can't burn the key.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) hits.delete(hits.keys().next().value as string);
  return recent.length > 10;
}

const PROMPT = `You are reading a photo of a road vehicle submitted with a traffic-violation report in Bangladesh.
Extract ONLY what is actually visible. If something is not visible or unreadable, return an empty string — never guess.
- vehicleType: one short English label, e.g. Bus, Private Car, Motorcycle, CNG, Truck, Pickup, Microbus, Rickshaw, Ambulance.
- vehicleRegistration: the number plate exactly as printed, in the usual Bangladeshi form, e.g. "DHAKA METRO GA 12-3456". Transliterate Bangla plate text to English capitals (ঢাকা মেট্রো → DHAKA METRO). If only part is legible, return the legible part.
- vehicleColor: the main body colour, one plain English word (White, Red, Green, Blue, Black, Yellow, Silver, Grey, Orange...).
- vehicleOwnerVisibleName: company / operator / transport name painted or printed on the vehicle body (e.g. a bus company name). Not the plate.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    vehicleType: { type: "STRING" },
    vehicleRegistration: { type: "STRING" },
    vehicleColor: { type: "STRING" },
    vehicleOwnerVisibleName: { type: "STRING" },
  },
  required: ["vehicleType", "vehicleRegistration", "vehicleColor", "vehicleOwnerVisibleName"],
};

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "Gemini is not configured on this server (GEMINI_API_KEY missing)." }, { status: 503 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) {
    return NextResponse.json({ error: "Too many requests. Please wait a minute and try again." }, { status: 429 });
  }

  let image: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("image");
    if (f instanceof File) image = f;
  } catch {
    /* fallthrough */
  }
  if (!image) return NextResponse.json({ error: "No image was sent." }, { status: 400 });
  if (!image.type.startsWith("image/")) return NextResponse.json({ error: "Only image files are supported." }, { status: 415 });
  if (image.size > MAX_BYTES) return NextResponse.json({ error: "Image is too large." }, { status: 413 });

  const data = Buffer.from(await image.arrayBuffer()).toString("base64");

  const body = JSON.stringify({
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: image.type, data } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
  });

  let res: Response | null = null;
  for (const model of MODELS) {
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      return NextResponse.json({ error: "Could not reach Gemini. Please try again." }, { status: 502 });
    }
    if (res.status !== 404) break;
  }
  if (!res) return NextResponse.json({ error: "Could not reach Gemini." }, { status: 502 });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    console.error("[vehicle-extract] Gemini error", res.status, body?.error?.message);
    return NextResponse.json({ error: `Gemini returned an error (${res.status}).` }, { status: 502 });
  }

  const json = await res.json();
  const text: string = (json?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Gemini returned an unreadable answer." }, { status: 502 });
  }

  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return NextResponse.json({
    fields: {
      vehicleType: s(parsed.vehicleType, 60),
      vehicleRegistration: s(parsed.vehicleRegistration, 40).toUpperCase(),
      vehicleColor: s(parsed.vehicleColor, 30),
      vehicleOwnerVisibleName: s(parsed.vehicleOwnerVisibleName, 80),
    },
  });
}
