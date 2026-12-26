create table app_private.github_accounts (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  github_id bigint unique not null check (github_id > 0),
  login text not null,
  verified_at timestamptz not null default now()
);
revoke all on app_private.github_accounts from public, anon, authenticated;
