import type { ExtractResult, FieldConfidence, VehicleFields } from "./types";
import { EMPTY_VEHICLE_FIELDS } from "./types";
import { prepareImage } from "./prepare-image";

// Built-in extractor: runs Tesseract OCR in the browser (no server, no API
// key, the photo never leaves the device). It is text-based, so it is good
// at the plate and painted names, and only rough on type/colour.

const COLORS: [string, [number, number, number]][] = [
  ["White", [235, 235, 235]],
  ["Black", [25, 25, 25]],
  ["Grey", [128, 128, 128]],
  ["Silver", [190, 192, 196]],
  ["Red", [190, 30, 35]],
  ["Orange", [235, 120, 25]],
  ["Yellow", [235, 200, 35]],
  ["Green", [30, 130, 60]],
  ["Blue", [35, 80, 170]],
  ["Brown", [110, 70, 40]],
];

const TYPE_KEYWORDS: [RegExp, string][] = [
  [/\bCNG\b|\bAUTO\s?RICKSHAW\b/i, "CNG"],
  [/\bAMBULANCE\b/i, "Ambulance"],
  [/পরিবহন|\bPARIBAHAN\b|\bTRANSPORT\b|\bBUS\b|\bEXPRESS\b/i, "Bus"],
  [/\bTRUCK\b|\bLORRY\b|\bCARGO\b/i, "Truck"],
  [/\bPICK\s?-?UP\b/i, "Pickup"],
];

const PLATE_FULL = /([A-Z]{3,12}(?:\s+METRO)?)\s+([A-Z]{1,3})\s*[-–—]?\s*(\d{2})\s*[-–—.]?\s*(\d{4})/;
const PLATE_NUMS = /\b(\d{2})\s*[-–—.]\s*(\d{4})\b/;

function nearestColor(rgb: [number, number, number]) {
  let best = COLORS[0][0];
  let bestD = Infinity;
  for (const [name, c] of COLORS) {
    const d = (rgb[0] - c[0]) ** 2 + (rgb[1] - c[1]) ** 2 + (rgb[2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

// Rough body colour: the most common named colour in the centre of the
// frame, where the vehicle usually is. A histogram (not an average) so a
// red bus on a blue sky reads "Red", not a muddy grey mix. Good enough to
// pre-fill; the reporter can correct it.
async function guessColor(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "";
  ctx.drawImage(bmp, bmp.width * 0.2, bmp.height * 0.2, bmp.width * 0.6, bmp.height * 0.6, 0, 0, size, size);
  bmp.close();
  const px = ctx.getImageData(0, 0, size, size).data;
  const counts = new Map<string, number>();
  for (let i = 0; i < px.length; i += 4) {
    const name = nearestColor([px[i], px[i + 1], px[i + 2]]);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  let best = "";
  let bestN = 0;
  for (const [name, n] of counts) {
    if (n > bestN) {
      best = name;
      bestN = n;
    }
  }
  // Only claim a colour when one clearly dominates; a wrong pre-fill is
  // worse than an empty field.
  return bestN / (size * size) >= 0.4 ? best : "";
}

// High-contrast greyscale copy: plates (dark text on a light plate) read
// far better once the colour of the body/background is removed.
async function toHighContrast(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return blob;
  ctx.filter = "grayscale(1) contrast(1.8) brightness(1.05)";
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? blob), "image/png"));
}

// ── Bangla plates ──────────────────────────────────────────────────────
// Real Bangladeshi plates are in Bangla script ("ঢাকা মেট্রো-চ ১৩-২৮২৮"), so
// an English-only OCR never sees them. We read them with the Bangla model
// and transliterate to the English form the form field expects.
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toAsciiDigits = (v: string) => v.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

const BN_CITIES: [string, string][] = [
  ["ঢাকা", "DHAKA"], ["চট্টগ্রাম", "CHATTOGRAM"], ["খুলনা", "KHULNA"], ["রাজশাহী", "RAJSHAHI"],
  ["সিলেট", "SYLHET"], ["বরিশাল", "BARISHAL"], ["রংপুর", "RANGPUR"], ["ময়মনসিংহ", "MYMENSINGH"],
  ["কুমিল্লা", "CUMILLA"], ["গাজীপুর", "GAZIPUR"], ["নারায়ণগঞ্জ", "NARAYANGANJ"], ["বগুড়া", "BOGURA"],
  ["যশোর", "JASHORE"], ["ফরিদপুর", "FARIDPUR"], ["টাঙ্গাইল", "TANGAIL"], ["কক্সবাজার", "COX'S BAZAR"],
  ["দিনাজপুর", "DINAJPUR"], ["নোয়াখালী", "NOAKHALI"], ["কুষ্টিয়া", "KUSHTIA"], ["পাবনা", "PABNA"],
  ["সিরাজগঞ্জ", "SIRAJGANJ"], ["জামালপুর", "JAMALPUR"], ["নরসিংদী", "NARSINGDI"], ["মানিকগঞ্জ", "MANIKGANJ"],
];
const BN_LETTERS: Record<string, string> = {
  ক: "KA", খ: "KHA", গ: "GA", ঘ: "GHA", ঙ: "NGA", চ: "CHA", ছ: "CHHA", জ: "JA", ঝ: "JHA",
  ট: "TA", ঠ: "THA", ড: "DA", ঢ: "DHA", ত: "TA", থ: "THA", দ: "DA", ধ: "DHA", ন: "NA",
  প: "PA", ফ: "PHA", ব: "BA", ভ: "BHA", ম: "MA", য: "YA", র: "RA", ল: "LA", শ: "SHA", স: "SA", হ: "HA",
};
// Plates are two-line: "ঢাকা মেট্রো-চ" over "১৩-২৮২৮". We anchor on the
// digit group (the part OCR reads most reliably), then take the class
// letter and city only if they sit right before it as "-<letter>". A
// guessed letter would be a confidently wrong plate, so if it's not
// clearly there we return just the digits.
const BN_DIGITS_RE = /([০-৯0-9]{2})\s*[-–—]\s*([০-৯0-9]{4})/u;

function parseBanglaPlate(text: string): string {
  const flat = text.replace(/\r?\n/g, " ");
  const m = BN_DIGITS_RE.exec(flat);
  if (!m) return "";
  const digits = `${toAsciiDigits(m[1])}-${toAsciiDigits(m[2])}`;
  const head = flat.slice(Math.max(0, m.index - 60), m.index);
  const letterMatch = head.match(/[-–—]\s*([\u0995-\u09B9])\s*$/u);
  const letter = letterMatch ? BN_LETTERS[letterMatch[1]] : "";
  const city = BN_CITIES.find(([bn]) => head.includes(bn))?.[1] ?? "";
  const metro = /মেট্র/.test(head) ? " METRO" : "";
  return [city ? `${city}${metro}` : "", letter, digits].filter(Boolean).join(" ");
}

function parseText(raw: string, confidentRaw: string): Omit<VehicleFields, "vehicleColor"> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/[|_~`^*]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const upper = lines.map((l) => l.toUpperCase());
  const joined = upper.join("  ");

  let plate = "";
  const full = joined.match(PLATE_FULL);
  if (full) {
    plate = `${full[1].replace(/\s+/g, " ")} ${full[2]} ${full[3]}-${full[4]}`.trim();
  } else {
    const nums = joined.match(PLATE_NUMS);
    if (nums) plate = `${nums[1]}-${nums[2]}`;
  }

  let type = "";
  for (const [re, label] of TYPE_KEYWORDS) {
    if (re.test(joined)) {
      type = label;
      break;
    }
  }

  // Operator / company name: only from lines the OCR was confident about
  // (otherwise scene clutter produces nonsense like "SAR EIR Cee Rey ill"),
  // mostly letters, made of real-looking words, and not the plate.
  let owner = "";
  const confidentLines = confidentRaw
    .split(/\r?\n/)
    .map((l) => l.replace(/[|_~`^*]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  for (const line of confidentLines) {
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters < 5 || letters / line.length < 0.8 || line.length > 40) continue;
    const words = line.split(" ");
    if (words.some((w) => w.length < 3) || !words.some((w) => w.length >= 5)) continue;
    if (PLATE_FULL.test(line.toUpperCase()) || /\bMETRO\b/i.test(line)) continue;
    owner = line;
    break;
  }

  return { vehicleType: type, vehicleRegistration: plate, vehicleOwnerVisibleName: owner };
}

// Split the photo into overlapping tiles and upscale each: a plate is
// usually a tiny part of the frame, far below what OCR can read in a
// whole-photo pass.
async function tiles(blob: Blob, cols = 3, rows = 2): Promise<Blob[]> {
  const bmp = await createImageBitmap(blob);
  const tw = bmp.width / cols;
  const th = bmp.height / rows;
  const ox = tw * 0.25;
  const oy = th * 0.25;
  const out: Blob[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = Math.max(0, c * tw - ox);
      const sy = Math.max(0, r * th - oy);
      const sw = Math.min(bmp.width - sx, tw + 2 * ox);
      const sh = Math.min(bmp.height - sy, th + 2 * oy);
      const scale = Math.max(1, 1400 / sw);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(sw * scale);
      canvas.height = Math.round(sh * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.filter = "grayscale(1) contrast(1.6)";
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      out.push(await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? blob), "image/png")));
    }
  }
  bmp.close();
  return out;
}

type Line = { text: string; confidence: number };
function collectLines(data: { blocks?: { paragraphs?: { lines?: Line[] }[] }[] | null }): Line[] {
  const lines: Line[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) lines.push(l);
  return lines;
}

export async function extractWithInternalOcr(
  file: File,
  onProgress?: (pct: number) => void
): Promise<ExtractResult> {
  const blob = await prepareImage(file, 1800);
  const { createWorker } = await import("tesseract.js");
  let stage = 0; // stages share one 0-99% progress bar
  const STAGES = 4;
  const logger = (m: { status: string; progress: number }) => {
    if (m.status === "recognizing text") onProgress?.(Math.min(99, Math.round(((stage + m.progress) / STAGES) * 100)));
  };

  // English: painted names + Latin plates.
  const eng = await createWorker("eng", 1, { logger });
  let engText = "";
  let confidentText = "";
  try {
    const first = await eng.recognize(blob, {}, { text: true, blocks: true });
    engText = first.data.text ?? "";
    confidentText = collectLines(first.data as never)
      .filter((l) => l.confidence >= 70)
      .map((l) => l.text)
      .join("\n");
    stage = 1;
    await eng.setParameters({ tessedit_pageseg_mode: "11" as never });
    const second = await eng.recognize(await toHighContrast(blob));
    engText += "\n" + (second.data.text ?? "");
  } finally {
    await eng.terminate();
  }

  // Bangla: real plates are in Bangla script; read them tile by tile.
  let banglaText = "";
  stage = 2;
  const ben = await createWorker("ben", 1, { logger });
  try {
    await ben.setParameters({ tessedit_pageseg_mode: "11" as never });
    const parts = await tiles(blob);
    for (let i = 0; i < parts.length; i++) {
      stage = 2 + i / parts.length;
      const r = await ben.recognize(parts[i]);
      banglaText += "\n" + (r.data.text ?? "");
    }
  } finally {
    await ben.terminate();
  }

  const parsed = parseText(engText + "\n" + banglaText, confidentText);
  const bnPlate = parseBanglaPlate(banglaText);
  if (bnPlate) parsed.vehicleRegistration = bnPlate;
  if (!parsed.vehicleType && /পরিবহন/.test(banglaText)) parsed.vehicleType = "Bus";
  const vehicleColor = await guessColor(blob).catch(() => "");
  const fields = { ...EMPTY_VEHICLE_FIELDS, ...parsed, vehicleColor };
  // Confidence is a heuristic: a plate with city + class letter + digits
  // is far more trustworthy than a bare digit group; a colour or keyword
  // guess is the weakest signal.
  const plate = fields.vehicleRegistration;
  const confidence: FieldConfidence = {
    vehicleType: fields.vehicleType ? 0.55 : 0,
    vehicleRegistration: !plate ? 0 : /[A-Z]{2,}.*\d{2}-\d{4}/.test(plate) ? 0.8 : 0.55,
    vehicleColor: fields.vehicleColor ? 0.45 : 0,
    vehicleOwnerVisibleName: fields.vehicleOwnerVisibleName ? 0.65 : 0,
  };
  return { fields, confidence };
}
