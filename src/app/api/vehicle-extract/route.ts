import { NextResponse } from "next/server";
import { parsePlate } from "@/lib/vehicle-extract/plate";

// Reads vehicle details (type, plate, colour, operator name painted on the
// vehicle) from an evidence photo using Google Gemini. The API key stays
// on the server (GEMINI_API_KEY). The result only pre-fills optional form
// fields — the reporter reviews/edits before submitting.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 6 * 1024 * 1024;
// Primary model is configurable. When it is overloaded (503/429), slow, or
// retired (404) we retry briefly and then fall back to the next model, so
// one busy model never breaks autofill. Avoid the "-latest" aliases: they
// point at slow thinking models (30-40s per photo).
const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];
const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const ATTEMPTS_PER_MODEL = 2;
const BUDGET_MS = 50_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Tiny in-memory limiter so an open (anonymous) endpoint can't burn the key.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) hits.delete(hits.keys().next().value as string);
  return recent.length > 20; // each photo takes two reads
}

const PROMPT = `You are reading a photo of a road vehicle submitted with a traffic-violation report in Bangladesh.
Extract ONLY what is actually visible. If something is not visible or unreadable, return an empty string — never guess.
- vehicleType: one short English label, e.g. Bus, Private Car, Motorcycle, CNG, Truck, Pickup, Microbus, Rickshaw, Ambulance.
- plateText: the number plate copied exactly as painted, in its own script and digits (e.g. "ঢাকা মেট্রো-গ ১২-৩৪৫৬"). Do not translate. Write ? for any character you cannot read.
- plateBox: where the number plate is, as [ymin, xmin, ymax, xmax] on a 0-1000 scale; an empty list if no plate is visible.
- vehicleColor: the main body colour, one plain English word (White, Red, Green, Blue, Black, Yellow, Silver, Grey, Orange...).
- vehicleOwnerVisibleName: company / operator / transport name painted or printed on the vehicle body (e.g. a bus company name). Not the plate.
- confidence: for vehicleType, vehicleRegistration (the plate), vehicleColor and vehicleOwnerVisibleName, a number from 0 to 1 for how sure you are of what you returned (0 when the field is empty). Be honest and conservative: a blurry or partly hidden plate is below 0.5.`;

// Second read: a close-up of just the plate, cut from the original photo.
const PLATE_PROMPT = `This is a close-up of a Bangladeshi vehicle number plate. Copy it exactly as painted, in its own script and digits (e.g. "ঢাকা মেট্রো-গ ১২-৩৪৫৬", or "↑১২৩৪৫৬" for an army vehicle). Do not translate and do not guess: write ? for any character you cannot read. Return an empty string if there is no plate.`;
const PLATE_SCHEMA = { type: "OBJECT", properties: { plateText: { type: "STRING" } }, required: ["plateText"] };

const NUM = { type: "NUMBER" };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    vehicleType: { type: "STRING" },
    plateText: { type: "STRING" },
    plateBox: { type: "ARRAY", items: { type: "NUMBER" } },
    vehicleColor: { type: "STRING" },
    vehicleOwnerVisibleName: { type: "STRING" },
    confidence: {
      type: "OBJECT",
      properties: { vehicleType: NUM, vehicleRegistration: NUM, vehicleColor: NUM, vehicleOwnerVisibleName: NUM },
      required: ["vehicleType", "vehicleRegistration", "vehicleColor", "vehicleOwnerVisibleName"],
    },
  },
  required: ["vehicleType", "plateText", "plateBox", "vehicleColor", "vehicleOwnerVisibleName", "confidence"],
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
  let plateOnly = false;
  try {
    const form = await req.formData();
    const f = form.get("image");
    if (f instanceof File) image = f;
    plateOnly = form.get("mode") === "plate";
  } catch {
    /* fallthrough */
  }
  if (!image) return NextResponse.json({ error: "No image was sent." }, { status: 400 });
  if (!image.type.startsWith("image/")) return NextResponse.json({ error: "Only image files are supported." }, { status: 415 });
  if (image.size > MAX_BYTES) return NextResponse.json({ error: "Image is too large." }, { status: 413 });

  const data = Buffer.from(await image.arrayBuffer()).toString("base64");

  const body = JSON.stringify({
    contents: [{ parts: [{ text: plateOnly ? PLATE_PROMPT : PROMPT }, { inline_data: { mime_type: image.type, data } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: plateOnly ? PLATE_SCHEMA : SCHEMA, temperature: 0 },
  });

  const started = Date.now();
  let res: Response | null = null;
  let lastStatus = 0;
  // The close-up is read well by the fast model, which is also the one that stays available.
  const models = plateOnly ? ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] : MODELS;
  outer: for (const model of models) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_MODEL; attempt++) {
      if (Date.now() - started > BUDGET_MS) break outer;
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body,
          signal: AbortSignal.timeout(15_000),
        });
        lastStatus = r.status;
        if (r.ok) {
          res = r;
          break outer;
        }
        const errBody = await r.json().catch(() => null);
        console.error("[vehicle-extract]", model, r.status, errBody?.error?.message);
        if (r.status === 404) continue outer; // model gone: next model
        if (!RETRYABLE.has(r.status)) break outer; // 400/401/403: retrying won't help
        await sleep(700 * (attempt + 1)); // overloaded: brief backoff, retry
      } catch (e) {
        console.error("[vehicle-extract]", model, "network/timeout", e instanceof Error ? e.message : e);
        lastStatus = 504;
        continue outer; // slow/unreachable model: switch models instead of waiting again
      }
    }
  }
  if (!res) {
    return NextResponse.json(
      { error: lastStatus === 503 || lastStatus === 429 ? "Gemini is busy right now." : `Gemini returned an error (${lastStatus || "no response"}).` },
      { status: 502 }
    );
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
  const plateText = s(parsed.plateText, 60);
  if (plateOnly) return NextResponse.json({ plateText });
  const box = Array.isArray(parsed.plateBox) ? parsed.plateBox.map(Number) : [];
  const plateBox = box.length === 4 && box.every((n) => n >= 0 && n <= 1000) && box[2] > box[0] && box[3] > box[1] ? box : null;
  const conf = (v: unknown, hasValue: boolean) => {
    const n = typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7;
    return hasValue ? n : 0;
  };
  const c = (parsed.confidence ?? {}) as Record<string, unknown>;
  const fields = {
    vehicleType: s(parsed.vehicleType, 60),
    vehicleRegistration: parsePlate(plateText).text,
    vehicleColor: s(parsed.vehicleColor, 30),
    vehicleOwnerVisibleName: s(parsed.vehicleOwnerVisibleName, 80),
  };
  return NextResponse.json({
    plateText,
    plateBox,
    fields,
    confidence: {
      vehicleType: conf(c.vehicleType, !!fields.vehicleType),
      vehicleRegistration: conf(c.vehicleRegistration, !!fields.vehicleRegistration),
      vehicleColor: conf(c.vehicleColor, !!fields.vehicleColor),
      vehicleOwnerVisibleName: conf(c.vehicleOwnerVisibleName, !!fields.vehicleOwnerVisibleName),
    },
  });
}
