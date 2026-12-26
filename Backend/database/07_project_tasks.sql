create table app_private.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references app_private.projects(id) on delete cascade,
  creator uuid references public.profiles(id) on delete set null,
  assignee uuid references public.profiles(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 140),
  priority text not null check (priority in ('Low','Medium','High')),
  due_date date,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index project_tasks_board on app_private.project_tasks(project_id,created_at);
revoke all on app_private.project_tasks from public, anon, authenticated;
