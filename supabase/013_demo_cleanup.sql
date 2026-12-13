-- Removes every demo zone supervisor created by 013_demo_zone_supervisors.sql.
-- Profiles and zone assignments go with them (on delete cascade).
delete from auth.users
where email like 'zone.%@tdb.test'
  and raw_user_meta_data ->> 'demo' = 'true';
