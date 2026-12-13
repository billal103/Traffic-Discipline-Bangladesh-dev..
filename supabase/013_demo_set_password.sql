-- Sets ONE shared password on every demo zone supervisor.
-- Replace the placeholder with your own (12+ characters), run, then delete
-- the saved query. Never commit a real password.
do $$
declare
  v_password constant text := 'PUT-YOUR-PASSWORD-HERE';
begin
  if v_password like 'PUT-YOUR%' or length(v_password) < 12 then
    raise exception 'Set your own password (12+ characters) first.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(v_password, extensions.gen_salt('bf')), updated_at = now()
   where email like 'zone.%@tdb.test' and raw_user_meta_data ->> 'demo' = 'true';
end $$;
