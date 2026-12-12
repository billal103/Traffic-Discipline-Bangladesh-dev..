"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";
import { Copy, Check, ShieldAlert, Share2 } from "lucide-react";
import { Confetti } from "@/components/ui/confetti";
import { AnimatedCheck } from "@/components/ui/animated-check";

export function ReportSuccess({
  reportCode,
  trackingToken,
}: {
  reportCode: string;
  trackingToken: string;
}) {
  const { t } = useLanguage();
  const s = t.report.success;
  const [copied, setCopied] = useState<"code" | "token" | null>(null);

  async function share() {
    const url = `${window.location.origin}/track?code=${encodeURIComponent(reportCode)}`;
    try {
      if (navigator.share) await navigator.share({ title: "TRAFFIX report", text: reportCode, url });
      else { await navigator.clipboard.writeText(url); setCopied("code"); setTimeout(() => setCopied(null), 1500); }
    } catch {}
  }

  function copy(text: string, which: "code" | "token") {
    navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="relative mx-auto max-w-lg text-center">
      <Confetti />
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
        <AnimatedCheck size={64} />
      </div>
      <h1 className="mt-6 animate-fade-up font-display text-2xl font-bold [animation-delay:350ms]">{s.title}</h1>
      <p className="mt-2 animate-fade-up text-muted-foreground [animation-delay:450ms]">{s.body}</p>

      <Card className="mt-8 animate-fade-up text-left [animation-delay:550ms]">
        <CardContent className="space-y-4 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{s.reportCodeLabel}</p>
            <div className="mt-1 flex items-center justify-between">
              <span className="font-display text-xl font-bold tracking-tight">{reportCode}</span>
              <Button variant="ghost" size="icon" onClick={() => copy(reportCode, "code")} aria-label="Copy report code">
                {copied === "code" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div className="border-t border-border pt-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{s.trackingTokenLabel}</p>
            <div className="mt-1 flex items-center justify-between">
              <span className="font-mono text-sm">{trackingToken}</span>
              <Button variant="ghost" size="icon" onClick={() => copy(trackingToken, "token")} aria-label="Copy tracking token">
                {copied === "token" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 flex items-start gap-2 rounded-lg bg-secondary/60 p-3 text-left text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        {s.saveNote}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href={`/track?code=${encodeURIComponent(reportCode)}`}>{s.trackButton}</Link>
        </Button>
        <Button variant="outline" onClick={share}><Share2 className="h-4 w-4" /> Share</Button>
        <Button asChild variant="ghost">
          <Link href="/">{s.homeButton}</Link>
        </Button>
      </div>
    </div>
  );
}
