"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";

const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 w-full items-center justify-center rounded-lg border bg-muted text-sm text-muted-foreground">
      Loading map…
    </div>
  ),
});

const DHAKA = {
  lat: Number(process.env.NEXT_PUBLIC_DEFAULT_MAP_LAT ?? 23.8103),
  lng: Number(process.env.NEXT_PUBLIC_DEFAULT_MAP_LNG ?? 90.4125),
};

interface GeoResult {
  label: string;
  fullLabel?: string;
  district: string;
  thana: string;
  lat: number;
  lon: number;
}

interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  locationLabel: string;
  district: string;
  thana: string;
  onLatLngChange: (lat: number, lng: number) => void;
  onFieldChange: (field: "locationLabel" | "district" | "thana", value: string) => void;
}

export function LocationPicker({
  latitude,
  longitude,
  locationLabel,
  district,
  thana,
  onLatLngChange,
  onFieldChange,
}: LocationPickerProps) {
  const { t } = useLanguage();
  const loc = t.report.location;
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  // Result of the automatic "where am I" attempt made when this step opens.
  const [autoState, setAutoState] = useState<"idle" | "detecting" | "found" | "approx" | "failed">("idle");
  const autoTried = useRef(false);
  // Browser's own permission for this site, and the last raw geolocation error,
  // so the UI can say exactly what is blocking an exact fix.
  const [permState, setPermState] = useState<PermissionState | "unknown">("unknown");
  const [geoDetail, setGeoDetail] = useState<string | null>(null);
  const runRef = useRef<(auto?: boolean) => Promise<void>>(async () => {});

  const [suggestions, setSuggestions] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [reverseBusy, setReverseBusy] = useState(false);

  // Which address fields the user has hand-edited — auto-fill from the map
  // never overwrites those, only empty / auto-filled ones.
  const touched = useRef({ label: false, district: false, thana: false });
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReverseKey = useRef<string | null>(null);
  const skipNextReverse = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const lat = latitude ?? DHAKA.lat;
  const lng = longitude ?? DHAKA.lng;

  const applyAddress = useCallback(
    (a: { label?: string; district?: string; thana?: string }, force: boolean) => {
      if (a.label && (force || !touched.current.label)) {
        onFieldChange("locationLabel", a.label);
        touched.current.label = false;
      }
      if (a.district && (force || !touched.current.district)) {
        onFieldChange("district", a.district);
        touched.current.district = false;
      }
      if (a.thana && (force || !touched.current.thana)) {
        onFieldChange("thana", a.thana);
        touched.current.thana = false;
      }
    },
    [onFieldChange]
  );

  // ── Reverse geocode whenever the pin moves (map click / drag, "use my
  //    location", or picking a search result) ───────────────────────────
  useEffect(() => {
    if (latitude == null || longitude == null) return;
    if (skipNextReverse.current) {
      skipNextReverse.current = false;
      return;
    }
    const key = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
    if (key === lastReverseKey.current) return;

    if (reverseTimer.current) clearTimeout(reverseTimer.current);
    reverseTimer.current = setTimeout(async () => {
      lastReverseKey.current = key;
      setReverseBusy(true);
      try {
        const res = await fetch(`/api/geocode?lat=${latitude}&lon=${longitude}`);
        if (res.ok) {
          const data = (await res.json()) as GeoResult;
          applyAddress(data, false);
        }
      } catch {
        /* leave the fields as they are */
      } finally {
        setReverseBusy(false);
      }
    }, 550);

    return () => {
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
    };
  }, [latitude, longitude, applyAddress]);

  runRef.current = useMyLocation;

  // ── Watch the browser's location permission. The moment the reporter flips
  //    it to "Allow" (address-bar icon), fetch the exact position — no reload.
  useEffect(() => {
    let status: PermissionStatus | undefined;
    let cancelled = false;
    const onChange = () => {
      if (!status) return;
      setPermState(status.state);
      if (status.state === "granted") void runRef.current(true);
    };
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((st) => {
        if (cancelled) return;
        status = st;
        setPermState(st.state);
        st.addEventListener("change", onChange);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      status?.removeEventListener("change", onChange);
    };
  }, []);

  // ── First visit to this step with no pin yet: ask the browser for the
  //    reporter's current location straight away (once). Going Back/Next
  //    keeps the pin they already have.
  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    if (latitude == null || longitude == null) void useMyLocation(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Close the suggestion list on an outside click ────────────────────
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function runSearch(value: string) {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = value.trim();
    if (q.length < 3) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = res.ok ? ((await res.json()) as { results?: GeoResult[] }) : { results: [] };
        setSuggestions(data.results ?? []);
        setActiveIdx(-1);
        setOpen((data.results ?? []).length > 0);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
  }

  function onLabelChange(value: string) {
    touched.current.label = true;
    onFieldChange("locationLabel", value);
    runSearch(value);
  }

  function pickSuggestion(s: GeoResult) {
    setOpen(false);
    setSuggestions([]);
    // We already have the address for this point — don't also reverse-geocode it.
    skipNextReverse.current = true;
    lastReverseKey.current = `${s.lat.toFixed(5)},${s.lon.toFixed(5)}`;
    applyAddress({ label: s.label, district: s.district, thana: s.thana }, true);
    onLatLngChange(s.lat, s.lon);
  }

  function onLabelKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      pickSuggestion(suggestions[activeIdx]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  function getPosition(opts: PositionOptions) {
    return new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, opts);
    });
  }

  /** Approximate position from the visitor's network (server-side lookup). */
  async function approximateFromNetwork(): Promise<boolean> {
    try {
      const res = await fetch("/api/ip-location", { cache: "no-store" });
      if (!res.ok) return false;
      const d = (await res.json()) as { lat?: number; lon?: number };
      if (typeof d.lat !== "number" || typeof d.lon !== "number") return false;
      // A network guess is only city-level, so don't turn it into an address.
      skipNextReverse.current = true;
      lastReverseKey.current = `${d.lat.toFixed(5)},${d.lon.toFixed(5)}`;
      onLatLngChange(d.lat, d.lon);
      return true;
    } catch {
      return false;
    }
  }

  async function useMyLocation(auto = false) {
    setLocateError(null);

    // Automatic attempt: try the precise GPS fix first; if the browser blocks
    // or can't produce one, fall back to an approximate network location so
    // the pin still starts near the reporter. Never shows a red error.
    if (auto) {
      setAutoState("detecting");
      setLocating(true);
      try {
        let canGps = typeof window !== "undefined" && window.isSecureContext && "geolocation" in navigator;
        if (canGps) {
          try {
            const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
            if (perm?.state === "denied") canGps = false;
          } catch {
            /* Permissions API unavailable — just try */
          }
        }
        if (canGps) {
          try {
            let pos: GeolocationPosition;
            try {
              pos = await getPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
            } catch (first) {
              if ((first as GeolocationPositionError)?.code === 1) throw first;
              pos = await getPosition({ enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 });
            }
            onLatLngChange(pos.coords.latitude, pos.coords.longitude);
            setGeoDetail(null);
            setAutoState("found");
            return;
          } catch (e) {
            const ge = e as GeolocationPositionError;
            setGeoDetail(`code ${ge?.code ?? "?"}: ${ge?.message || "no details"}`);
            /* fall back to the network location below */
          }
        }
        setAutoState((await approximateFromNetwork()) ? "approx" : "failed");
      } finally {
        setLocating(false);
      }
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setLocateError(
        `Location only works over HTTPS or on localhost — this page is open at "${window.location.host}". ` +
          `Open the app at http://localhost:3000, or drop the pin on the map.`
      );
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocateError("This browser can't share a location. Drop a pin on the map instead.");
      return;
    }

    setLocating(true);
    try {
      // Try a quick precise fix first, then fall back to a coarse
      // network/Wi-Fi fix — desktops often can't do high accuracy at all
      // and would otherwise just time out.
      let pos: GeolocationPosition;
      try {
        pos = await getPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
      } catch (first) {
        if ((first as GeolocationPositionError)?.code === 1) throw first; // permission denied — no point retrying
        pos = await getPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 });
      }
      onLatLngChange(pos.coords.latitude, pos.coords.longitude);
      setGeoDetail(null);
      setAutoState("found");
    } catch (err) {
      const code = (err as GeolocationPositionError)?.code;
      setGeoDetail(`code ${code ?? "?"}: ${(err as GeolocationPositionError)?.message || "no details"}`);
      if (latitude == null && (await approximateFromNetwork())) setAutoState("approx");
      if (code === 1) {
        setLocateError(
          "Location permission is blocked for this site. Click the location / lock icon in the address bar, " +
            "set Location to Allow, then try again — or just drop the pin on the map."
        );
      } else if (code === 2) {
        setLocateError(
          "Your device couldn't determine its location (Windows/OS location services may be turned off). " +
            "Turn them on and retry, or drop the pin on the map."
        );
      } else {
        setLocateError("Location timed out. Try once more, or drop the pin on the map.");
      }
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5">
          <MapPin className="h-4 w-4" /> {loc.violationLocation}
        </Label>
        <Button type="button" variant={autoState === "approx" || autoState === "failed" ? "default" : "outline"} size="sm" onClick={() => useMyLocation()} loading={locating}>
          {!locating && <Crosshair className="h-4 w-4" />}
          {loc.useMyLocation}
        </Button>
      </div>

      {locateError && <p role="alert" className="animate-fade-in rounded-xl bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive">{locateError}</p>}

      {autoState === "detecting" && (
        <p role="status" className="flex animate-fade-in items-center gap-2 rounded-xl bg-secondary px-3 py-2.5 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Detecting your current location… please allow location access if your browser asks.
        </p>
      )}
      {autoState === "found" && !locateError && (
        <p role="status" className="flex animate-fade-in items-center gap-2 rounded-xl bg-success/10 px-3 py-2.5 text-sm font-medium text-success">
          <MapPin className="h-4 w-4" /> Pin set to your current location. Drag it if the violation was somewhere else.
        </p>
      )}
      {autoState === "approx" && (
        <p role="status" className="flex animate-fade-in items-start gap-2 rounded-xl bg-warning/15 px-3 py-2.5 text-sm font-medium">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>This is only a rough guess</b> (city-level, from your network). Your browser hasn&apos;t shared your exact location.
            {permState === "denied" ? (
              <span className="mt-1 block font-normal">
                Location is <b>blocked for this site</b>. Click the icon left of the address bar (lock / sliders) → <b>Location → Allow</b>. This page will pick up your exact spot by itself, no reload needed. Or tap the map where the violation happened.
              </span>
            ) : (
              <span className="mt-1 block font-normal">
                Press <b>“Use my location”</b> and choose <b>Allow</b> for your real spot, or tap the map where the violation happened.
              </span>
            )}
            {geoDetail && <span className="mt-1 block text-xs font-normal text-foreground/60">Browser said: {geoDetail}</span>}
          </span>
        </p>
      )}
      {autoState === "failed" && !locateError && latitude == null && (
        <p role="status" className="animate-fade-in rounded-xl bg-secondary px-3 py-2.5 text-sm text-muted-foreground">
          Couldn&apos;t detect your location automatically. Tap the map to drop the pin, search a place below, or press “Use my location”.
        </p>
      )}

      <LeafletMap
        latitude={lat}
        longitude={lng}
        onChange={onLatLngChange}
        className="h-72 w-full rounded-lg border"
      />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {reverseBusy && <Loader2 className="h-3 w-3 animate-spin" />}
        {reverseBusy
          ? loc.lookingUpAddress
          : `${loc.tapOrDrag} — ${lat.toFixed(5)}, ${lng.toFixed(5)}`}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div ref={boxRef} className="relative sm:col-span-2 space-y-2">
          <Label htmlFor="locationLabel">{loc.landmarkLabel}</Label>
          <div className="relative">
            <Input
              id="locationLabel"
              autoComplete="off"
              placeholder={loc.landmarkPlaceholder}
              value={locationLabel}
              onChange={(e) => onLabelChange(e.target.value)}
              onKeyDown={onLabelKeyDown}
              onFocus={() => suggestions.length > 0 && setOpen(true)}
              role="combobox"
              aria-expanded={open}
              aria-controls="location-suggestions"
              aria-autocomplete="list"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </span>
          </div>

          {open && suggestions.length > 0 && (
            <ul
              id="location-suggestions"
              role="listbox"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-card p-1 shadow-md"
            >
              {suggestions.map((s, i) => (
                <li key={`${s.lat},${s.lon},${i}`} role="option" aria-selected={i === activeIdx}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(i)}
                    onClick={() => pickSuggestion(s)}
                    className={`flex w-full items-start gap-2 rounded-sm px-2 py-2 text-left text-sm ${
                      i === activeIdx ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
                    }`}
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block font-medium leading-tight">{s.label}</span>
                      {s.fullLabel && (
                        <span className="block truncate text-xs text-muted-foreground">{s.fullLabel}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Type a place name to search, or drop the pin above — the fields below fill in automatically.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="district">District</Label>
          <Input
            id="district"
            placeholder="e.g. Dhaka"
            value={district}
            onChange={(e) => {
              touched.current.district = true;
              onFieldChange("district", e.target.value);
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="thana">Thana / Upazila</Label>
          <Input
            id="thana"
            placeholder="e.g. Tejgaon"
            value={thana}
            onChange={(e) => {
              touched.current.thana = true;
              onFieldChange("thana", e.target.value);
            }}
          />
        </div>
      </div>
    </div>
  );
}
