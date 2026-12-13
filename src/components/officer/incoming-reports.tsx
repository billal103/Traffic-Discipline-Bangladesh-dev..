"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, MapPin, Timer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Offer = {
  report_id: string;
  report_code: string;
  category: string | null;
  zone_name: string;
  distance_m: number | null;
  expires_at: string;
  location_label: string | null;
  vehicle_registration: string | null;
};

const POLL_MS = 5000;

function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.12;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => void ctx.close();
  } catch {
    // sound is a nicety; browsers may block it until the page is clicked
  }
}

/** Reports offered to the signed-in officer's zone, with a countdown to auto-assignment. */
export function IncomingReports() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [offers, setOffers] = useState<Offer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const seen = useRef(new Set<string>());

  const load = useCallback(async () => {
    await supabase.rpc("dispatch_tick"); // backup timer if pg_cron is off
    const { data, error } = await supabase.rpc("my_dispatch_offers");
    if (error) return; // migration 014 not installed
    const list = (data ?? []) as Offer[];
    const fresh = list.filter((o) => !seen.current.has(o.report_id));
    fresh.forEach((o) => seen.current.add(o.report_id));
    if (fresh.length) beep();
    setOffers((prev) => {
      if (prev.length > list.length) router.refresh(); // something was assigned
      return list;
    });
  }, [supabase, router]);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [load]);

  async function pick(offer: Offer) {
    setBusy(offer.report_id);
    const { data, error } = await supabase.rpc("claim_report", { p_report: offer.report_id });
    setBusy(null);
    setMessage(
      !error && data === "ok"
        ? `${offer.report_code} is yours — see My Cases.`
        : data === "taken"
          ? `${offer.report_code} was already taken.`
          : "Couldn't pick this report."
    );
    await load();
    router.refresh();
  }

  if (offers.length === 0 && !message) return null;

  return (
    <section aria-label="Incoming reports" className="mb-8 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <BellRing className="h-5 w-5 text-primary" /> Incoming near your zone ({offers.length})
      </h2>
      {message && <p role="status" className="rounded-lg bg-muted px-4 py-2 text-sm">{message}</p>}
      {offers.map((o) => {
        const left = Math.max(0, Math.round((new Date(o.expires_at).getTime() - now) / 1000));
        return (
          <Card key={o.report_id} className="anim-pop border-primary/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="font-semibold">
                  <Link href={`/officer/reports/${o.report_id}`} className="text-primary hover:underline">{o.report_code}</Link>
                  <span className="ml-2 text-sm font-normal text-muted-foreground">{o.category} {o.vehicle_registration ? `· ${o.vehicle_registration}` : ""}</span>
                </p>
                <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{o.location_label || o.zone_name}{o.distance_m != null ? ` · ${(o.distance_m / 1000).toFixed(1)} km from box` : ""}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`flex items-center gap-1 font-mono text-sm font-semibold ${left <= 30 ? "text-primary" : ""}`}>
                  <Timer className="h-4 w-4" /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
                </span>
                <Button onClick={() => pick(o)} loading={busy === o.report_id}>Pick report</Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
