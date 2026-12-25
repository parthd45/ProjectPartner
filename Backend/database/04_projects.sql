begin;
create table app_private.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  category text not null,
  description text not null,
  skills text not null,
  roles text not null,
  due_date date,
  created_at timestamptz not null default now()
);
create index projects_owner on app_private.projects(owner_id);

-- An accepted request is a team membership. Each applicant has one decision.
create table app_private.project_requests (
  project_id uuid references app_private.projects(id) on delete cascade,
  applicant_id uuid references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  primary key (project_id, applicant_id)
);
create index requests_applicant on app_private.project_requests(applicant_id);
revoke all on app_private.projects, app_private.project_requests from public, anon, authenticated;
commit;
