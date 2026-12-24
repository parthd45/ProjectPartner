-- Step 2. Deploy the backend with the Brevo marker before upgrading this trigger.
begin;
create or replace function public.create_projectpartner_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := new.raw_app_meta_data;
  display_name text := trim(new.raw_user_meta_data ->> 'full_name');
begin
  -- Only Supabase and the admin API can set app metadata. User metadata is editable.
  if not coalesce(
    metadata ->> 'provider' = 'google' or
    (metadata ->> 'provider' = 'email' and metadata @> '{"brevo_verified":true}'),
    false
  ) then
    raise exception 'Use ProjectPartner email verification or Google sign-in';
  end if;

  if coalesce(char_length(display_name), 0) < 2 then
    display_name := trim(new.raw_user_meta_data ->> 'name');
  end if;
  if coalesce(char_length(display_name), 0) < 2 then
    display_name := 'Member';
  end if;
  insert into public.profiles (id, full_name)
  values (new.id, display_name);
  return new;
end;
$$;

revoke execute on function public.create_projectpartner_profile()
  from public, anon, authenticated;

drop trigger if exists projectpartner_signup on auth.users;
create trigger projectpartner_signup
  after insert on auth.users
  for each row execute function public.create_projectpartner_profile();
commit;
