# DMP Jurisdiction Mapping — Foundation Pass

This document covers the Traffic Division/Zone structure, the automatic GPS
routing engine, and what's still required before auto-routing is meaningful in
production. It's additive to the existing reporting/case-management system —
see `README.md` / `PRODUCTION_READINESS.md` / `SECURITY_AUDIT.md` for the base
app.

## What exists today

- **8 Traffic Divisions** (Ramna, Lalbagh, Motijheel, Wari, Uttara, Gulshan,
  Mirpur, Tejgaon), seeded by `supabase/010_jurisdiction.sql`, names confirmed
  against `dmp.gov.bd`.
- **Zero zones, zero boundaries** — seeded intentionally empty. Admins create
  zones and submit boundaries through `/admin/jurisdiction`.
- Two new roles: `division_admin` (oversees a division's zones) and
  `zone_supervisor` (a zone's lead officer) — alongside the existing
  `citizen` / `officer` / `admin` / `super_admin`.
- A jurisdiction assignment engine (`src/lib/jurisdiction/`) that runs
  automatically on every new report submission (`src/app/report/actions.ts`).
- A Manual Review Queue (`/admin/jurisdiction`, "Review Queue" tab) for
  reports the engine couldn't route.
- Zone-officer notifications (in-app, via the existing dispatcher) fan out on
  a successful automatic or manual assignment, delivered live to the officer
  dashboard via Supabase Realtime.

## Why every report currently lands in Manual Review — this is intended

The jurisdiction engine will **only** auto-assign a report to a zone whose
boundary is both `is_active` and `is_verified` in `traffic_zone_boundaries`.
Right after this migration, no zone has *any* boundary at all, so:

- 0 matching boundaries → every report gets `status = 'manual_review'`,
  `review_reason = 'no_matching_zone'`.

This is exactly what the spec requires (§5: *"do not activate automatic
GPS-based jurisdiction routing until the corresponding boundaries have been
verified"*) — it is not a bug, and should not be "fixed" by relaxing the
verified/active requirement.

## What's needed before auto-routing does anything

For each zone that should participate in automatic routing:

1. An admin creates the zone under its division (`/admin/jurisdiction` →
   "Divisions & Zones").
2. Someone submits a real boundary — a GeoJSON `Polygon`/`MultiPolygon`
   **geometry** (not a `Feature`) from an authoritative DMP source — via
   "Boundaries" → "Submit a zone boundary". It's saved as version N,
   `is_verified = false`, `is_active = false`.
3. An admin/super_admin previews it on the map and clicks
   "Approve & activate". This sets `is_verified = true`, `is_active = true`,
   `verified_by`/`verified_at`, and deactivates (not deletes —
   `effective_to` is stamped, the row stays for history) whatever boundary
   was previously active for that zone.
4. From that point on, a report whose GPS point falls inside that boundary
   auto-assigns to the zone. A point inside **more than one** verified+active
   boundary (an overlap that hasn't been caught by boundary review) still
   goes to manual review rather than guessing.

**No official DMP zone boundary GeoJSON currently exists in this
repository or was fabricated for it.** I searched for a structured,
authoritative source (`dmp.gov.bd`, news coverage) and found only the 8
division names and two broad command posts (Traffic-North/Traffic-South,
tied to a named officer's contact, not a zone boundary) — no per-zone
addresses or geometry. Division/zone "control room" contact fields are left
blank for the same reason, to be filled in by an admin with real information.

## Jurisdiction Assignment Engine

- `src/lib/jurisdiction/point-in-polygon.ts` — pure ray-casting
  point-in-polygon, handles polygon holes and `MultiPolygon`. No I/O.
- `src/lib/jurisdiction/decide.ts` — pure decision logic (`decideJurisdiction`):
  missing GPS, invalid GPS/accuracy (>500m when accuracy is reported;
  *absence* of an accuracy value is never treated as missing GPS), zero
  matches, exactly one match, multiple matches. No I/O — this is what
  `tests/jurisdiction.test.ts` exercises directly.
- `src/lib/jurisdiction/engine.ts` — I/O wrapper (`assignJurisdiction`,
  `manuallyAssignJurisdiction`): loads active+verified boundaries, calls
  `decideJurisdiction`, persists via the `assign_report_jurisdiction` RPC
  (`SECURITY DEFINER`, so it works from an anonymous reporter's own session —
  same pattern as the existing `create_report` RPC), and fans out a
  notification on a successful auto-assignment.

## Roles & access (this pass)

- `division_admin` / `zone_supervisor` count as "staff" everywhere `officer`
  already did (reports, evidence, notifications) — **scoping** those down to
  a division/zone is deferred to the dashboard follow-up pass, so no existing
  officer workflow changes.
- The **new** jurisdiction tables (`traffic_zones`, `traffic_zone_boundaries`,
  `officer_zone_assignments`, `officer_division_assignments`,
  `report_jurisdiction_assignments`, `report_assignment_history`) are scoped
  by RLS to the caller's own zone/division assignment, or to `admin`/
  `super_admin` for everything. See `supabase/010_jurisdiction_rls.sql`.
- Only `admin`/`super_admin` may approve + activate a boundary, or create a
  division or grant/revoke `division_admin` assignments.

## Deliberately deferred to a follow-up pass

- Per-zone and per-division dashboards (the stats/charts/map views described
  in spec §7–8). The officer dashboard's new notification bell
  (`src/components/officer/notification-bell.tsx`) is the first real
  consumer of the Realtime notification pipeline, proving it end-to-end.
- The 6-layer Leaflet map (division/zone boundaries, submitted/verified/
  unassigned reports, hotspots) — the boundary admin tool has a single-layer
  preview map (`src/components/map/boundary-preview-map.tsx`) for now.
- Scoping `reports`/`report_evidence` RLS down to a zone officer's own zone
  (today every officer/zone_supervisor/division_admin can still read every
  report, same as before this pass).
- A citizen-facing "your report went to <zone>" surface (the data is there —
  `name_en`/`name_bn` on divisions/zones — the citizen dashboard/tracker UI
  isn't wired up to show it yet).

## Applying the migrations

`node scripts/apply-migrations.mjs <DATABASE_URL>` runs every file in
`supabase/` in order, including `010a_role_enum.sql` and
`010_jurisdiction*.sql`. The script's file list had drifted (it was missing
`007`/`008`/`009`, already in the repo from earlier milestones) — that's
fixed as part of this change.
