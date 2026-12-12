"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import type { ReportDraft } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Info, Loader2, ScanText, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import type { ExtractMethod, VehicleFields } from "@/lib/vehicle-extract/types";
import { extractWithGemini } from "@/lib/vehicle-extract/gemini-client";
import { extractWithInternalOcr } from "@/lib/vehicle-extract/internal-ocr";

const FIELD_KEYS: (keyof VehicleFields)[] = ["vehicleType", "vehicleRegistration", "vehicleColor", "vehicleOwnerVisibleName"];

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
  const [busy, setBusy] = useState<ExtractMethod | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "info" | "error"; text: string } | null>(null);

  const fieldLabels: Record<keyof VehicleFields, string> = {
    vehicleType: r.vehicleTypeLabel,
    vehicleRegistration: r.vehicleRegLabel,
    vehicleColor: r.vehicleColorLabel,
    vehicleOwnerVisibleName: r.vehicleOwnerLabel,
  };

  async function run(method: ExtractMethod) {
    const file = images[Math.min(photoIdx, images.length - 1)];
    if (!file) return;
    setBusy(method);
    setProgress(null);
    setMessage(null);
    try {
      const result =
        method === "gemini"
          ? await extractWithGemini(file)
          : await extractWithInternalOcr(file, setProgress);
      const patch: Partial<ReportDraft> = {};
      const filled: string[] = [];
      for (const k of FIELD_KEYS) {
        const v = result[k]?.trim();
        if (v) {
          patch[k] = v;
          filled.push(fieldLabels[k]);
        }
      }
      if (filled.length === 0) {
        setMessage({ kind: "info", text: r.autofillNothing });
      } else {
        onChange(patch);
        setMessage({ kind: "ok", text: r.autofillDone.replace("{fields}", filled.join(", ")) });
      }
    } catch (e) {
      setMessage({ kind: "error", text: `${r.autofillFailed}: ${e instanceof Error ? e.message : "unknown error"}` });
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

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
              {images.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">{r.autofillPhotoLabel}:</span>
                  <select
                    className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                    value={photoIdx}
                    onChange={(e) => setPhotoIdx(Number(e.target.value))}
                    disabled={busy !== null}
                  >
                    {images.map((f, i) => (
                      <option key={i} value={i}>{f.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={busy !== null} onClick={() => run("gemini")}>
                  {busy === "gemini" ? <Loader2 className="animate-spin" /> : <Sparkles />}
                  {r.autofillGemini}
                </Button>
                <Button type="button" variant="outline" disabled={busy !== null} onClick={() => run("internal")}>
                  {busy === "internal" ? <Loader2 className="animate-spin" /> : <ScanText />}
                  {r.autofillInternal}
                </Button>
              </div>
              {busy && (
                <p className="text-xs text-muted-foreground" role="status">
                  {r.autofillWorking}
                  {busy === "internal" && progress !== null ? ` ${progress}%` : ""}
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
              <p className="text-xs text-muted-foreground">{r.autofillGeminiNote}</p>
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
