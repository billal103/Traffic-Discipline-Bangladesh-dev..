"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import type { ReportDraft } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Check, Info, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { VEHICLE_FIELD_KEYS, type VehicleFields } from "@/lib/vehicle-extract/types";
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
      const [out] = await Promise.all([extractBest(file, setProgress), new Promise((res) => setTimeout(res, 1800))]);
      const cur = draftRef.current;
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
      } else {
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

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg bg-secondary/60 p-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        {r.vehicleOptionalNote}
      </div>
      <Card>
        <CardContent className="space-y-3 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" />
            {r.autofillTitle}
          </p>
          {images.length === 0 ? (
            <p className="text-sm text-muted-foreground">{r.autofillNoPhoto}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {images.length > 1 && (
                  <select
                    aria-label={r.autofillPhotoLabel}
                    className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    value={photoIdx}
                    onChange={(e) => setPhotoIdx(Number(e.target.value))}
                    disabled={busy}
                  >
                    {images.map((f, i) => (
                      <option key={i} value={i}>{f.name}</option>
                    ))}
                  </select>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(images[Math.min(photoIdx, images.length - 1)], { onlyEmpty: false })}
                >
                  {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
                  {r.autofillRescan}
                </Button>
              </div>
              {scanUrl && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
                  <div className={cn("scan-frame h-40 w-full shrink-0 bg-muted sm:w-56", busy && "is-scanning")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={scanUrl} alt="" className={cn("h-full w-full object-cover transition-all duration-500", busy && "scale-105 brightness-75")} />
                    {busy && (
                      <>
                        <span className="scan-grid" aria-hidden="true" />
                        <span className="scan-line" aria-hidden="true" />
                        <span className="scan-corner tl" aria-hidden="true" />
                        <span className="scan-corner tr" aria-hidden="true" />
                        <span className="scan-corner bl" aria-hidden="true" />
                        <span className="scan-corner br" aria-hidden="true" />
                      </>
                    )}
                    {!busy && scanDone && (
                      <span className="anim-pop absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-success text-white shadow">
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <ul className="flex flex-1 flex-col justify-center gap-2 text-sm" aria-label={r.autofillWorking}>
                    {STAGES.map((label, i) => {
                      const done = !busy ? scanDone : i < stage;
                      const active = busy && i === stage;
                      return (
                        <li key={label} className={cn("flex items-center gap-2.5 transition-colors duration-300", done ? "text-foreground" : active ? "font-medium text-primary" : "text-muted-foreground/60")}>
                          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border text-[10px] transition-all duration-300", done ? "border-success bg-success text-white" : active ? "border-primary" : "border-border")}>
                            {done ? <Check className="h-3 w-3" strokeWidth={3} /> : active ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                          </span>
                          {label}
                        </li>
                      );
                    })}
                    {busy && (
                      <li role="status" className="mt-1 text-xs text-muted-foreground">
                        {r.autofillWorking}{progress !== null ? ` ${progress}%` : ""}
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {message && (
                <p
                  role={message.kind === "error" ? "alert" : "status"}
                  className={message.kind === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
                >
                  {message.text}
                </p>
              )}
              <p className="text-xs text-muted-foreground">{r.autofillAutoNote}</p>
            </>
          )}
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicleType" className="flex items-center gap-2">{r.vehicleTypeLabel}{autoKeys.has("vehicleType") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
          <Input key={autoKeys.has("vehicleType") ? `f${flash}` : "plain"} id="vehicleType" placeholder={r.vehicleTypePlaceholder} value={draft.vehicleType} className={cn(busy && !draft.vehicleType && "scan-shimmer", autoKeys.has("vehicleType") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleType"); return n; }); onChange({ vehicleType: e.target.value }); }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicleRegistration" className="flex items-center gap-2">{r.vehicleRegLabel}{autoKeys.has("vehicleRegistration") && <span className="anim-pop inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary"><Sparkles className="h-2.5 w-2.5" /> {bn ? "অটো" : "Auto"}</span>}</Label>
          <Input key={autoKeys.has("vehicleRegistration") ? `f${flash}` : "plain"} id="vehicleRegistration" placeholder={r.vehicleRegPlaceholder} value={draft.vehicleRegistration} className={cn(busy && !draft.vehicleRegistration && "scan-shimmer", autoKeys.has("vehicleRegistration") && "field-flash")} onChange={(e) => { setAutoKeys((prev) => { const n = new Set(prev); n.delete("vehicleRegistration"); return n; }); onChange({ vehicleRegistration: e.target.value }); }} />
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
      <div className="space-y-2">
        <Label htmlFor="description">{r.whatHappenedLabel}</Label>
        <Textarea
          id="description"
          rows={6}
          placeholder={r.descPlaceholder}
          value={draft.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">{draft.description.length}/2000</p>
      </div>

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
