"use client";

import { PageHeader } from "@/components/site/page-header";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EMPTY_DRAFT, type ReportDraft, type ViolationCategory } from "@/lib/types";
import { StepMode, StepViolation } from "./step-mode-violation";
import { StepUpload } from "./step-upload";
import { LocationPicker } from "@/components/map/location-picker";
import { StepVehicle, StepDescription } from "./step-vehicle-description";
import { StepReview } from "./step-review";
import { ReportSuccess } from "./report-success";
import { submitReport, attachEvidence, checkDuplicateReport } from "@/app/report/actions";
import { duplicateMessage } from "@/lib/duplicate-guard";
import { hashFile } from "@/lib/file-hash";
import { useLanguage } from "@/lib/i18n/language-context";
import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw, ShieldAlert } from "lucide-react";

const DRAFT_KEY = "tdb-report-draft-v1";
const HINTS = {
  en: ["Choose how you want to report to continue.", "Pick the violation type to continue."],
  bn: ["চালিয়ে যেতে রিপোর্টের ধরন বেছে নিন।", "চালিয়ে যেতে লঙ্ঘনের ধরন বেছে নিন।"],
};

export function ReportWizard() {
  const router = useRouter();
  const { t, lang } = useLanguage();
  const STEP_LABELS = t.report.stepLabels;
  const supabase = useMemo(() => createClient(), []);

  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [restored, setRestored] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const formOpenedAtRef = useMemo(() => Date.now(), []);
  const [draft, setDraft] = useState<ReportDraft>(EMPTY_DRAFT);
  const [categories, setCategories] = useState<ViolationCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dupWait, setDupWait] = useState(0);
  const [result, setResult] = useState<{ reportCode: string; trackingToken: string } | null>(null);

  useEffect(() => {
    supabase
      .from("violation_categories")
      .select("*")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data, error }) => {
        setCategoriesLoading(false);
        if (error) {
          setCategoriesError(
            "Couldn't load violation categories. The database may not be set up yet — see README “Getting started.”"
          );
          return;
        }
        if (data) setCategories(data as ViolationCategory[]);
      });
    supabase.auth.getUser().then(({ data }) => setIsAuthenticated(!!data.user));
  }, [supabase]);

  // Restore a saved draft (everything except the files, which browsers cannot persist).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { draft: Partial<ReportDraft>; step: number };
      if (saved?.draft && (saved.draft.categoryId || saved.draft.mode)) {
        setDraft((d) => ({ ...d, ...saved.draft, files: [] }));
        setStep(Math.min(Math.max(saved.step ?? 0, 0), 6));
        setRestored(true);
      }
    } catch {}
  }, []);

  // Auto-save as the reporter types.
  useEffect(() => {
    if (result) return;
    const id = setTimeout(() => {
      try {
        const { files: _files, ...rest } = draft;
        void _files;
        if (rest.mode || rest.categoryId) localStorage.setItem(DRAFT_KEY, JSON.stringify({ draft: rest, step }));
      } catch {}
    }, 400);
    return () => clearTimeout(id);
  }, [draft, step, result]);

  const goTo = useCallback((next: number) => {
    setDir(next > step ? "fwd" : "back");
    setStep(next);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [step]);

  function startOver() {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    setDraft(EMPTY_DRAFT);
    setStep(0);
    setDir("back");
    setRestored(false);
  }

  function patch(p: Partial<ReportDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  const selectedCategory = categories.find((c) => c.id === draft.categoryId);

  function canAdvance(): boolean {
    switch (step) {
      case 0:
        return draft.mode !== null && (draft.mode === "anonymous" || isAuthenticated);
      case 1:
        return draft.categoryId !== null;
      default:
        return true;
    }
  }

  // On the Review step, tell the reporter up front if this vehicle + place
  // was already reported in the last hour (the server re-checks on submit).
  useEffect(() => {
    if (step !== 6) { setDupWait(0); return; }
    let cancelled = false;
    checkDuplicateReport({ vehicleRegistration: draft.vehicleRegistration, latitude: draft.latitude, longitude: draft.longitude })
      .then((r) => { if (!cancelled) setDupWait(r.duplicate ? r.retryAfterMinutes : 0); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [step, draft.vehicleRegistration, draft.latitude, draft.longitude]);

  async function handleSubmit() {
    setSubmitting(true);
    setSubmitError(null);
    setSubmitMsg(lang === "bn" ? "রিপোর্ট জমা হচ্ছে…" : "Submitting your report…");

    const res = await submitReport({
      mode: draft.mode!,
      categoryId: draft.categoryId!,
      isIllegalStoppage: draft.isIllegalStoppage,
      routeName: draft.routeName,
      stoppageDuration: draft.stoppageDuration,
      latitude: draft.latitude,
      longitude: draft.longitude,
      locationLabel: draft.locationLabel,
      district: draft.district,
      thana: draft.thana,
      vehicleType: draft.vehicleType,
      vehicleRegistration: draft.vehicleRegistration,
      vehicleColor: draft.vehicleColor,
      vehicleOwnerVisibleName: draft.vehicleOwnerVisibleName,
      description: draft.description,
      contactName: draft.contactName,
      contactPhone: draft.contactPhone,
      contactEmail: draft.contactEmail,
      formOpenedAt: formOpenedAtRef,
    });

    if (!res.ok) {
      if (res.duplicate && res.retryAfterMinutes) setDupWait(res.retryAfterMinutes);
      setSubmitError(res.duplicate ? null : res.error);
      setSubmitting(false);
      setSubmitMsg(null);
      setShake((n) => n + 1);
      return;
    }

    if (draft.files.length > 0) {
      const uploaded: { storagePath: string; type: "photo" | "video"; mimeType: string; fileSizeBytes: number; fileHash: string }[] = [];

      let n = 0;
      for (const file of draft.files) {
        n++;
        setSubmitMsg(lang === "bn" ? `প্রমাণ আপলোড হচ্ছে ${n}/${draft.files.length}…` : `Uploading evidence ${n} of ${draft.files.length}…`);
        const ext = file.name.split(".").pop() || "bin";
        const path = `${res.reportId}/${crypto.randomUUID()}.${ext}`;
        const [{ error }, fileHash] = await Promise.all([
          supabase.storage.from("report-evidence").upload(path, file, { contentType: file.type, upsert: false }),
          hashFile(file).catch(() => ""),
        ]);
        if (!error) {
          uploaded.push({
            storagePath: path,
            type: file.type.startsWith("video/") ? "video" : "photo",
            mimeType: file.type,
            fileSizeBytes: file.size,
            fileHash,
          });
        }
      }

      if (uploaded.length > 0) {
        await attachEvidence(res.reportId, uploaded);
      }
    }

    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    setResult({ reportCode: res.reportCode, trackingToken: res.trackingToken });
    setSubmitting(false);
    setSubmitMsg(null);
  }

  if (result) {
    return <ReportSuccess reportCode={result.reportCode} trackingToken={result.trackingToken} />;
  }

  const isLastStep = step === STEP_LABELS.length - 1;
  const progressPct = ((step + 1) / STEP_LABELS.length) * 100;

  const hint = !canAdvance() ? HINTS[lang === "bn" ? "bn" : "en"][step] : null;

  return (
    <div ref={topRef} className="mx-auto max-w-3xl scroll-mt-24 overflow-x-clip">
      <PageHeader kicker={t.tx.reportPage.kicker} title={t.tx.reportPage.title} subtitle={t.tx.reportPage.sub} className="mb-6" />

      {restored && (
        <div className="mb-4 flex animate-slide-down items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-primary" />
            {lang === "bn" ? "আপনার সংরক্ষিত খসড়া ফিরিয়ে আনা হয়েছে (ছবি/ভিডিও আবার যোগ করুন)।" : "We restored your saved draft (re-add photos or videos)."}
          </span>
          <button type="button" onClick={startOver} className="flex shrink-0 items-center gap-1 font-semibold text-primary hover:underline">
            <RotateCcw className="h-3.5 w-3.5" /> {lang === "bn" ? "নতুন করে শুরু" : "Start over"}
          </button>
        </div>
      )}

      <div className="mb-6 rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgba(15,20,27,0.04)] sm:p-5">
        <div className="mb-4 flex items-center justify-between text-sm">
          <span key={step} className="animate-fade-in font-display text-base font-bold">{STEP_LABELS[step]}</span>
          <span className="font-medium text-muted-foreground">{t.report.stepOf.replace("{n}", String(step + 1)).replace("{total}", String(STEP_LABELS.length))}</span>
        </div>
        <ol className="relative mb-4 flex items-start justify-between">
          <span aria-hidden="true" className="absolute left-3.5 right-3.5 top-3.5 h-0.5 bg-foreground/10" />
          <span aria-hidden="true" className="absolute left-3.5 top-3.5 h-0.5 origin-left bg-success transition-[width] duration-500 ease-out" style={{ width: `calc((100% - 28px) * ${step / (STEP_LABELS.length - 1)})` }} />
          {STEP_LABELS.map((label, i) => {
            const done = i < step;
            const current = i === step;
            return (
              <li key={label} className="relative z-10">
                <button
                  type="button"
                  disabled={!done || submitting}
                  onClick={() => goTo(i)}
                  aria-label={`${i + 1}. ${label}`}
                  aria-current={current ? "step" : undefined}
                  title={label}
                  className={`press flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all duration-300 ${
                    done ? "cursor-pointer bg-success text-white hover:scale-110" : current ? "scale-110 bg-primary text-white ring-4 ring-primary/15" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5 anim-pop" /> : i + 1}
                </button>
              </li>
            );
          })}
        </ol>
        <Progress value={progressPct} />
      </div>

      <div key={step} className={`min-h-[320px] ${dir === "fwd" ? "anim-slide-fwd" : "anim-slide-back"} rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgba(15,20,27,0.04)] sm:p-6`}>
        {step === 0 && (
          <StepMode value={draft.mode} onChange={(mode) => patch({ mode })} isAuthenticated={isAuthenticated} />
        )}
        {step === 0 && draft.mode === "registered" && !isAuthenticated && (
          <p className="mt-4 flex items-center gap-2 text-sm text-destructive">
            <ShieldAlert className="h-4 w-4" /> {t.report.needSignInWarning}
          </p>
        )}
        {step === 1 && (
          <>
            {categoriesError ? (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {categoriesError}
              </p>
            ) : categoriesLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> {t.report.categoriesLoading}
              </p>
            ) : categories.length === 0 ? (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                {t.report.categoriesEmpty}
              </p>
            ) : (
              <StepViolation categories={categories} draft={draft} onChange={patch} />
            )}
          </>
        )}
        {step === 2 && <StepUpload files={draft.files} onChange={(files) => patch({ files })} />}
        {step === 3 && (
          <LocationPicker
            latitude={draft.latitude}
            longitude={draft.longitude}
            locationLabel={draft.locationLabel}
            district={draft.district}
            thana={draft.thana}
            onLatLngChange={(lat, lng) => patch({ latitude: lat, longitude: lng })}
            onFieldChange={(field, value) => patch({ [field]: value } as Partial<ReportDraft>)}
          />
        )}
        {step === 4 && <StepVehicle draft={draft} onChange={patch} />}
        {step === 5 && <StepDescription draft={draft} onChange={patch} />}
        {step === 6 && <StepReview draft={draft} category={selectedCategory} onEdit={goTo} />}
      </div>

      {step === 6 && dupWait > 0 && (
        <div role="alert" key={`dup-${shake}`} className="anim-shake mt-4 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <span aria-hidden className="mt-0.5 text-base">⚠️</span>
          <div>
            <p className="font-semibold">{lang === "bn" ? "এই রিপোর্ট ইতিমধ্যে জমা হয়েছে" : "This vehicle was already reported here"}</p>
            <p className="mt-0.5">{duplicateMessage(dupWait, lang === "bn" ? "bn" : "en")}</p>
          </div>
        </div>
      )}

      {submitError && (
        <p key={shake} role="alert" aria-live="assertive" className="anim-shake mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{submitError}</p>
      )}

      {hint && <p className="mt-4 animate-fade-in text-center text-sm text-muted-foreground">{hint}</p>}
      {submitMsg && (
        <p role="status" className="mt-4 flex animate-fade-in items-center justify-center gap-2 text-sm font-medium text-primary">
          <Loader2 className="h-4 w-4 animate-spin" /> {submitMsg}
        </p>
      )}

      <div className="sticky bottom-3 z-20 mt-6 flex items-center justify-between gap-3 rounded-2xl border bg-background/90 p-3 shadow-lg backdrop-blur sm:static sm:mt-8 sm:rounded-none sm:border-0 sm:border-t sm:bg-transparent sm:p-0 sm:pt-6 sm:shadow-none sm:backdrop-blur-none">
        <Button
          variant="ghost"
          onClick={() => (step === 0 ? router.push("/") : goTo(step - 1))}
          disabled={submitting}
        >
          <ArrowLeft className="h-4 w-4" /> {step === 0 ? t.report.cancel : t.report.back}
        </Button>

        {isLastStep ? (
          <Button size="lg" onClick={handleSubmit} loading={submitting} disabled={dupWait > 0}>
            {t.report.submit}
          </Button>
        ) : (
          <Button size="lg" onClick={() => goTo(step + 1)} disabled={!canAdvance()}>
            {t.report.continueBtn} <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
