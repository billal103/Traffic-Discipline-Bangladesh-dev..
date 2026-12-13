"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Maximize2, Play, Volume2, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

// The videos are rendered by video/render.swift. STARTS are the scene start
// times (seconds) of the seven steps and "what happens next"; update them
// whenever the video is re-rendered with a new narration.
const STARTS = {
  en: [8.17, 13.25, 16.71, 21.05, 24.59, 29.33, 33.65, 38.11],
  bn: [9.35, 15.7, 19.71, 23.99, 27.51, 32.65, 36.73, 41.53],
};
const HIDE_KEY = "tdb-howto-hidden";

const COPY = {
  en: {
    heading: "How to report", sub: "A one-minute guide", show: "Watch how to report", hide: "Hide video",
    watch: "Watch with voice", full: "Full screen", download: "Download",
    chapters: ["Mode", "Violation", "Evidence", "Location", "Vehicle", "Details", "Submit", "What next"],
  },
  bn: {
    heading: "কীভাবে রিপোর্ট করবেন", sub: "এক মিনিটের গাইড", show: "রিপোর্ট করার নিয়ম দেখুন", hide: "ভিডিও লুকান",
    watch: "ভয়েস সহ দেখুন", full: "পুরো স্ক্রিন", download: "ডাউনলোড",
    chapters: ["ধরন", "আইনভঙ্গ", "প্রমাণ", "জায়গা", "গাড়ি", "বিবরণ", "জমা", "এরপর"],
  },
};

export function HowToBanner() {
  const { lang } = useLanguage();
  const key = lang === "bn" ? "bn" : "en";
  const c = COPY[key];
  const [hidden, setHidden] = useState(false);
  const [withSound, setWithSound] = useState(false);
  const [time, setTime] = useState(0);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    try { setHidden(localStorage.getItem(HIDE_KEY) === "1"); } catch {}
  }, []);

  // Silent preview on load, unless the visitor prefers less motion.
  useEffect(() => {
    setWithSound(false);
    setTime(0);
    const v = video.current;
    if (!v || hidden) return;
    v.muted = true;
    v.load();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) void v.play().catch(() => {});
  }, [key, hidden]);

  function setClosed(value: boolean) {
    setHidden(value);
    try { localStorage.setItem(HIDE_KEY, value ? "1" : "0"); } catch {}
  }

  function watch(from = 0) {
    const v = video.current;
    if (!v) return;
    v.currentTime = from;
    v.muted = false;
    setWithSound(true);
    void v.play().catch(() => {});
  }

  if (hidden) {
    return (
      <div className="mx-auto mb-6 flex max-w-3xl justify-end">
        <button type="button" onClick={() => setClosed(false)} className="press flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <Play className="h-4 w-4" /> {c.show}
        </button>
      </div>
    );
  }

  const active = STARTS[key].reduce((found, start, i) => (time >= start ? i : found), -1);
  const icon = "press rounded-md p-1.5 text-muted-foreground hover:bg-muted";

  return (
    <section aria-label={c.heading} className="mx-auto mb-8 max-w-3xl overflow-hidden rounded-2xl border bg-card shadow-md">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <p className="text-sm font-semibold">{c.heading} <span className="ml-1 font-normal text-muted-foreground">· {c.sub}</span></p>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => void video.current?.requestFullscreen?.()} aria-label={c.full} title={c.full} className={icon}>
            <Maximize2 className="h-4 w-4" />
          </button>
          <a href={`/explainer/traffix-guide-${key}.mp4`} download aria-label={c.download} title={c.download} className={icon}>
            <Download className="h-4 w-4" />
          </a>
          <button type="button" onClick={() => setClosed(true)} aria-label={c.hide} title={c.hide} className={icon}>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative aspect-video bg-muted">
        <video
          ref={video}
          className="h-full w-full"
          src={`/explainer/traffix-guide-${key}.mp4`}
          poster={`/explainer/poster-${key}.jpg`}
          preload="metadata"
          playsInline
          muted
          loop={!withSound}
          controls={withSound}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        />
        {!withSound && (
          <button type="button" onClick={() => watch()} className="press absolute right-3 top-3 flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg">
            <Volume2 className="h-4 w-4" /> {c.watch}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 px-3 py-2.5">
        {c.chapters.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => watch(STARTS[key][i])}
            aria-current={i === active ? "step" : undefined}
            className={cn("press rounded-full border px-2.5 py-1 text-xs font-medium", i === active ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {i < 7 && <span className="mr-1 opacity-70">{(i + 1).toLocaleString(key === "bn" ? "bn-BD" : "en-US")}</span>}
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
