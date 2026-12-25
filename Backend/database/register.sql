-- Step 2. Deploy the backend with the Brevo marker before upgrading this trigger.
begin;
create or replace function public.create_projectpartner_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb;
  display_name text := trim(new.raw_user_meta_data ->> 'full_name');
begin
  -- Supabase writes custom app metadata after INSERT. NEW still contains
  -- the initial row, so read the final metadata before the transaction commits.
  select u.raw_app_meta_data into metadata from auth.users as u where u.id = new.id;
  if not found then
    return null;
  end if;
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
create constraint trigger projectpartner_signup
  after insert on auth.users
  deferrable initially deferred
  for each row execute function public.create_projectpartner_profile();
commit;
