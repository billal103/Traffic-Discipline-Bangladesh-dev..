"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import type { ReportDraft } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Check, Info, Loader2, Maximize2, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VEHICLE_FIELD_KEYS, type VehicleFields } from "@/lib/vehicle-extract/types";
import { DescriptionField } from "./description-field";
import { extractBest } from "@/lib/vehicle-extract/auto";

// Photos already scanned automatically, so going Back/Next through the
// wizard doesn't re-run (and re-bill) Gemini every time.
const AUTO_SCANNED = new WeakSet<File>();

export function StepVehicle({
  draft,
  onChange,
}: {
  draft: ReportDraft;
  onChange: (patch: Partial<ReportDraft>) => void;
}) {
  const { t, lang } = useLanguage();
  const r = t.report;
  const bn = lang === "bn";
  const images = useMemo(() => draft.files.filter((f) => f.type.startsWith("image/")), [draft.files]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "info" | "error"; text: string } | null>(null);
  const [stage, setStage] = useState(0);
  const [scanDone, setScanDone] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [autoKeys, setAutoKeys] = useState<Set<keyof VehicleFields>>(new Set());
  const [flash, setFlash] = useState(0);
  const typeTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const scanFile = images[Math.min(photoIdx, images.length - 1)];
  const [scanUrl, setScanUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!scanFile) { setScanUrl(null); return; }
    const u = URL.createObjectURL(scanFile);
    setScanUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [scanFile]);
  useEffect(() => () => { if (typeTimer.current) clearInterval(typeTimer.current); }, []);

  const STAGES = bn
    ? ["ছবি বিশ্লেষণ", "গাড়ির ধরন", "নম্বর প্লেট", "রং ও কোম্পানি"]
    : ["Analysing photo", "Vehicle type", "Number plate", "Colour & company"];

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLightbox(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  // Cycle the checklist while a scan is running.
  useEffect(() => {
    if (!busy) return;
    setStage(0);
    const id = setInterval(() => setStage((n) => Math.min(n + 1, STAGES.length - 1)), 1300);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  // Type the values into the fields one character at a time.
  const typeIn = useCallback((patch: Partial<ReportDraft>) => {
    if (typeTimer.current) clearInterval(typeTimer.current);
    const entries = Object.entries(patch) as [keyof ReportDraft, string][];
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const max = Math.max(...entries.map(([, v]) => v.length));
    if (reduce || max === 0) { onChangeRef.current(patch); return; }
    const step = Math.max(1, Math.ceil(max / 36));
    let i = 0;
    typeTimer.current = setInterval(() => {
      i += step;
      const partial: Partial<ReportDraft> = {};
      for (const [k, v] of entries) (partial as Record<string, string>)[k] = v.slice(0, i);
      onChangeRef.current(partial);
      if (i >= max && typeTimer.current) { clearInterval(typeTimer.current); typeTimer.current = null; }
    }, 28);
  }, []);

  // Always read the latest draft/onChange from async code.
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const rRef = useRef(r);
  rRef.current = r;

  const [plateSuggestion, setPlateSuggestion] = useState("");

  const run = useCallback(async (file: File, opts: { onlyEmpty: boolean }) => {
    const labels: Record<keyof VehicleFields, string> = {
      vehicleType: rRef.current.vehicleTypeLabel,
      vehicleRegistration: rRef.current.vehicleRegLabel,
      vehicleColor: rRef.current.vehicleColorLabel,
      vehicleOwnerVisibleName: rRef.current.vehicleOwnerLabel,
    };
    setBusy(true);
    setScanDone(false);
    setProgress(null);
    setMessage(null);
    try {
      // Keep the scan visible long enough to read, even when the result is instant.
      setPlateSuggestion("");
      const [out] = await Promise.all([extractBest(file, setProgress), new Promise((res) => setTimeout(res, 1800))]);
      const cur = draftRef.current;
      if (!(opts.onlyEmpty && cur.vehicleRegistration?.trim())) setPlateSuggestion(out.plateSuggestion);
      const patch: Partial<ReportDraft> = {};
      const filled: string[] = [];
      for (const k of VEHICLE_FIELD_KEYS) {
        const v = out.fields[k]?.trim();
        if (!v) continue;
        // Automatic run never overwrites what the reporter already typed.
        if (opts.onlyEmpty && cur[k]?.trim()) continue;
        patch[k] = v;
        filled.push(`${labels[k]} (${out.sources[k]})`);
      }
      const notes: string[] = [];
      if (out.errors.gemini) notes.push(rRef.current.autofillGeminiDown);
      if (out.errors.ocr) notes.push(rRef.current.autofillOcrDown);
      if (filled.length > 0) {
        setStage(99);
        typeIn(patch);
        setAutoKeys((prev) => new Set([...prev, ...(Object.keys(patch) as (keyof VehicleFields)[])]));
        setFlash((n) => n + 1);
        setMessage({ kind: "ok", text: [rRef.current.autofillDone.replace("{fields}", filled.join(", ")), ...notes].join(" ") });
      } else if (out.errors.gemini && out.errors.ocr) {
        setMessage({ kind: "error", text: `${rRef.current.autofillFailed}: ${out.errors.gemini}` });
      } else if (!out.plateSuggestion) {
        setMessage({ kind: "info", text: [rRef.current.autofillNothing, ...notes].join(" ") });
      }
      setScanDone(!(out.errors.gemini && out.errors.ocr));
    } catch (e) {
      setMessage({ kind: "error", text: `${rRef.current.autofillFailed}: ${e instanceof Error ? e.message : "unknown error"}` });
      setScanDone(false);
      return;
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }, [typeIn]);

  // Automatic: as soon as this step opens with a photo, read it once.
  useEffect(() => {
    const file = images[0];
    if (!file || AUTO_SCANNED.has(file)) return;
    AUTO_SCANNED.add(file);
    void run(file, { onlyEmpty: true });
  }, [images, run]);

  const progressPct = busy ? Math.min(94, (stage + 1) * 22 + Math.round((progress ?? 0) * 0.12)) : scanDone ? 100 : 0;

  const fieldsBlock = (
    <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="vehicleType" className="flex items-center gap-2">{r.vehicleTypeLabel}{autoKeys.has("vehicleType") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
            <Input key={autoKeys.has("vehicleType") ? `f${flash}` : "plain"} id="vehicleType" placeholder={r.vehicleTypePlaceholder} value={draft.vehicleType} className={cn(busy && !draft.vehicleType && "scan-shimmer", autoKeys.has("vehicleType") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleType"); return n; }); onChange({ vehicleType: e.target.value }); }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vehicleRegistration" className="flex items-center gap-2">{r.vehicleRegLabel}{autoKeys.has("vehicleRegistration") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
            <Input key={autoKeys.has("vehicleRegistration") ? `f${flash}` : "plain"} id="vehicleRegistration" placeholder={r.vehicleRegPlaceholder} value={draft.vehicleRegistration} className={cn(busy && !draft.vehicleRegistration && "scan-shimmer", autoKeys.has("vehicleRegistration") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleRegistration"); return n; }); onChange({ vehicleRegistration: e.target.value }); }} />
            {plateSuggestion && !draft.vehicleRegistration && (
              <div role="status" className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
                <p>{bn ? "নম্বর প্লেট নিশ্চিত হওয়া যায়নি। ছবির সাথে মিলিয়ে নিন।" : "The number plate could not be confirmed. Check it against the photo."}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold">{plateSuggestion}</span>
                  <button type="button" className="rounded-md border bg-background px-2 py-1 text-xs font-semibold" onClick={() => onChange({ vehicleRegistration: plateSuggestion })}>{bn ? "বসিয়ে ঠিক করুন" : "Use and edit"}</button>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="vehicleColor" className="flex items-center gap-2">{r.vehicleColorLabel}{autoKeys.has("vehicleColor") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
            <Input key={autoKeys.has("vehicleColor") ? `f${flash}` : "plain"} id="vehicleColor" placeholder={r.vehicleColorPlaceholder} value={draft.vehicleColor} className={cn(busy && !draft.vehicleColor && "scan-shimmer", autoKeys.has("vehicleColor") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleColor"); return n; }); onChange({ vehicleColor: e.target.value }); }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vehicleOwnerVisibleName" className="flex items-center gap-2">{r.vehicleOwnerLabel}{autoKeys.has("vehicleOwnerVisibleName") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
            <Input key={autoKeys.has("vehicleOwnerVisibleName") ? `f${flash}` : "plain"} id="vehicleOwnerVisibleName" placeholder={r.vehicleOwnerPlaceholder} value={draft.vehicleOwnerVisibleName} className={cn(busy && !draft.vehicleOwnerVisibleName && "scan-shimmer", autoKeys.has("vehicleOwnerVisibleName") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleOwnerVisibleName"); return n; }); onChange({ vehicleOwnerVisibleName: e.target.value }); }} />
          </div>
    </div>
  );

  const note = (
    <div className="flex items-start gap-2 rounded-lg bg-secondary/60 p-3 text-sm text-muted-foreground">
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      {r.vehicleOptionalNote}
    </div>
  );

  if (!scanUrl) {
    return (
      <div className="space-y-4">
        {note}
        <Card>
          <CardContent className="space-y-2 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-primary" />{r.autofillTitle}</p>
            <p className="text-sm text-muted-foreground">{r.autofillNoPhoto}</p>
          </CardContent>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2">{fieldsBlock.props.children}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
      {/* Left: the photo being scanned */}
      <aside className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">{bn ? "আপনার ছবি" : "Your photo"}</p>
          <span className="text-xs text-muted-foreground">{bn ? "মিলিয়ে দেখুন" : "Cross-check"}</span>
        </div>

        <div className={cn("scan-frame group relative aspect-[4/3] w-full bg-neutral-900", busy && "is-scanning")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scanUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scanUrl} alt={scanFile?.name ?? ""} className={cn("relative h-full w-full object-contain transition-all duration-700", busy && "scale-[1.03] brightness-[.7] saturate-50")} />

          {busy && (
            <>
              <span className="scan-vignette" aria-hidden="true" />
              <span className="scan-grid" aria-hidden="true" />
              <span className="scan-line" aria-hidden="true" />
              <span className="scan-corner tl" aria-hidden="true" />
              <span className="scan-corner tr" aria-hidden="true" />
              <span className="scan-corner bl" aria-hidden="true" />
              <span className="scan-corner br" aria-hidden="true" />
              <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> {bn ? "স্ক্যান চলছে" : "Scanning"}
              </span>
              <span className="absolute inset-x-3 bottom-3 rounded-lg bg-black/55 px-3 py-2 text-xs font-medium text-white backdrop-blur">
                <span className="flex items-center justify-between">
                  <span className="truncate">{STAGES[Math.min(stage, STAGES.length - 1)]}…</span>
                  <span className="tabular-nums">{progressPct}%</span>
                </span>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${progressPct}%` }} />
                </span>
              </span>
            </>
          )}

          {!busy && scanDone && (
            <span className="anim-pop absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-success px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white shadow">
              <Check className="h-3 w-3" strokeWidth={3} /> {bn ? "স্ক্যান সম্পন্ন" : "Scan complete"}
            </span>
          )}
          {!busy && draft.vehicleRegistration && (
            <span className="anim-pop absolute inset-x-3 bottom-3 mx-auto w-fit max-w-full truncate rounded-md border-2 border-neutral-800 bg-white px-3 py-1 font-mono text-xs font-bold tracking-wide text-neutral-900 shadow-lg" title={draft.vehicleRegistration}>
              {draft.vehicleRegistration}
            </span>
          )}

          <button
            type="button"
            onClick={() => setLightbox(true)}
            aria-label={bn ? "ছবি বড় করুন" : "Enlarge photo"}
            className="press absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition-opacity hover:bg-black/75 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>

        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1" role="listbox" aria-label={r.autofillPhotoLabel}>
            {images.map((f, i) => (
              <button
                key={i}
                type="button"
                role="option"
                aria-selected={i === photoIdx}
                disabled={busy}
                onClick={() => setPhotoIdx(i)}
                className={cn("press h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-muted text-[9px] transition-all", i === photoIdx ? "border-primary" : "border-transparent opacity-70 hover:opacity-100")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={URL.createObjectURL(f)} alt={f.name} className="h-full w-full object-cover" onLoad={(e) => URL.revokeObjectURL((e.target as HTMLImageElement).src)} />
              </button>
            ))}
          </div>
        )}

        <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => run(images[Math.min(photoIdx, images.length - 1)], { onlyEmpty: false })}>
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {r.autofillRescan}
        </Button>
      </aside>

      {/* Right: live progress */}
      <section className="flex min-w-0 flex-col rounded-2xl border bg-card p-4 sm:p-5" aria-label={r.autofillTitle}>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-primary" />
          {r.autofillTitle}
        </p>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
            <span className={cn(scanDone && !busy ? "text-success" : "text-muted-foreground")}>
              {busy ? (bn ? "স্ক্যান চলছে…" : "Scanning…") : scanDone ? (bn ? "সম্পন্ন" : "Complete") : (bn ? "অপেক্ষায়" : "Waiting")}
            </span>
            <span className="tabular-nums text-foreground">{progressPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-foreground/10">
            <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out", scanDone && !busy ? "bg-success" : "bg-primary")} style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <ul className="mt-5 space-y-3 text-sm">
          {STAGES.map((label, i) => {
            const done = !busy ? scanDone : i < stage;
            const active = busy && i === stage;
            return (
              <li key={label} className={cn("flex items-center gap-3 transition-colors duration-300", done ? "text-foreground" : active ? "font-medium text-primary" : "text-muted-foreground/60")}>
                <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border text-[10px] transition-all duration-300", done ? "border-success bg-success text-white" : active ? "border-primary" : "border-border")}>
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : active ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                </span>
                {label}
              </li>
            );
          })}
        </ul>

        {message && (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            className={cn("mt-4 rounded-lg px-3 py-2 text-xs", message.kind === "error" ? "bg-destructive/10 text-destructive" : message.kind === "ok" ? "bg-success/10 text-foreground" : "bg-secondary text-muted-foreground")}
          >
            {message.text}
          </p>
        )}
        {busy && (
          <p role="status" className="mt-4 text-xs text-muted-foreground">
            {r.autofillWorking}{progress !== null ? ` ${progress}%` : ""}
          </p>
        )}
        <p className="mt-auto pt-4 text-[11px] leading-relaxed text-muted-foreground">{r.autofillAutoNote}</p>
      </section>
      </div>

      {/* Below: the full vehicle details */}
      <div className="space-y-4">
        {note}
        <div className="grid gap-4 sm:grid-cols-2">{fieldsBlock.props.children}</div>
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={bn ? "ছবি" : "Photo preview"}
          className="fixed inset-0 z-[100] flex animate-fade-in items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scanUrl} alt={scanFile?.name ?? ""} className="max-h-full max-w-full animate-scale-in rounded-lg object-contain shadow-2xl" />
          <button type="button" aria-label="Close" className="press absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25" onClick={() => setLightbox(false)}>
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}

export function StepDescription({
  draft,
  onChange,
}: {
  draft: ReportDraft;
  onChange: (patch: Partial<ReportDraft>) => void;
}) {
  const { t } = useLanguage();
  const r = t.report;
  const isRegistered = draft.mode === "registered";
  return (
    <div className="space-y-6">
      <DescriptionField value={draft.description} onChange={(description) => onChange({ description })} />

      {isRegistered && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <p className="text-sm font-semibold">{r.contactHeading}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contactName">{r.contactNameLabel}</Label>
                <Input id="contactName" value={draft.contactName} onChange={(e) => onChange({ contactName: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPhone">{r.contactPhoneLabel}</Label>
                <Input id="contactPhone" value={draft.contactPhone} onChange={(e) => onChange({ contactPhone: e.target.value })} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="contactEmail">{r.contactEmailLabel}</Label>
                <Input id="contactEmail" type="email" value={draft.contactEmail} onChange={(e) => onChange({ contactEmail: e.target.value })} />
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
