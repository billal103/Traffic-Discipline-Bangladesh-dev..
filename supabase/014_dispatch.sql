-- =====================================================================
-- Migration 014 — report dispatch to traffic boxes
-- Run after 012_dmp_zones_seed.sql.
--
-- New report -> nearest zone (less busy one when it sits between two) ->
-- every officer of that zone is notified -> first to "pick" owns it ->
-- nobody within accept_seconds: auto-assigned to the least busy officer.
--
-- Nationwide: add divisions (with their city), zones, traffic posts and
-- officer assignments as data. No code change needed.
-- Only reports filed AFTER this migration are dispatched.
-- =====================================================================

alter table public.traffic_divisions add column if not exists city text not null default 'Dhaka';

create table if not exists public.traffic_posts (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references public.traffic_zones (id) on delete cascade,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  is_active boolean not null default true,
  is_verified boolean not null default false,  -- false = approximate position
  created_at timestamptz not null default now(),
  unique (zone_id, name)
);
create index if not exists traffic_posts_geo_idx on public.traffic_posts (latitude, longitude) where is_active;

create table if not exists public.dispatch_settings (
  city text primary key,                       -- 'default' applies everywhere else
  accept_seconds integer not null default 120 check (accept_seconds between 30 and 3600),
  max_distance_m integer not null default 8000,
  border_margin_m integer not null default 600, -- "between two zones" tolerance
  enabled boolean not null default true
);
insert into public.dispatch_settings (city) values ('default') on conflict do nothing;

create table if not exists public.report_dispatches (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.reports (id) on delete cascade,
  zone_id uuid references public.traffic_zones (id) on delete set null,
  post_id uuid references public.traffic_posts (id) on delete set null,
  distance_m integer,
  status text not null check (status in ('offered', 'assigned', 'unroutable', 'cancelled')),
  offered_at timestamptz not null default now(),
  expires_at timestamptz,
  assigned_officer uuid references public.profiles (id) on delete set null,
  method text check (method in ('picked', 'auto', 'manual')),
  assigned_at timestamptz
);
create index if not exists report_dispatches_due_idx on public.report_dispatches (expires_at) where status = 'offered';
create index if not exists report_dispatches_zone_idx on public.report_dispatches (zone_id, status);

alter table public.traffic_posts enable row level security;
alter table public.dispatch_settings enable row level security;
alter table public.report_dispatches enable row level security;

drop policy if exists "posts: staff read" on public.traffic_posts;
create policy "posts: staff read" on public.traffic_posts for select using (public.is_staff());
drop policy if exists "posts: admin write" on public.traffic_posts;
create policy "posts: admin write" on public.traffic_posts for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "dispatch settings: staff read" on public.dispatch_settings;
create policy "dispatch settings: staff read" on public.dispatch_settings for select using (public.is_staff());
drop policy if exists "dispatch settings: admin write" on public.dispatch_settings;
create policy "dispatch settings: admin write" on public.dispatch_settings for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "dispatches: staff read" on public.report_dispatches;
create policy "dispatches: staff read" on public.report_dispatches for select using (public.is_staff());

-- ── helpers ──────────────────────────────────────────────────────────

create or replace function public.geo_distance_m(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable as $$
  select 111320 * sqrt(power(a_lat - b_lat, 2) + power((a_lng - b_lng) * cos(radians(a_lat)), 2));
$$;

-- officers who can actually work a case (RLS lets only role 'officer' update reports)
create or replace function public.zone_officers(p_zone uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from public.officer_zone_assignments a
  join public.profiles p on p.id = a.officer_id
  where a.zone_id = p_zone and a.is_active and p.is_active and p.role = 'officer';
$$;

create or replace function public.zone_open_load(p_zone uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.report_dispatches d
  join public.reports r on r.id = d.report_id
  where d.zone_id = p_zone and d.status in ('offered', 'assigned')
    and r.status::text not in ('action_taken', 'closed', 'rejected', 'duplicate')
    and r.created_at > now() - interval '30 days';
$$;

-- nearest zone; if others are within the border margin, the least loaded wins
create or replace function public.pick_dispatch_zone(p_lat double precision, p_lng double precision)
returns table (zone_id uuid, post_id uuid, distance_m integer)
language sql stable security definer set search_path = public as $$
  with s as (select * from public.dispatch_settings where city = 'default'),
  per_zone as (
    select distinct on (p.zone_id) p.zone_id, p.id as post_id,
           public.geo_distance_m(p_lat, p_lng, p.latitude, p.longitude) as dist
    from public.traffic_posts p
    join public.traffic_zones z on z.id = p.zone_id and z.is_active, s
    where p.is_active
      and p.latitude between p_lat - s.max_distance_m / 111320.0 and p_lat + s.max_distance_m / 111320.0
      and exists (select 1 from public.zone_officers(p.zone_id))
    order by p.zone_id, dist
  )
  select z.zone_id, z.post_id, round(z.dist)::integer
  from per_zone z, s
  where z.dist <= s.max_distance_m
    and z.dist <= (select min(dist) from per_zone) + s.border_margin_m
  order by public.zone_open_load(z.zone_id), z.dist
  limit 1;
$$;

create or replace function public.dispatch_notify(p_officer uuid, p_report uuid, p_zone uuid, p_key text, p_title text, p_body text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (recipient_id, report_id, channel, title, body, zone_id, division_id, dedup_key)
  select p_officer, p_report, 'in_app', p_title, p_body, z.id, z.division_id, p_key || ':' || p_report::text
  from public.traffic_zones z where z.id = p_zone
  on conflict (recipient_id, dedup_key) where dedup_key is not null do nothing;
$$;

-- ── offer a new report ───────────────────────────────────────────────

create or replace function public.dispatch_report(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.reports%rowtype;
  v_zone uuid;
  v_post uuid;
  v_dist integer;
  v_secs integer;
  v_on boolean;
  v_officer uuid;
begin
  select * into r from public.reports where id = p_report;
  if not found or r.officer_id is not null then return; end if;
  select enabled into v_on from public.dispatch_settings where city = 'default';
  if not coalesce(v_on, false) then return; end if;

  if r.latitude is not null and r.longitude is not null then
    select zone_id, post_id, distance_m into v_zone, v_post, v_dist
    from public.pick_dispatch_zone(r.latitude, r.longitude);
  end if;

  if v_zone is null then
    insert into public.report_dispatches (report_id, status) values (p_report, 'unroutable') on conflict (report_id) do nothing;
    return;
  end if;

  select coalesce(c.accept_seconds, d.accept_seconds) into v_secs
  from public.traffic_zones z
  join public.traffic_divisions v on v.id = z.division_id
  left join public.dispatch_settings c on c.city = v.city
  join public.dispatch_settings d on d.city = 'default'
  where z.id = v_zone;

  insert into public.report_dispatches (report_id, zone_id, post_id, distance_m, status, expires_at)
  values (p_report, v_zone, v_post, v_dist, 'offered', now() + make_interval(secs => v_secs))
  on conflict (report_id) do nothing;

  for v_officer in select * from public.zone_officers(v_zone) loop
    perform public.dispatch_notify(v_officer, p_report, v_zone, 'offer',
      'New report nearby: ' || r.report_code,
      'Pick it within ' || (v_secs / 60) || ' min or it will be auto-assigned. ' || coalesce(r.location_label, ''));
  end loop;
end;
$$;

-- ── give a report to one officer (picked or auto) ────────────────────

create or replace function public.dispatch_complete(p_report uuid, p_officer uuid, p_method text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  d public.report_dispatches%rowtype;
  v_division uuid;
  v_code text;
begin
  update public.reports set officer_id = p_officer, assigned_at = now()
  where id = p_report and officer_id is null
  returning report_code into v_code;
  if v_code is null then return false; end if;

  update public.report_dispatches
     set status = 'assigned', assigned_officer = p_officer, method = p_method, assigned_at = now()
   where report_id = p_report
  returning * into d;

  select division_id into v_division from public.traffic_zones where id = d.zone_id;

  insert into public.report_jurisdiction_assignments (report_id, division_id, zone_id, method, status, review_reason)
  values (p_report, v_division, d.zone_id, 'auto', 'assigned', null)
  on conflict (report_id) do update
    set division_id = excluded.division_id, zone_id = excluded.zone_id,
        method = 'auto', status = 'assigned', review_reason = null;

  if p_method = 'auto' then
    perform public.dispatch_notify(p_officer, p_report, d.zone_id, 'auto',
      'Report auto-assigned to you: ' || v_code,
      'Nobody picked it in time. It is now in My Cases.');
  end if;
  return true;
end;
$$;

-- ── officer presses "Pick" ───────────────────────────────────────────

create or replace function public.claim_report(p_report uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  d public.report_dispatches%rowtype;
  v_role text;
begin
  select role::text into v_role from public.profiles where id = auth.uid() and is_active;
  if v_role is null or v_role not in ('officer', 'admin', 'super_admin') then return 'not_allowed'; end if;

  select * into d from public.report_dispatches where report_id = p_report for update;
  if not found or d.status <> 'offered' then return 'taken'; end if;
  if v_role = 'officer' and not exists (select 1 from public.zone_officers(d.zone_id) o where o = auth.uid()) then
    return 'not_allowed';
  end if;

  if public.dispatch_complete(p_report, auth.uid(), 'picked') then return 'ok'; end if;
  return 'taken';
end;
$$;

-- ── time-outs (pg_cron, and every open officer console as a backup) ──

create or replace function public.dispatch_tick()
returns integer language plpgsql security definer set search_path = public as $$
declare
  d record;
  v_officer uuid;
  v_done integer := 0;
begin
  if auth.uid() is not null and not public.is_staff() then return 0; end if;

  for d in
    select rd.report_id, rd.zone_id, r.status::text as report_status
    from public.report_dispatches rd join public.reports r on r.id = rd.report_id
    where rd.status = 'offered' and rd.expires_at <= now()
    order by rd.expires_at
    limit 100
    for update of rd skip locked
  loop
    if d.report_status in ('rejected', 'duplicate', 'closed') then
      update public.report_dispatches set status = 'cancelled' where report_id = d.report_id;
      continue;
    end if;

    select o into v_officer
    from public.zone_officers(d.zone_id) o
    order by (select count(*) from public.reports r
              where r.officer_id = o and r.status::text not in ('action_taken', 'closed', 'rejected', 'duplicate')),
             random()
    limit 1;

    if v_officer is null then
      update public.report_dispatches set status = 'unroutable' where report_id = d.report_id;
    elsif public.dispatch_complete(d.report_id, v_officer, 'auto') then
      v_done := v_done + 1;
    end if;
  end loop;
  return v_done;
end;
$$;

-- ── what the signed-in officer can pick right now ────────────────────

create or replace function public.my_dispatch_offers()
returns table (report_id uuid, report_code text, category text, zone_name text, distance_m integer,
               expires_at timestamptz, location_label text, vehicle_registration text)
language sql stable security definer set search_path = public as $$
  select r.id, r.report_code, c.name_en, z.name_en, d.distance_m, d.expires_at, r.location_label, r.vehicle_registration
  from public.report_dispatches d
  join public.reports r on r.id = d.report_id and r.officer_id is null
  join public.traffic_zones z on z.id = d.zone_id
  left join public.violation_categories c on c.id = r.category_id
  where d.status = 'offered' and public.is_staff()
    and (public.is_admin() or exists (
      select 1 from public.officer_zone_assignments a
      where a.zone_id = d.zone_id and a.officer_id = auth.uid() and a.is_active))
  order by d.expires_at;
$$;

-- ── triggers ─────────────────────────────────────────────────────────

create or replace function public.dispatch_on_new_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.dispatch_report(new.id);
  return new;
exception when others then
  raise warning 'dispatch failed for %: %', new.id, sqlerrm;  -- never block a citizen's report
  return new;
end;
$$;
drop trigger if exists reports_dispatch on public.reports;
create trigger reports_dispatch after insert on public.reports
  for each row execute function public.dispatch_on_new_report();

-- someone assigned it by hand: close the open offer
create or replace function public.dispatch_on_manual_assign()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.report_dispatches
     set status = 'assigned', assigned_officer = new.officer_id, method = 'manual', assigned_at = now()
   where report_id = new.id and status in ('offered', 'unroutable');
  return new;
end;
$$;
drop trigger if exists reports_dispatch_manual on public.reports;
create trigger reports_dispatch_manual after update of officer_id on public.reports
  for each row when (old.officer_id is null and new.officer_id is not null)
  execute function public.dispatch_on_manual_assign();

-- ── permissions ──────────────────────────────────────────────────────

revoke all on function public.zone_officers(uuid), public.zone_open_load(uuid),
  public.pick_dispatch_zone(double precision, double precision),
  public.dispatch_notify(uuid, uuid, uuid, text, text, text),
  public.dispatch_report(uuid), public.dispatch_complete(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.claim_report(uuid), public.dispatch_tick(), public.my_dispatch_offers() from public, anon;
grant execute on function public.claim_report(uuid), public.dispatch_tick(), public.my_dispatch_offers() to authenticated;

-- ── one traffic box per DMP zone (APPROXIMATE, from OpenStreetMap area
--    centres; replace with surveyed positions and set is_verified) ────

insert into public.traffic_posts (zone_id, name, latitude, longitude)
select z.id, z.name_en || ' Box', v.lat, v.lng
from (values
  ('shahbag', 23.73734, 90.39617), ('ramna', 23.73986, 90.40227), ('dhanmondi', 23.74660, 90.37420), ('newmarket', 23.73294, 90.38609),
  ('lalbagh', 23.71884, 90.38815), ('kotwali', 23.70589, 90.40929), ('fulbaria', 23.72490, 90.41208),
  ('motijheel', 23.72726, 90.42120), ('sabujbagh', 23.73840, 90.42926), ('rampura', 23.76261, 90.42057),
  ('wari', 23.71790, 90.41900), ('jatrabari', 23.70940, 90.43381), ('demra', 23.72849, 90.49740),
  ('uttara-east', 23.86800, 90.40500), ('uttara-west', 23.87600, 90.38500), ('airport', 23.84314, 90.40530),
  ('gulshan', 23.77998, 90.41536), ('mohakhali', 23.77800, 90.40500), ('badda', 23.77654, 90.44630),
  ('mirpur', 23.80836, 90.36826), ('pallabi', 23.82616, 90.36419), ('darussalam', 23.78000, 90.35400),
  ('tejgaon', 23.76282, 90.39130), ('mohammadpur', 23.75939, 90.36633), ('sher-e-bangla-nagar', 23.77279, 90.37568)
) as v(slug, lat, lng)
join public.traffic_zones z on z.slug = v.slug
on conflict (zone_id, name) do nothing;

-- ── timer: every 20 seconds ──────────────────────────────────────────

do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('tdb-dispatch-tick', '20 seconds', 'select public.dispatch_tick()');
exception when others then
  raise notice 'pg_cron not available (%): open officer consoles will run the timer', sqlerrm;
end
$cron$;
