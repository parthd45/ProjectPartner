-- Step 2. The backend supplies user_metadata.full_name after Brevo verification.
begin;
create or replace function public.create_projectpartner_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, trim(new.raw_user_meta_data ->> 'full_name'));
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
