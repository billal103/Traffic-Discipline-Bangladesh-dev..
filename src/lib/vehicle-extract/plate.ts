// Bangladeshi number plates. The model is asked to copy a plate exactly as
// painted (Bangla letters and digits); turning that into the English form is
// done here, so no digit can be changed by a second round of "translation".

const DIGITS = "০১২৩৪৫৬৭৮৯";

// BRTA registration areas.
const AREAS: [string, string][] = [
  ["ঢাকা", "DHAKA"], ["চট্টগ্রাম", "CHATTOGRAM"], ["চট্ট", "CHATTO"], ["রাজশাহী", "RAJSHAHI"],
  ["রাজ", "RAJ"], ["খুলনা", "KHULNA"], ["বরিশাল", "BARISHAL"], ["সিলেট", "SYLHET"], ["রংপুর", "RANGPUR"],
  ["ময়মনসিংহ", "MYMENSINGH"], ["গাজীপুর", "GAZIPUR"], ["নারায়ণগঞ্জ", "NARAYANGANJ"], ["নারায়নগঞ্জ", "NARAYANGANJ"],
  ["নরসিংদী", "NARSINGDI"], ["মানিকগঞ্জ", "MANIKGANJ"], ["মুন্সিগঞ্জ", "MUNSHIGANJ"], ["টাঙ্গাইল", "TANGAIL"],
  ["ফরিদপুর", "FARIDPUR"], ["গোপালগঞ্জ", "GOPALGANJ"], ["মাদারীপুর", "MADARIPUR"], ["রাজবাড়ী", "RAJBARI"],
  ["শরীয়তপুর", "SHARIATPUR"], ["কিশোরগঞ্জ", "KISHOREGANJ"], ["নেত্রকোনা", "NETROKONA"], ["জামালপুর", "JAMALPUR"],
  ["শেরপুর", "SHERPUR"], ["কুমিল্লা", "CUMILLA"], ["ব্রাহ্মণবাড়িয়া", "BRAHMANBARIA"], ["চাঁদপুর", "CHANDPUR"],
  ["নোয়াখালী", "NOAKHALI"], ["ফেনী", "FENI"], ["লক্ষ্মীপুর", "LAKSHMIPUR"], ["কক্সবাজার", "COXS BAZAR"],
  ["রাঙ্গামাটি", "RANGAMATI"], ["খাগড়াছড়ি", "KHAGRACHHARI"], ["বান্দরবান", "BANDARBAN"], ["মৌলভীবাজার", "MOULVIBAZAR"],
  ["হবিগঞ্জ", "HABIGANJ"], ["সুনামগঞ্জ", "SUNAMGANJ"], ["বগুড়া", "BOGURA"], ["পাবনা", "PABNA"],
  ["সিরাজগঞ্জ", "SIRAJGANJ"], ["নওগাঁ", "NAOGAON"], ["নাটোর", "NATORE"], ["চাঁপাইনবাবগঞ্জ", "CHAPAINAWABGANJ"],
  ["জয়পুরহাট", "JOYPURHAT"], ["দিনাজপুর", "DINAJPUR"], ["ঠাকুরগাঁও", "THAKURGAON"], ["পঞ্চগড়", "PANCHAGARH"],
  ["নীলফামারী", "NILPHAMARI"], ["লালমনিরহাট", "LALMONIRHAT"], ["কুড়িগ্রাম", "KURIGRAM"], ["গাইবান্ধা", "GAIBANDHA"],
  ["যশোর", "JASHORE"], ["সাতক্ষীরা", "SATKHIRA"], ["বাগেরহাট", "BAGERHAT"], ["কুষ্টিয়া", "KUSHTIA"],
  ["ঝিনাইদহ", "JHENAIDAH"], ["মাগুরা", "MAGURA"], ["নড়াইল", "NARAIL"], ["মেহেরপুর", "MEHERPUR"],
  ["চুয়াডাঙ্গা", "CHUADANGA"], ["পটুয়াখালী", "PATUAKHALI"], ["ভোলা", "BHOLA"], ["পিরোজপুর", "PIROJPUR"],
  ["ঝালকাঠি", "JHALOKATHI"], ["বরগুনা", "BARGUNA"],
];

// Vehicle class letters.
const CLASSES: Record<string, string> = {
  "অ": "A", "ই": "I", "উ": "U", "এ": "E", "ক": "KA", "খ": "KHA", "গ": "GA", "ঘ": "GHA", "ঙ": "NGA", "চ": "CHA",
  "ছ": "CHHA", "জ": "JA", "ঝ": "JHA", "ট": "TA", "ঠ": "THA", "ড": "DA", "ঢ": "DHA", "ত": "TA", "থ": "THA",
  "দ": "DA", "ধ": "DHA", "ন": "NA", "প": "PA", "ফ": "PHA", "ব": "BA", "ভ": "BHA", "ম": "MA", "য": "JA", "র": "RA",
  "ল": "LA", "শ": "SHA", "স": "SA", "হ": "HA",
};

export type Plate = {
  /** English form, e.g. "DHAKA METRO GA 12-3456". */
  text: string;
  /** True only when the whole plate matches a known Bangladeshi format. */
  complete: boolean;
};

// The same Bangla word can be encoded two ways (য় / য + nukta).
const nfc = (s: string) => s.normalize("NFC");
const toAsciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(DIGITS.indexOf(d)));

export function parsePlate(raw: string): Plate {
  const src = toAsciiDigits(nfc(raw ?? "")).replace(/\s+/g, " ").trim();
  if (!src) return { text: "", complete: false };
  // Unreadable characters are marked "?" by the model.
  const unreadable = src.includes("?");
  const digits = src.replace(/\D/g, "");

  // Army plates: an upward arrow and six digits, no area or class letter.
  if (/↑/.test(src) && !/[ঀ-৿]/.test(src)) {
    return { text: `ARMY ${digits}`, complete: !unreadable && digits.length === 6 };
  }

  const area = AREAS.find(([bn]) => src.includes(nfc(bn)));
  const metro = src.includes("মেট্রো");
  const serial = src.match(/(\d{2})\s*[-–.· ]\s*(\d{4})(?!\d)/) ?? src.match(/(?<!\d)(\d{2})(\d{4})(?!\d)/);
  // The class letter is the lone Bangla letter left after the area words.
  let rest = src;
  if (area) rest = rest.replace(nfc(area[0]), " ");
  rest = rest.replace("মেট্রো", " ");
  const cls = rest.split(/[^ঀ-৿]+/).find((w) => CLASSES[w]);

  if (area && cls && serial) {
    const text = [area[1], metro ? "METRO" : "", CLASSES[cls], `${serial[1]}-${serial[2]}`].filter(Boolean).join(" ");
    return { text, complete: !unreadable };
  }
  // Something was read but it is not a full plate: keep what we have.
  const parts = [area?.[1], metro ? "METRO" : "", cls ? CLASSES[cls] : "", serial ? `${serial[1]}-${serial[2]}` : digits];
  const latin = /[A-Za-z]/.test(src) && !/[ঀ-৿]/.test(src) ? src.toUpperCase() : "";
  return { text: latin || parts.filter(Boolean).join(" "), complete: false };
}

/** Two independent readings are trusted only if both are complete and identical. */
export function decidePlate(full: string, zoom: string): { plate: string; verified: boolean } {
  const a = parsePlate(full);
  const b = parsePlate(zoom);
  if (a.complete && b.complete && a.text === b.text) return { plate: a.text, verified: true };
  const best = b.complete ? b : a.complete ? a : b.text.length >= a.text.length ? b : a;
  return { plate: best.text, verified: false };
}
