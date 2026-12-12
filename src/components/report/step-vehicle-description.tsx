"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import type { ReportDraft } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Info, Loader2, Sparkles } from "lucide-react";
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
  const { t } = useLanguage();
  const r = t.report;
  const images = useMemo(() => draft.files.filter((f) => f.type.startsWith("image/")), [draft.files]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "info" | "error"; text: string } | null>(null);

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
    setProgress(null);
    setMessage(null);
    try {
      const out = await extractBest(file, setProgress);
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
        onChangeRef.current(patch);
        setMessage({ kind: "ok", text: [rRef.current.autofillDone.replace("{fields}", filled.join(", ")), ...notes].join(" ") });
      } else if (out.errors.gemini && out.errors.ocr) {
        setMessage({ kind: "error", text: `${rRef.current.autofillFailed}: ${out.errors.gemini}` });
      } else {
        setMessage({ kind: "info", text: [rRef.current.autofillNothing, ...notes].join(" ") });
      }
    } catch (e) {
      setMessage({ kind: "error", text: `${rRef.current.autofillFailed}: ${e instanceof Error ? e.message : "unknown error"}` });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }, []);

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
              {busy && (
                <p className="text-xs text-muted-foreground" role="status">
                  {r.autofillWorking}
                  {progress !== null ? ` ${progress}%` : ""}
                </p>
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
          <Label htmlFor="vehicleType">{r.vehicleTypeLabel}</Label>
          <Input id="vehicleType" placeholder={r.vehicleTypePlaceholder} value={draft.vehicleType} onChange={(e) => onChange({ vehicleType: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicleRegistration">{r.vehicleRegLabel}</Label>
          <Input id="vehicleRegistration" placeholder={r.vehicleRegPlaceholder} value={draft.vehicleRegistration} onChange={(e) => onChange({ vehicleRegistration: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicleColor">{r.vehicleColorLabel}</Label>
          <Input id="vehicleColor" placeholder={r.vehicleColorPlaceholder} value={draft.vehicleColor} onChange={(e) => onChange({ vehicleColor: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicleOwnerVisibleName">{r.vehicleOwnerLabel}</Label>
          <Input id="vehicleOwnerVisibleName" placeholder={r.vehicleOwnerPlaceholder} value={draft.vehicleOwnerVisibleName} onChange={(e) => onChange({ vehicleOwnerVisibleName: e.target.value })} />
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
