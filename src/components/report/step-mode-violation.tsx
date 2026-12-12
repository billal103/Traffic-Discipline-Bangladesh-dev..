"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

function Tick({ show }: { show: boolean }) {
  return show ? (
    <span className="anim-pop absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>
  ) : null;
}
import type { ReportDraft, ReportMode } from "@/lib/types";
import type { ViolationCategory } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  ParkingCircleOff, MoveLeft, TrafficCone, Zap, ShieldAlert, PackagePlus,
  Bus, FileX, Wrench, MoreHorizontal, EyeOff, UserCheck,
} from "lucide-react";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "parking-circle-off": ParkingCircleOff,
  "move-left": MoveLeft,
  "traffic-cone": TrafficCone,
  zap: Zap,
  "shield-alert": ShieldAlert,
  "package-plus": PackagePlus,
  bus: Bus,
  "file-x": FileX,
  wrench: Wrench,
  "more-horizontal": MoreHorizontal,
};

export function StepMode({
  value,
  onChange,
  isAuthenticated,
}: {
  value: ReportMode | null;
  onChange: (mode: ReportMode) => void;
  isAuthenticated: boolean;
}) {
  const { t } = useLanguage();
  const r = t.report;
  return (
    <div className="stagger grid gap-4 sm:grid-cols-2">
      <button type="button" aria-pressed={value === "anonymous"} onClick={() => onChange("anonymous")} className="press text-left">
        <Card data-active={value === "anonymous"} className="select-card h-full">
          <CardContent className="p-6">
            <Tick show={value === "anonymous"} />
            <EyeOff className="h-8 w-8 text-primary" />
            <p className="mt-4 font-display text-lg font-bold">{r.modeAnonymousTitle}</p>
            <p className="mt-2 text-sm text-muted-foreground">{r.modeAnonymousBody}</p>
            <Badge variant="secondary" className="mt-4">{r.modeAnonymousBadge}</Badge>
          </CardContent>
        </Card>
      </button>

      <button
        type="button"
        aria-pressed={value === "registered"}
        onClick={() => onChange("registered")}
        className="press text-left"
      >
        <Card data-active={value === "registered"} className="select-card h-full">
          <CardContent className="p-6">
            <Tick show={value === "registered"} />
            <UserCheck className="h-8 w-8 text-primary" />
            <p className="mt-4 font-display text-lg font-bold">{r.modeRegisteredTitle}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {isAuthenticated ? r.modeRegisteredBodySignedIn : r.modeRegisteredBodySignedOut}
            </p>
            <Badge variant="secondary" className="mt-4">{r.modeRegisteredBadge}</Badge>
          </CardContent>
        </Card>
      </button>
    </div>
  );
}

export function StepViolation({
  categories,
  draft,
  onChange,
}: {
  categories: ViolationCategory[];
  draft: ReportDraft;
  onChange: (patch: Partial<ReportDraft>) => void;
}) {
  const { t } = useLanguage();
  const r = t.report;
  const selected = categories.find((c) => c.id === draft.categoryId);
  const isSpecial = selected?.is_special ?? false;

  return (
    <div className="space-y-6">
      <div className="stagger grid gap-3 sm:grid-cols-2">
        {categories.map((c) => {
          const Icon = ICONS[c.icon ?? "more-horizontal"] ?? MoreHorizontal;
          const active = draft.categoryId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ categoryId: c.id, isIllegalStoppage: c.is_special })}
              className="press text-left"
            >
              <Card data-active={active} className="select-card">
                <CardContent className="flex items-start gap-3 p-4">
                  <Tick show={active} />
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold leading-tight">{c.name_en}</p>
                    <p className="font-bangla text-xs text-muted-foreground">{c.name_bn}</p>
                  </div>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {isSpecial && (
        <Card className="animate-fade-up border-primary/40 bg-primary/[0.03]">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Bus className="h-4 w-4 text-primary" />
              <p className="text-sm font-semibold">{r.illegalDetailsTitle}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="routeName">{r.busRouteLabel}</Label>
                <Input
                  id="routeName"
                  placeholder={r.busRoutePlaceholder}
                  value={draft.routeName}
                  onChange={(e) => onChange({ routeName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="stoppageDuration">{r.stoppageDurationLabel}</Label>
                <Input
                  id="stoppageDuration"
                  placeholder={r.stoppageDurationPlaceholder}
                  value={draft.stoppageDuration}
                  onChange={(e) => onChange({ stoppageDuration: e.target.value })}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
