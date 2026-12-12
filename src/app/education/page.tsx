"use client";

import Link from "next/link";
import { Navbar } from "@/components/site/navbar";
import { PageHeader } from "@/components/site/page-header";
import { Footer } from "@/components/site/footer";
import { Card, CardContent } from "@/components/ui/card";
import { EDUCATION_TOPICS } from "@/lib/education-content";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  BookOpen, OctagonAlert, TrafficCone, MoveHorizontal, Bus,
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

  return (
    <>
      <Navbar />
      <main id="main-content" className="container py-12">
        <PageHeader kicker={t.education.bilingualKicker} title={t.education.title} subtitle={t.education.subtitle} className="mb-10" />

        <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EDUCATION_TOPICS.map((topic) => {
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
