-- =====================================================================
-- Migration 011 — duplicate report guard
-- Run after 010_jurisdiction_rls.sql
--
-- Blocks a second report for the same vehicle number plate at the same
-- place within a window (default 1 hour), no matter who files it. The
-- app calls this before create_report and again on the Review step.
--
-- reports has a deliberately narrow SELECT policy (anonymous rows are
-- never readable by an anonymous session), so the lookup must be a
-- SECURITY DEFINER function. It returns ONLY the minutes remaining
-- (0 = no duplicate) — never a report id, code or any detail.
-- =====================================================================

create or replace function public.recent_duplicate_report(
  p_plate text,
  p_latitude double precision,
  p_longitude double precision,
  p_window_minutes integer default 60,
  p_radius_m integer default 150
)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- serial number only: last 6 digits, Bangla digits included
  v_plate text := right(regexp_replace(translate(coalesce(p_plate, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '[^0-9]', '', 'g'), 6);
  v_oldest timestamptz;
begin
  if length(v_plate) < 4 or p_latitude is null or p_longitude is null then
    return 0;
  end if;

  select min(r.created_at) into v_oldest
  from public.reports r
  where r.created_at > now() - make_interval(mins => p_window_minutes)
    and r.status::text not in ('rejected', 'duplicate')
    -- same length and at most one digit different (a common misread)
    and exists (
      select 1
      from (select right(regexp_replace(translate(coalesce(r.vehicle_registration, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '[^0-9]', '', 'g'), 6) as d) s
      where length(s.d) = length(v_plate)
        and (select count(*) from generate_series(1, length(v_plate)) i
             where substr(s.d, i, 1) <> substr(v_plate, i, 1)) <= 1
    )
    and r.latitude is not null and r.longitude is not null
    and 111320 * sqrt(
          power(r.latitude - p_latitude, 2) +
          power((r.longitude - p_longitude) * cos(radians(p_latitude)), 2)
        ) <= p_radius_m;

  if v_oldest is null then
    return 0;
  end if;

  -- minutes until the oldest matching report leaves the window (at least 1)
  return greatest(1, ceil(extract(epoch from (v_oldest + make_interval(mins => p_window_minutes) - now())) / 60)::integer);
end;
$$;

revoke all on function public.recent_duplicate_report(text, double precision, double precision, integer, integer) from public;
grant execute on function public.recent_duplicate_report(text, double precision, double precision, integer, integer) to anon, authenticated;
