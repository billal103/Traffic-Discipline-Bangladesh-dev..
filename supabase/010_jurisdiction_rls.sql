-- =====================================================================
-- Migration 010 (RLS) — run after 010_jurisdiction.sql has committed.
-- =====================================================================

alter table public.traffic_divisions enable row level security;
alter table public.traffic_zones enable row level security;
alter table public.traffic_zone_boundaries enable row level security;
alter table public.officer_zone_assignments enable row level security;
alter table public.officer_division_assignments enable row level security;
alter table public.report_jurisdiction_assignments enable row level security;
alter table public.report_assignment_history enable row level security;

-- ─────────────────────────────────────────────────────────────────────
-- is_staff() now also covers the two new jurisdiction roles — they are
-- staff for every purpose the existing officer/admin/super_admin roles
-- already are (reports, evidence, notifications, etc). Zone-level and
-- division-level *scoping* on top of that is added below only for the
-- new jurisdiction tables; reports/report_evidence themselves keep
-- their existing blanket staff policy in this pass (see plan: scoping
-- those is deferred to the zone/division dashboard follow-up so no
-- existing officer is locked out mid-migration).
-- ─────────────────────────────────────────────────────────────────────

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select role in ('officer', 'admin', 'super_admin', 'division_admin', 'zone_supervisor')
     from public.profiles where id = auth.uid()),
    false
  );
$$;

-- ─────────────────────────────────────────────────────────────────────
-- Scoping helpers
-- ─────────────────────────────────────────────────────────────────────

create or replace function public.is_zone_assigned(p_zone_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.officer_zone_assignments
    where officer_id = auth.uid() and zone_id = p_zone_id and is_active
  );
$$;

create or replace function public.is_division_assigned(p_division_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.officer_division_assignments
    where admin_id = auth.uid() and division_id = p_division_id and is_active
  );
$$;

-- ─────────────────────────────────────────────────────────────────────
-- traffic_divisions / traffic_zones — public read (active only),
-- staff read all, admin write. Mirrors violation_categories' shape.
-- ─────────────────────────────────────────────────────────────────────

create policy "divisions: public read active" on public.traffic_divisions
  for select using (is_active or public.is_staff());

create policy "divisions: admin write" on public.traffic_divisions
  for all using (public.is_admin()) with check (public.is_admin());

create policy "zones: public read active" on public.traffic_zones
  for select using (is_active or public.is_staff());

create policy "zones: admin write" on public.traffic_zones
  for all using (public.is_admin()) with check (public.is_admin());

-- Division admins may also create/update zones within their own division.
create policy "zones: division admin write own division" on public.traffic_zones
  for all
  using (public.is_division_assigned(division_id))
  with check (public.is_division_assigned(division_id));

-- ─────────────────────────────────────────────────────────────────────
-- traffic_zone_boundaries — staff read; only an admin (or the division
-- admin for that zone's division) may submit/verify/activate a boundary.
-- No DELETE policy — boundaries are deactivated, never removed, to keep
-- assignment history meaningful (spec §5 "support boundary replacement
-- without losing historical assignments").
-- ─────────────────────────────────────────────────────────────────────

create policy "boundaries: staff read" on public.traffic_zone_boundaries
  for select using (public.is_staff());

-- The jurisdiction engine (src/lib/jurisdiction/engine.ts) runs the
-- point-in-polygon match using the SAME session that submitted the
-- report — which, for an anonymous or just-registered citizen, is not
-- staff. Active + verified boundaries are DMP-approved jurisdiction
-- lines, not sensitive data, so they're readable by anyone; this is
-- what makes automatic routing actually work for citizen submissions
-- once real boundaries are activated (unverified/inactive drafts stay
-- staff-only via the policy above).
create policy "boundaries: public read active verified" on public.traffic_zone_boundaries
  for select using (is_active and is_verified);

create policy "boundaries: admin write" on public.traffic_zone_boundaries
  for insert with check (public.is_admin());

create policy "boundaries: admin update" on public.traffic_zone_boundaries
  for update using (public.is_admin()) with check (public.is_admin());

create policy "boundaries: division admin submit own division" on public.traffic_zone_boundaries
  for insert
  with check (
    exists (select 1 from public.traffic_zones z where z.id = zone_id and public.is_division_assigned(z.division_id))
  );

-- ─────────────────────────────────────────────────────────────────────
-- officer_zone_assignments / officer_division_assignments — the
-- assignee reads their own rows; admins (global or for that division)
-- manage all.
-- ─────────────────────────────────────────────────────────────────────

create policy "officer zone assignments: own read" on public.officer_zone_assignments
  for select using (officer_id = auth.uid());

create policy "officer zone assignments: admin manage" on public.officer_zone_assignments
  for all using (public.is_admin()) with check (public.is_admin());

create policy "officer zone assignments: division admin manage own division" on public.officer_zone_assignments
  for all
  using (exists (select 1 from public.traffic_zones z where z.id = zone_id and public.is_division_assigned(z.division_id)))
  with check (exists (select 1 from public.traffic_zones z where z.id = zone_id and public.is_division_assigned(z.division_id)));

create policy "officer division assignments: own read" on public.officer_division_assignments
  for select using (admin_id = auth.uid());

create policy "officer division assignments: admin manage" on public.officer_division_assignments
  for all using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────────────
-- report_jurisdiction_assignments / report_assignment_history —
-- zone-scoped for officers/supervisors, division-scoped for division
-- admins, unrestricted for admin/super_admin. No INSERT/UPDATE policy
-- for anyone: all writes go through the SECURITY DEFINER
-- assign_report_jurisdiction() RPC below, the same pattern create_report
-- already uses so an anonymous citizen's own submission can trigger the
-- very first assignment row.
-- ─────────────────────────────────────────────────────────────────────

create policy "jurisdiction assignments: zone staff read" on public.report_jurisdiction_assignments
  for select using (zone_id is not null and public.is_zone_assigned(zone_id));

create policy "jurisdiction assignments: division admin read" on public.report_jurisdiction_assignments
  for select using (division_id is not null and public.is_division_assigned(division_id));

create policy "jurisdiction assignments: admin read all" on public.report_jurisdiction_assignments
  for select using (public.is_admin());

create policy "assignment history: zone staff read" on public.report_assignment_history
  for select using (
    (to_zone_id is not null and public.is_zone_assigned(to_zone_id))
    or (from_zone_id is not null and public.is_zone_assigned(from_zone_id))
  );

create policy "assignment history: division admin read" on public.report_assignment_history
  for select using (
    (to_division_id is not null and public.is_division_assigned(to_division_id))
    or (from_division_id is not null and public.is_division_assigned(from_division_id))
  );

create policy "assignment history: admin read all" on public.report_assignment_history
  for select using (public.is_admin());

-- ─────────────────────────────────────────────────────────────────────
-- assign_report_jurisdiction — the only write path for the two tables
-- above. Upserts the current assignment and appends a history row in
-- one call. Callable by anon/authenticated because the automatic
-- engine runs inside the same request as a citizen's (possibly
-- anonymous) report submission; manual reassignment is still gated
-- upstream by requireRole(ADMIN_ROLES) in the server action that calls
-- this RPC.
-- ─────────────────────────────────────────────────────────────────────

create or replace function public.assign_report_jurisdiction(
  p_report_id uuid,
  p_division_id uuid,
  p_zone_id uuid,
  p_method text,
  p_matched_boundary_id uuid,
  p_status text,
  p_review_reason text,
  p_assigned_by uuid,
  p_reason text
)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  prev record;
begin
  if p_method not in ('auto', 'manual') then
    raise exception 'invalid assignment method: %', p_method;
  end if;
  if p_status not in ('assigned', 'manual_review') then
    raise exception 'invalid assignment status: %', p_status;
  end if;

  select zone_id, division_id into prev
  from public.report_jurisdiction_assignments
  where report_id = p_report_id;

  insert into public.report_jurisdiction_assignments
    (report_id, division_id, zone_id, method, matched_boundary_id, status, review_reason, assigned_by)
  values
    (p_report_id, p_division_id, p_zone_id, p_method, p_matched_boundary_id, p_status, p_review_reason, p_assigned_by)
  on conflict (report_id) do update set
    division_id = excluded.division_id,
    zone_id = excluded.zone_id,
    method = excluded.method,
    matched_boundary_id = excluded.matched_boundary_id,
    status = excluded.status,
    review_reason = excluded.review_reason,
    assigned_by = excluded.assigned_by,
    updated_at = now();

  insert into public.report_assignment_history
    (report_id, from_zone_id, to_zone_id, from_division_id, to_division_id, changed_by, reason)
  values
    (p_report_id, prev.zone_id, p_zone_id, prev.division_id, p_division_id, p_assigned_by, p_reason);
end;
$$;

revoke all on function public.assign_report_jurisdiction(uuid, uuid, uuid, text, uuid, text, text, uuid, text) from public;
grant execute on function public.assign_report_jurisdiction(uuid, uuid, uuid, text, uuid, text, text, uuid, text) to anon, authenticated;
