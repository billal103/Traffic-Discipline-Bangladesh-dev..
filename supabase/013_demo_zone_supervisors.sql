-- =====================================================================
-- DEMO ONLY — one zone supervisor per traffic zone, for testing.
-- Run after 012_dmp_zones_seed.sql. Remove with 013_demo_cleanup.sql.
--
-- Accounts are created LOCKED (a random password nobody knows). Set the
-- shared demo password afterwards with 013_demo_set_password.sql.
--
-- These accounts are staff: they can read reports, including reporter
-- contact details. Delete them when testing is over.
-- =====================================================================

do $$
declare
  z record;
  v_id uuid;
  v_email text;
begin
  for z in select id, slug, name_en from public.traffic_zones where is_active order by name_en loop
    v_email := 'zone.' || z.slug || '@tdb.test';
    select id into v_id from auth.users where email = v_email;

    if v_id is null then
      v_id := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
        extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('full_name', 'Demo Supervisor - ' || z.name_en, 'demo', true),
        now(), now(), '', '', '', ''
      );
      insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      values (
        gen_random_uuid(), v_id, v_id::text, 'email',
        jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
        now(), now(), now()
      );
    end if;

    -- the signup trigger creates a 'citizen'; promote to officer (RLS lets only
    -- officers and admins work cases); supervision is on the zone assignment
    update public.profiles
       set role = 'officer', full_name = 'Demo Supervisor - ' || z.name_en, is_active = true
     where id = v_id;

    insert into public.officer_zone_assignments (officer_id, zone_id, is_supervisor)
    select v_id, z.id, true
    where not exists (
      select 1 from public.officer_zone_assignments a
      where a.officer_id = v_id and a.zone_id = z.id and a.is_active
    );
  end loop;
end $$;

select z.name_en as zone, u.email as login
from public.officer_zone_assignments a
join public.traffic_zones z on z.id = a.zone_id
join auth.users u on u.id = a.officer_id
where u.email like 'zone.%@tdb.test' and a.is_active
order by z.name_en;
