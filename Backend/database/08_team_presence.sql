create table app_private.project_presence (
  project_id uuid references app_private.projects(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete cascade,
  state text not null check (state in ('available','focused','reviewing','help','blocked')),
  shared_at timestamptz not null default now(),
  primary key (project_id, member_id)
);
revoke all on app_private.project_presence from public, anon, authenticated;
