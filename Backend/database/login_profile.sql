-- Step 3. Supabase Auth verifies the password. Allow reading your own profile.
begin;
grant select on public.profiles to authenticated;
drop policy if exists read_own_profile on public.profiles;
create policy read_own_profile on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);
commit;
