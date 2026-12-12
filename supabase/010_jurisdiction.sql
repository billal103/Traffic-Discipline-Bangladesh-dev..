-- =====================================================================
-- Migration 010 — DMP Jurisdiction Mapping (Divisions, Zones, Boundaries,
-- Assignment Engine, Notification scoping).
-- Run AFTER 010a_role_enum.sql has committed on its own.
-- Run 010_jurisdiction_rls.sql immediately after this file.
--
-- IMPORTANT: no verified official DMP zone boundary GeoJSON exists yet.
-- Zones are seeded empty; boundaries are added/verified through the admin
-- UI. Until a boundary is both `is_verified` and `is_active`, the
-- jurisdiction engine (src/lib/jurisdiction/engine.ts) cannot match a
-- report to it — every report lands in manual review by design. See
-- docs/JURISDICTION.md.
-- =====================================================================

-- ─────────────────────────────────────────────────────────────────────
-- Traffic Divisions
-- ─────────────────────────────────────────────────────────────────────

create table public.traffic_divisions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_en text not null,
  name_bn text not null,
  control_room_name text,
  control_room_phone text,
  control_room_address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger traffic_divisions_set_updated_at
  before update on public.traffic_divisions
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────
-- Traffic Zones — belong to exactly one division. Created empty by
-- admins; nothing here is pre-seeded.
-- ─────────────────────────────────────────────────────────────────────

create table public.traffic_zones (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references public.traffic_divisions (id) on delete cascade,
  slug text not null,
  name_en text not null,
  name_bn text not null,
  control_room_name text,
  control_room_phone text,
  control_room_address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (division_id, slug)
);

create index traffic_zones_division_idx on public.traffic_zones (division_id);

create trigger traffic_zones_set_updated_at
  before update on public.traffic_zones
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────
-- Zone boundaries — versioned. A new submission is unverified/inactive
-- until an admin approves + activates it, which deactivates whatever
-- was previously active for that zone (but never deletes it — history
-- is preserved for audit purposes).
-- ─────────────────────────────────────────────────────────────────────

create table public.traffic_zone_boundaries (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.traffic_zones (id) on delete cascade,
  version int not null,
  geojson jsonb not null,              -- a single GeoJSON Polygon or MultiPolygon geometry
  source text,                          -- e.g. "DMP official handover, 2026-03", "admin sketch — provisional"
  is_verified boolean not null default false,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  effective_from timestamptz,
  effective_to timestamptz,
  is_active boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (zone_id, version)
);

create index traffic_zone_boundaries_zone_idx on public.traffic_zone_boundaries (zone_id);

-- Only one active boundary per zone at a time.
create unique index traffic_zone_boundaries_one_active_idx
  on public.traffic_zone_boundaries (zone_id)
  where is_active;

-- A boundary usable by the routing engine: active AND verified.
create index traffic_zone_boundaries_routable_idx
  on public.traffic_zone_boundaries (zone_id)
  where is_active and is_verified;

-- ─────────────────────────────────────────────────────────────────────
-- Officer ↔ Zone and Admin ↔ Division assignments
-- ─────────────────────────────────────────────────────────────────────

create table public.officer_zone_assignments (
  id uuid primary key default gen_random_uuid(),
  officer_id uuid not null references public.profiles (id) on delete cascade,
  zone_id uuid not null references public.traffic_zones (id) on delete cascade,
  is_supervisor boolean not null default false,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  is_active boolean not null default true
);

create index officer_zone_assignments_officer_idx on public.officer_zone_assignments (officer_id) where is_active;
create index officer_zone_assignments_zone_idx on public.officer_zone_assignments (zone_id) where is_active;

-- One active assignment per (officer, zone) pair.
create unique index officer_zone_assignments_unique_active_idx
  on public.officer_zone_assignments (officer_id, zone_id)
  where is_active;

create table public.officer_division_assignments (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles (id) on delete cascade,
  division_id uuid not null references public.traffic_divisions (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  is_active boolean not null default true
);

create index officer_division_assignments_admin_idx on public.officer_division_assignments (admin_id) where is_active;
create index officer_division_assignments_division_idx on public.officer_division_assignments (division_id) where is_active;

create unique index officer_division_assignments_unique_active_idx
  on public.officer_division_assignments (admin_id, division_id)
  where is_active;

-- ─────────────────────────────────────────────────────────────────────
-- Report jurisdiction assignment — one row per report, written by the
-- jurisdiction engine (src/lib/jurisdiction/engine.ts) or by a manual
-- admin reassignment through the Manual Review Queue.
-- ─────────────────────────────────────────────────────────────────────

create table public.report_jurisdiction_assignments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.reports (id) on delete cascade,
  division_id uuid references public.traffic_divisions (id) on delete set null,
  zone_id uuid references public.traffic_zones (id) on delete set null,
  method text not null check (method in ('auto', 'manual')),
  matched_boundary_id uuid references public.traffic_zone_boundaries (id) on delete set null,
  status text not null check (status in ('assigned', 'manual_review')),
  review_reason text,                  -- e.g. 'missing_gps', 'invalid_gps', 'no_matching_zone', 'overlapping_zones'
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index report_jurisdiction_assignments_zone_idx on public.report_jurisdiction_assignments (zone_id);
create index report_jurisdiction_assignments_division_idx on public.report_jurisdiction_assignments (division_id);
create index report_jurisdiction_assignments_status_idx on public.report_jurisdiction_assignments (status);

create trigger report_jurisdiction_assignments_set_updated_at
  before update on public.report_jurisdiction_assignments
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────
-- Assignment history — append-only, mirrors report_status_history.
-- ─────────────────────────────────────────────────────────────────────

create table public.report_assignment_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  from_zone_id uuid references public.traffic_zones (id) on delete set null,
  to_zone_id uuid references public.traffic_zones (id) on delete set null,
  from_division_id uuid references public.traffic_divisions (id) on delete set null,
  to_division_id uuid references public.traffic_divisions (id) on delete set null,
  changed_by uuid references public.profiles (id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create index report_assignment_history_report_idx on public.report_assignment_history (report_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────
-- Optional, citizen-supplied-if-available GPS accuracy. Its absence is
-- never treated as "missing GPS" by the jurisdiction engine — only a
-- present-and-too-large value triggers manual review.
-- ─────────────────────────────────────────────────────────────────────

alter table public.reports
  add column if not exists gps_accuracy_meters real;

-- ─────────────────────────────────────────────────────────────────────
-- Notification scoping + dedup (spec §9: "deduplicated and must only
-- reach authorized recipients"). division_id/zone_id are nullable and
-- exist so a future zone/division dashboard can filter its own
-- notification feed; dedup_key stops the same event from notifying the
-- same recipient twice (e.g. a retried dispatch after a transient error).
-- ─────────────────────────────────────────────────────────────────────

alter table public.notifications
  add column if not exists division_id uuid references public.traffic_divisions (id) on delete set null,
  add column if not exists zone_id uuid references public.traffic_zones (id) on delete set null,
  add column if not exists dedup_key text;

create unique index if not exists notifications_recipient_dedup_idx
  on public.notifications (recipient_id, dedup_key)
  where dedup_key is not null;

-- Enable Realtime delivery for notifications (dashboards subscribe via
-- postgres_changes — see src/lib/notifications/use-realtime-notifications.ts).
-- A no-op if the table is already a publication member.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────
-- Seed: the 8 DMP Traffic Divisions (names confirmed via dmp.gov.bd).
-- No zones, no boundaries, no control-room contact details — those are
-- filled in by admins through the new /admin/jurisdiction UI with real,
-- verifiable information rather than invented here.
-- ─────────────────────────────────────────────────────────────────────

insert into public.traffic_divisions (slug, name_en, name_bn) values
  ('ramna', 'Ramna Traffic Division', 'রমনা ট্রাফিক বিভাগ'),
  ('lalbagh', 'Lalbagh Traffic Division', 'লালবাগ ট্রাফিক বিভাগ'),
  ('motijheel', 'Motijheel Traffic Division', 'মতিঝিল ট্রাফিক বিভাগ'),
  ('wari', 'Wari Traffic Division', 'ওয়ারী ট্রাফিক বিভাগ'),
  ('uttara', 'Uttara Traffic Division', 'উত্তরা ট্রাফিক বিভাগ'),
  ('gulshan', 'Gulshan Traffic Division', 'গুলশান ট্রাফিক বিভাগ'),
  ('mirpur', 'Mirpur Traffic Division', 'মিরপুর ট্রাফিক বিভাগ'),
  ('tejgaon', 'Tejgaon Traffic Division', 'তেজগাঁও ট্রাফিক বিভাগ')
on conflict (slug) do nothing;
