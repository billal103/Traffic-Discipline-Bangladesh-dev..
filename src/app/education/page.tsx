"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/site/navbar";
import { PageHeader } from "@/components/site/page-header";
import { Footer } from "@/components/site/footer";
import { Card, CardContent } from "@/components/ui/card";
import { EDUCATION_TOPICS } from "@/lib/education-content";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  Search, X, BookOpen, OctagonAlert, TrafficCone, MoveHorizontal, Bus,
  ParkingCircleOff, Footprints, Zap, ShieldCheck,
} from "lucide-react";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "book-open": BookOpen,
  "octagon-alert": OctagonAlert,
  "traffic-cone": TrafficCone,
  "move-horizontal": MoveHorizontal,
  bus: Bus,
  "parking-circle-off": ParkingCircleOff,
  footprints: Footprints,
  zap: Zap,
  "shield-check": ShieldCheck,
};

export default function EducationPage() {
  const { t, lang } = useLanguage();
  const [q, setQ] = useState("");
  const topics = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return EDUCATION_TOPICS;
    return EDUCATION_TOPICS.filter((x) => [x.title_en, x.summary_en, x.title_bn, x.summary_bn].some((v) => v.toLowerCase().includes(n)));
  }, [q]);

  return (
    <>
      <Navbar />
      <main id="main-content" className="container py-12">
        <PageHeader kicker={t.education.bilingualKicker} title={t.education.title} subtitle={t.education.subtitle} className="mb-10" />

        <div className="relative mx-auto mb-8 max-w-md animate-fade-up">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={lang === "bn" ? "বিষয় খুঁজুন…" : "Search topics…"}
            aria-label={lang === "bn" ? "বিষয় খুঁজুন" : "Search topics"}
            className="h-11 w-full rounded-xl border bg-card pl-10 pr-10 text-sm outline-none transition-shadow focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {topics.length === 0 && (
          <p className="animate-fade-in py-12 text-center text-sm text-muted-foreground">{lang === "bn" ? "কিছু পাওয়া যায়নি।" : "No topics match your search."}</p>
        )}

        <div key={q} className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((topic) => {
            const Icon = ICONS[topic.icon] ?? BookOpen;
            return (
              <Link key={topic.slug} href={`/education/${topic.slug}`}>
                <Card className="card-lift group h-full">
                  <CardContent className="p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    {lang === "en" ? (
                      <>
                        <p className="mt-4 font-semibold">{topic.title_en}</p>
                        <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{topic.summary_en}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-bangla mt-4 font-semibold">{topic.title_bn}</p>
                        <p className="font-bangla mt-2 text-sm text-muted-foreground line-clamp-2">{topic.summary_bn}</p>
                      </>
                    )}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </main>
      <Footer />
    </>
  );
}
