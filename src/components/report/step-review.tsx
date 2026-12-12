"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ReportDraft, ViolationCategory } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import { EyeOff, UserCheck, MapPin, Camera, Pencil, CheckCircle2, AlertTriangle } from "lucide-react";

function EditBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className="press ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10">
      <Pencil className="h-3 w-3" /> {label}
    </button>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 border-b border-border/60 py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

export function StepReview({
  draft,
  category,
  onEdit,
}: {
  draft: ReportDraft;
  category: ViolationCategory | undefined;
  onEdit: (step: number) => void;
}) {
  const { t, lang } = useLanguage();
  const r = t.report.review;
  const bn = lang === "bn";
  const edit = bn ? "সম্পাদনা" : "Edit";
  const checks = [
    { ok: !!category, label: bn ? "লঙ্ঘনের ধরন" : "Violation type", step: 1 },
    { ok: draft.latitude != null && draft.longitude != null, label: bn ? "স্থান চিহ্নিত" : "Location pinned", step: 3 },
    { ok: draft.files.length > 0, label: bn ? "ছবি/ভিডিও প্রমাণ" : "Photo or video evidence", step: 2 },
    { ok: !!draft.vehicleRegistration, label: bn ? "গাড়ির নম্বর প্লেট" : "Vehicle number plate", step: 4 },
  ];
  const done = checks.filter((c) => c.ok).length;
  return (
    <div className="stagger space-y-4">
      <div className="rounded-xl border bg-secondary/40 p-4">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-semibold">{bn ? "রিপোর্ট কতটা পূর্ণ" : "Report strength"}</span>
          <span className="font-display font-bold text-primary">{done}/{checks.length}</span>
        </div>
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full origin-left rounded-full bg-primary" style={{ animation: "bar-grow .8s cubic-bezier(.2,.7,.2,1) both", width: `${(done / checks.length) * 100}%` }} />
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-sm">
              {c.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />}
              <span className={c.ok ? "" : "text-muted-foreground"}>{c.label}</span>
              {!c.ok && <button type="button" onClick={() => onEdit(c.step)} className="ml-auto text-xs font-semibold text-primary hover:underline">{bn ? "যোগ করুন" : "Add"}</button>}
            </li>
          ))}
        </ul>
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2">
            {draft.mode === "anonymous" ? <EyeOff className="h-4 w-4 text-primary" /> : <UserCheck className="h-4 w-4 text-primary" />}
            <p className="text-sm font-semibold">
              {draft.mode === "anonymous" ? r.anonymousReport : r.registeredReport}
            </p>
            <EditBtn onClick={() => onEdit(1)} label={edit} />
          </div>
          <Row label={r.violation} value={category?.name_en} />
          {draft.isIllegalStoppage && <Row label={r.busRoute} value={draft.routeName || "—"} />}
          {draft.isIllegalStoppage && <Row label={r.stoppageDuration} value={draft.stoppageDuration || "—"} />}
          <Row label={r.vehicleType} value={draft.vehicleType} />
          <Row label={r.registration} value={draft.vehicleRegistration} />
          <Row label={r.color} value={draft.vehicleColor} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            <p className="text-sm font-semibold">{r.locationHeading}</p>
            <EditBtn onClick={() => onEdit(3)} label={edit} />
          </div>
          <Row label={r.coordinates} value={draft.latitude && draft.longitude ? `${draft.latitude.toFixed(5)}, ${draft.longitude.toFixed(5)}` : r.notSet} />
          <Row label={r.landmark} value={draft.locationLabel} />
          <Row label={r.district} value={draft.district} />
          <Row label={r.thana} value={draft.thana} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" />
            <p className="text-sm font-semibold">{r.evidenceHeading}</p>
            <EditBtn onClick={() => onEdit(2)} label={edit} />
          </div>
          {draft.files.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {draft.files.map((f, i) => (
                <Badge key={i} variant="secondary">{f.name}</Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{r.noFiles}</p>
          )}
        </CardContent>
      </Card>

      {draft.description && (
        <Card>
          <CardContent className="p-5">
            <div className="mb-2 flex items-center"><p className="text-sm font-semibold">{r.description}</p><EditBtn onClick={() => onEdit(5)} label={edit} /></div>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{draft.description}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
